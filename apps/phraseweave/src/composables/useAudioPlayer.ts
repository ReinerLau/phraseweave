import type { CueKind, ShadowCue } from "../lib/cue";
import type { LessonItem, Settings } from "../lib/types";

import { computed, onScopeDispose, ref, watch } from "vue";

import { logAudioDebug } from "../lib/audioDebug";
import { createShadowCue, CUE_MS } from "../lib/cue";

export type PlaybackState = "idle" | "playing" | "waiting" | "paused" | "error";

/** Sub-phase of the automatic gap between two reads. */
export type GapPhase = "lead-in" | "cue-start" | "shadow" | "cue-end" | "tail";

export interface AudioLike extends EventTarget {
  src: string;
  currentTime: number;
  readonly duration: number;
  paused: boolean;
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
}

const FALLBACK_PAUSE_MS = 1_500;
const SHADOW_EXTRA_MS = 2_000;
const LEAD_IN_MS = 500;
const TAIL_MS = 500;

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
  let currentUrl: string | undefined;
  let loadToken = 0;
  let playToken = 0;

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
    logAudioDebug("player.fail", { message, state: state.value });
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
    state.value = "playing";
    logAudioDebug("player.start", {
      index: currentIndex.value,
      duration: Number(duration.value.toFixed(3)),
      paused: audio.paused,
    });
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
      await audio.play();
    } catch (cause) {
      if (token !== playToken) return;
      const notAllowed =
        typeof DOMException !== "undefined" &&
        cause instanceof DOMException &&
        cause.name === "NotAllowedError";
      const message = notAllowed ? "请点击播放按钮以启用声音。" : "音频播放失败，请重试。";
      fail(message);
    }
  }

  function runPhase(phase: GapPhase, durationMs: number, done: () => void) {
    stopGapTimers();
    gapPhase.value = phase;
    const ms = Math.max(0, Math.round(durationMs));
    gapRemainingMs.value = ms;
    if (ms <= 0) {
      done();
      return;
    }
    gapTimer = setTimeout(() => {
      gapTimer = undefined;
      if (gapTicker !== undefined) {
        clearInterval(gapTicker);
        gapTicker = undefined;
      }
      gapRemainingMs.value = 0;
      done();
    }, ms);
    gapTicker = setInterval(() => {
      gapRemainingMs.value = Math.max(0, gapRemainingMs.value - 100);
    }, 100);
  }

  function playCue(kind: CueKind) {
    try {
      cue.play(kind);
    } catch {
      // A cue failure must never interrupt the loop; only the sound is lost.
    }
  }

  function scheduleGap() {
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
              void startPlayback();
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
    loopCount.value += 1;
    logAudioDebug("player.cycleEnd", { loopCount: loopCount.value });
    const max = settings().maxLoops;
    if (max !== null && loopCount.value >= max) {
      clearGap();
      state.value = "waiting";
      return;
    }
    scheduleGap();
  }

  function pause() {
    playToken += 1;
    clearGap();
    audio.pause();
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
    logAudioDebug("player.visibility", {
      state: document.visibilityState,
      playback: state.value,
      paused: audio.paused,
    });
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

  watch(state, (value) => logAudioDebug("player.state", { state: value }));
  watch(gapPhase, (value) => logAudioDebug("player.phase", { phase: value }));

  onScopeDispose(() => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    audio.removeEventListener("loadedmetadata", onLoadedMetadata);
    audio.removeEventListener("ended", onEnded);
    audio.removeEventListener("error", onAudioError);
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
