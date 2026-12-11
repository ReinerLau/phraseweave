import type { CueKind, ShadowCue } from "../lib/cue";
import type { LessonItem, Settings } from "../lib/types";

import { computed, onScopeDispose, ref, watch } from "vue";

import { createShadowCue, CUE_MS } from "../lib/cue";

export type PlaybackState = "idle" | "playing" | "waiting" | "paused" | "error";

/** Sub-phase of the automatic gap between two reads. */
export type GapPhase = "lead-in" | "cue-start" | "shadow" | "cue-end" | "tail";

export interface AudioLike extends EventTarget {
  src: string;
  currentTime: number;
  readonly duration: number;
  paused: boolean;
  readonly ended: boolean;
  playbackRate: number;
  preservesPitch?: boolean;
  loop: boolean;
  preload: string;
  play(): Promise<void>;
  pause(): void;
  load(): void;
  removeAttribute?(name: string): void;
}

export interface UseAudioPlayerOptions {
  getItems: () => LessonItem[];
  getSettings: () => Settings;
  resolveUrl: (item: LessonItem) => Promise<string>;
  initialIndex?: number;
  audioFactory?: () => AudioLike;
  cueFactory?: () => ShadowCue;
  onIndexChange?: (index: number) => void;
  /**
   * Called after the final gap of a finite loop, before the player advances to
   * the next item. Return true to take over: the player keeps the current item
   * and stays in `waiting`, so the caller can finish the decision (for example
   * a round confirmation) and move on itself.
   */
  onAutoAdvance?: (nextIndex: number) => boolean;
}

const FALLBACK_PAUSE_MS = 1_500;
const SHADOW_EXTRA_MS = 2_000;
const LEAD_IN_MS = 500;
const TAIL_MS = 500;

/** How often the playing state checks that the media element is really moving. */
const WATCHDOG_INTERVAL_MS = 500;
/** Give a real `ended` event a moment to arrive before synthesizing one. */
const END_GRACE_MS = 1_000;
/** A playhead frozen this long means the element is wedged, not paused. */
const STALL_MS = 2_000;
/** How long sound may be wanted without progress before the UI stops lying. */
const GIVE_UP_MS = 8_000;
/** A play() promise older than this never settles; stop waiting for it. */
const PLAY_PENDING_MS = 2_000;

export function useAudioPlayer(options: UseAudioPlayerOptions) {
  const audio: AudioLike = options.audioFactory?.() ?? (new Audio() as unknown as AudioLike);
  audio.preload = "auto";
  const cue: ShadowCue = options.cueFactory?.() ?? createShadowCue();

  const state = ref<PlaybackState>("idle");
  const currentIndex = ref(Math.max(0, options.initialIndex ?? 0));
  const loopCount = ref(0);
  const gapPhase = ref<GapPhase | null>(null);
  const gapRemainingMs = ref(0);
  const duration = ref(0);
  const error = ref("");
  const pausedByVisibility = ref(false);

  const items = computed(() => options.getItems());
  const currentItem = computed<LessonItem | undefined>(() => items.value[currentIndex.value]);
  const isPlaying = computed(() => state.value === "playing");
  const totalItems = computed(() => items.value.length);

  let gapTimer: ReturnType<typeof setTimeout> | undefined;
  let gapTicker: ReturnType<typeof setInterval> | undefined;
  let phaseDeadline = 0;
  let currentUrl: string | undefined;
  let loadToken = 0;
  let playToken = 0;

  let watchdogTimer: ReturnType<typeof setInterval> | undefined;
  let endedSeenAt = 0;
  let stuckSince = 0;
  let recovering = false;
  let playPendingAt = 0;
  let playRequestId = 0;
  let lastPosition = -1;
  let lastProgressAt = 0;

  function revokeUrl() {
    if (currentUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(currentUrl);
    }
    currentUrl = undefined;
  }

  function stopGapTimers() {
    if (gapTimer !== undefined) {
      clearTimeout(gapTimer);
      gapTimer = undefined;
    }
    if (gapTicker !== undefined) {
      clearInterval(gapTicker);
      gapTicker = undefined;
    }
  }

  function clearGap() {
    stopGapTimers();
    gapPhase.value = null;
    gapRemainingMs.value = 0;
    try {
      cue.stop();
    } catch {
      // The cue is best-effort; a missing context never blocks playback.
    }
  }

  function fail(message: string) {
    playToken += 1;
    clearGap();
    audio.pause();
    resetWatchdogState();
    error.value = message;
    state.value = "error";
  }

  function settings() {
    return options.getSettings();
  }

  function applyPlaybackSettings() {
    audio.playbackRate = settings().rate;
    if ("preservesPitch" in audio) audio.preservesPitch = true;
    if (typeof navigator !== "undefined") {
      const session = (navigator as unknown as { audioSession?: { type?: string } }).audioSession;
      if (session) {
        try {
          session.type = "playback";
        } catch {
          // Older WebKit exposes the object but rejects the assignment.
        }
      }
    }
  }

  async function loadCurrent() {
    const item = currentItem.value;
    const token = ++loadToken;
    clearGap();
    playToken += 1;
    resetWatchdogState();
    audio.pause();
    audio.loop = false;
    duration.value = 0;
    error.value = "";
    loopCount.value = 0;
    if (!item) {
      revokeUrl();
      audio.src = "";
      state.value = "idle";
      return;
    }

    state.value = "idle";
    try {
      const url = await options.resolveUrl(item);
      if (token !== loadToken) {
        if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(url);
        }
        return;
      }
      revokeUrl();
      currentUrl = url;
      audio.src = url;
      audio.loop = false;
      applyPlaybackSettings();
      audio.load();
    } catch (cause) {
      if (token !== loadToken) return;
      fail(cause instanceof Error ? cause.message : "无法读取音频。");
    }
  }

  async function startPlayback() {
    const item = currentItem.value;
    if (!item) return;
    if (state.value === "playing") return;
    clearGap();
    error.value = "";
    pausedByVisibility.value = false;
    const token = ++playToken;
    resetWatchdogState();
    state.value = "playing";
    applyPlaybackSettings();
    try {
      // Unlock inside the user gesture so later timer-driven cues can sound.
      cue.unlock();
    } catch {
      // A missing audio context leaves the loop intact, just silent.
    }
    audio.loop = false;
    try {
      audio.currentTime = 0;
    } catch {
      // Safari can reject an early seek; the default start position is still safe.
    }
    try {
      await requestPlay();
    } catch (cause) {
      if (token !== playToken) return;
      // A play() superseded by pause/stop/seek aborts on its own; not a failure.
      if (errorName(cause) === "AbortError") return;
      const notAllowed = errorName(cause) === "NotAllowedError";
      const message = notAllowed ? "请点击播放按钮以启用声音。" : "音频播放失败，请重试。";
      fail(message);
    }
  }

  /**
   * Ask the element to play and remember whether the promise is still pending.
   * WebKit occasionally never settles play(); treating a stale attempt as hung
   * keeps the watchdog from waiting on it forever.
   */
  function requestPlay(): Promise<void> {
    const id = ++playRequestId;
    playPendingAt = Date.now();
    let pending: Promise<void>;
    try {
      pending = Promise.resolve(audio.play());
    } catch (cause) {
      pending = Promise.reject(cause);
    }
    return pending.then(
      () => {
        if (id === playRequestId) playPendingAt = 0;
      },
      (cause) => {
        if (id === playRequestId) playPendingAt = 0;
        throw cause;
      },
    );
  }

  function playIsPending() {
    return playPendingAt !== 0 && Date.now() - playPendingAt < PLAY_PENDING_MS;
  }

  function errorName(cause: unknown): string {
    if (typeof cause !== "object" || cause === null || !("name" in cause)) return "";
    return String((cause as { name: unknown }).name);
  }

  function stopWatchdog() {
    if (watchdogTimer !== undefined) {
      clearInterval(watchdogTimer);
      watchdogTimer = undefined;
    }
  }

  function startWatchdog() {
    if (watchdogTimer !== undefined) return;
    watchdogTimer = setInterval(checkPlayback, WATCHDOG_INTERVAL_MS);
  }

  function resetWatchdogState() {
    endedSeenAt = 0;
    stuckSince = 0;
    playPendingAt = 0;
    lastPosition = -1;
    lastProgressAt = 0;
  }

  /** Mark the start of a silent stretch; returns how long it has lasted. */
  function markStuck(now = Date.now()) {
    if (stuckSince === 0) stuckSince = now;
    return now - stuckSince;
  }

  /**
   * While the loop wants sound, verify that the media element is really moving.
   * iOS can silently pause it (screen lock, interruption, a wedged pipeline) or
   * drop the final `ended` event; neither produces an error, so without this
   * check the player would stay "playing" with no sound and no next cycle.
   */
  function checkPlayback() {
    if (state.value !== "playing" || recovering || playIsPending()) return;

    const seconds = duration.value;
    const nearEnd = Number.isFinite(seconds) && seconds > 0 && audio.currentTime >= seconds - 0.05;
    // `ended` alone is not enough: a stale flag from the previous read must not
    // end the new one, so require the element to also be stopped at the end.
    if (nearEnd || (audio.ended && audio.paused)) {
      if (!audio.paused) {
        // Still moving through the last fraction of a second; a real end is
        // imminent. Give up only if it stays frozen while claiming to play.
        if (markStuck() >= GIVE_UP_MS) giveUpOnPlayback();
        return;
      }
      if (endedSeenAt === 0) {
        // A normal end pauses first and fires `ended` right after; wait for it.
        endedSeenAt = Date.now();
        return;
      }
      if (Date.now() - endedSeenAt < END_GRACE_MS) return;
      endedSeenAt = 0;
      // The event never came. End the cycle ourselves so the loop continues.
      handleCycleEnd();
      return;
    }
    endedSeenAt = 0;

    const now = Date.now();
    if (audio.paused) {
      if (markStuck(now) >= GIVE_UP_MS) giveUpOnPlayback();
      else recoverPlayback();
      return;
    }

    if (audio.currentTime > lastPosition + 0.001) {
      lastPosition = audio.currentTime;
      lastProgressAt = now;
      stuckSince = 0;
      return;
    }
    if (now - lastProgressAt >= STALL_MS) {
      lastProgressAt = now;
      if (markStuck(now) >= GIVE_UP_MS) giveUpOnPlayback();
      else recoverPlayback();
    }
  }

  function giveUpOnPlayback() {
    // The platform keeps refusing. Report the pause instead of lying that the
    // read is still running; one tap on play rebuilds it.
    stopWatchdog();
    state.value = "paused";
    error.value = "播放被系统暂停，请点播放键继续。";
  }

  /**
   * Restart the current read the same way a manual pause + play does. A wedged
   * iOS media element only comes back after the pipeline is rebuilt this way;
   * retrying play() alone can resolve while staying silent.
   *
   * The attempt is deliberately not awaited: WebKit can return a play() promise
   * that never settles, and waiting on it would block every later attempt.
   */
  function recoverPlayback() {
    if (state.value !== "playing" || recovering) return;
    recovering = true;
    const token = playToken;
    try {
      try {
        audio.pause();
      } catch {
        // Pausing a detached element is harmless.
      }
      try {
        audio.currentTime = 0;
      } catch {
        // Safari can reject an early seek; playback still restarts from the start.
      }
      lastPosition = -1;
      lastProgressAt = Date.now();
      applyPlaybackSettings();
      const attempt = requestPlay();
      void attempt
        .catch(() => undefined) // A rejection is just another failed attempt.
        .finally(() => {
          // A pause/stop/switch while play() was settling wins over the recovery.
          if (token !== playToken && state.value !== "playing") audio.pause();
        });
    } finally {
      recovering = false;
    }
  }

  function runPhase(phase: GapPhase, durationMs: number, done: () => void) {
    stopGapTimers();
    gapPhase.value = phase;
    const ms = Math.max(0, Math.round(durationMs));
    gapRemainingMs.value = ms;
    phaseDeadline = Date.now() + ms;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      stopGapTimers();
      gapRemainingMs.value = 0;
      done();
    };
    if (ms <= 0) {
      finish();
      return;
    }
    gapTimer = setTimeout(() => {
      gapTimer = undefined;
      finish();
    }, ms);
    // Count down from the deadline instead of by ticks: if iOS throttles or
    // suspends timers for a while, the phase still ends as soon as it resumes.
    gapTicker = setInterval(() => {
      const remaining = Math.max(0, phaseDeadline - Date.now());
      gapRemainingMs.value = remaining;
      if (remaining <= 0) finish();
    }, 100);
  }

  function playCue(kind: CueKind) {
    try {
      cue.play(kind);
    } catch {
      // A cue failure must never interrupt the loop; only the sound is lost.
    }
  }

  function scheduleGap(after: "repeat" | "advance") {
    clearGap();
    state.value = "waiting";
    const shadowMs = nextGapMs();
    // One cycle: 1s of quiet, "start" cue, shadowing timer, "end" cue,
    // 1s of quiet, then the next read.
    runPhase("lead-in", LEAD_IN_MS, () => {
      playCue("start");
      runPhase("cue-start", CUE_MS, () => {
        runPhase("shadow", shadowMs, () => {
          playCue("end");
          runPhase("cue-end", CUE_MS, () => {
            runPhase("tail", TAIL_MS, () => {
              gapPhase.value = null;
              gapRemainingMs.value = 0;
              if (after === "repeat") {
                void startPlayback();
                return;
              }
              const list = items.value;
              if (!list.length) return;
              const nextIndex = (currentIndex.value + 1) % list.length;
              if (options.onAutoAdvance?.(nextIndex) === true) return;
              void goToIndex(nextIndex, true);
            });
          });
        });
      });
    });
  }

  function nextGapMs() {
    const seconds = Number.isFinite(duration.value) ? duration.value : 0;
    if (seconds <= 0) return FALLBACK_PAUSE_MS + SHADOW_EXTRA_MS;
    // One normal-speed read plus a fixed extra allowance for a second pass.
    return Math.round(seconds * 1000) + SHADOW_EXTRA_MS;
  }

  function handleCycleEnd() {
    if (state.value !== "playing") return;
    audio.pause();
    resetWatchdogState();
    loopCount.value += 1;
    const max = settings().maxLoops;
    // A finite loop still gives its final read the normal shadowing window,
    // then moves on instead of stopping for a confirmation.
    scheduleGap(max === null || loopCount.value < max ? "repeat" : "advance");
  }

  function pause() {
    playToken += 1;
    clearGap();
    audio.pause();
    resetWatchdogState();
    if (state.value === "playing" || state.value === "waiting") {
      state.value = "paused";
    }
  }

  function pauseForHidden() {
    if (state.value !== "playing" && state.value !== "waiting") return;
    pausedByVisibility.value = true;
    pause();
  }

  async function goToIndex(index: number, autoplay: boolean) {
    const list = items.value;
    if (!list.length) return;
    const target = Math.min(list.length - 1, Math.max(0, Math.floor(index)));
    currentIndex.value = target;
    options.onIndexChange?.(target);
    await loadCurrent();
    if (autoplay) await startPlayback();
  }

  async function next() {
    const list = items.value;
    if (!list.length) return;
    await goToIndex((currentIndex.value + 1) % list.length, settings().autoPlayNext);
  }

  async function previous() {
    if (currentIndex.value <= 0) return;
    await goToIndex(currentIndex.value - 1, settings().autoPlayNext);
  }

  async function play() {
    if (state.value === "playing") return;
    if (state.value === "waiting") {
      clearGap();
      await startPlayback();
      return;
    }
    await startPlayback();
  }

  function stop() {
    playToken += 1;
    clearGap();
    audio.pause();
    resetWatchdogState();
    state.value = "idle";
  }

  function onLoadedMetadata() {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0;
  }

  function onEnded() {
    handleCycleEnd();
  }

  function onAudioError() {
    if (!currentUrl) return;
    fail("音频加载失败，请重试。");
  }

  audio.addEventListener("loadedmetadata", onLoadedMetadata);
  audio.addEventListener("ended", onEnded);
  audio.addEventListener("error", onAudioError);

  function onVisibilityChange() {
    if (typeof document === "undefined") return;
    if (document.visibilityState === "hidden") {
      pauseForHidden();
      return;
    }
    // iOS can suspend before firing hidden. If the current item ended while
    // the page was away, show a paused state instead of pretending to play.
    if (state.value === "playing" && audio.paused) {
      state.value = "paused";
      pausedByVisibility.value = true;
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  watch(
    () => settings().rate,
    (rate) => {
      audio.playbackRate = rate;
    },
  );

  // The watchdog only runs while sound is wanted; every other state (gap,
  // pause, error) is either timer-driven or deliberately silent.
  watch(
    state,
    (value) => {
      if (value === "playing") startWatchdog();
      else stopWatchdog();
    },
    { flush: "sync" },
  );

  onScopeDispose(() => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    audio.removeEventListener("loadedmetadata", onLoadedMetadata);
    audio.removeEventListener("ended", onEnded);
    audio.removeEventListener("error", onAudioError);
    stopWatchdog();
    clearGap();
    try {
      cue.dispose();
    } catch {
      // Closing the context is optional cleanup.
    }
    audio.pause();
    revokeUrl();
  });

  return {
    audio,
    state,
    currentIndex,
    currentItem,
    loopCount,
    gapPhase,
    gapRemainingMs,
    error,
    pausedByVisibility,
    isPlaying,
    totalItems,
    play,
    pause,
    toggle: () => (state.value === "playing" ? pause() : play()),
    next,
    previous,
    stop,
    setIndex: goToIndex,
    pauseForHidden,
    loadCurrent,
  };
}
