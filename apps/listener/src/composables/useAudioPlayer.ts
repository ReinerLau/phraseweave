import { computed, onScopeDispose, ref, watch } from "vue";

import type { LessonItem, Settings } from "../lib/types";

export type PlaybackState = "idle" | "playing" | "waiting" | "paused" | "done" | "error";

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
  onIndexChange?: (index: number) => void;
  onCompleted?: () => void;
}

export function useAudioPlayer(options: UseAudioPlayerOptions) {
  const audio: AudioLike = options.audioFactory?.() ?? (new Audio() as unknown as AudioLike);
  audio.preload = "auto";

  const state = ref<PlaybackState>("idle");
  const currentIndex = ref(Math.max(0, options.initialIndex ?? 0));
  const loopCount = ref(0);
  const gapRemainingMs = ref(0);
  const duration = ref(0);
  const position = ref(0);
  const error = ref("");
  const pausedByVisibility = ref(false);
  const abEnabled = ref(false);
  const abA = ref(0);
  const abB = ref<number | null>(null);

  const items = computed(() => options.getItems());
  const currentItem = computed<LessonItem | undefined>(() => items.value[currentIndex.value]);
  const isPlaying = computed(() => state.value === "playing");
  const totalItems = computed(() => items.value.length);

  let gapTimer: ReturnType<typeof setTimeout> | undefined;
  let gapTicker: ReturnType<typeof setInterval> | undefined;
  let currentUrl: string | undefined;
  let loadToken = 0;
  let playToken = 0;
  let pendingSeek: number | null = null;

  function revokeUrl() {
    if (currentUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      URL.revokeObjectURL(currentUrl);
    }
    currentUrl = undefined;
  }

  function clearGap() {
    if (gapTimer !== undefined) {
      clearTimeout(gapTimer);
      gapTimer = undefined;
    }
    if (gapTicker !== undefined) {
      clearInterval(gapTicker);
      gapTicker = undefined;
    }
    gapRemainingMs.value = 0;
  }

  function fail(message: string) {
    playToken += 1;
    clearGap();
    audio.pause();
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
    position.value = 0;
    pendingSeek = null;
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
    applyPlaybackSettings();
    audio.loop = false;
    const target = abEnabled.value ? abA.value : 0;
    try {
      audio.currentTime = target;
      position.value = target;
    } catch {
      pendingSeek = target;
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

  function scheduleGap(intervalMs: number) {
    clearGap();
    state.value = "waiting";
    const gap = Math.max(0, Math.round(intervalMs));
    gapRemainingMs.value = gap;
    if (gap <= 0) {
      void startPlayback();
      return;
    }
    gapTimer = setTimeout(() => {
      gapTimer = undefined;
      if (gapTicker !== undefined) {
        clearInterval(gapTicker);
        gapTicker = undefined;
      }
      gapRemainingMs.value = 0;
      void startPlayback();
    }, gap);
    gapTicker = setInterval(() => {
      gapRemainingMs.value = Math.max(0, gapRemainingMs.value - 100);
    }, 100);
  }

  function handleCycleEnd() {
    if (state.value !== "playing") return;
    audio.pause();
    loopCount.value += 1;
    const max = settings().maxLoops;
    if (max !== null && loopCount.value >= max) {
      clearGap();
      state.value = "waiting";
      return;
    }
    scheduleGap(settings().intervalMs);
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

  function complete() {
    playToken += 1;
    clearGap();
    audio.pause();
    state.value = "done";
    options.onIndexChange?.(currentIndex.value);
    options.onCompleted?.();
  }

  async function goToIndex(index: number, autoplay: boolean) {
    const list = items.value;
    if (!list.length) return;
    const target = Math.min(list.length - 1, Math.max(0, Math.floor(index)));
    currentIndex.value = target;
    resetAB();
    options.onIndexChange?.(target);
    await loadCurrent();
    if (autoplay) await startPlayback();
  }

  async function next() {
    const list = items.value;
    if (!list.length) return;
    if (currentIndex.value >= list.length - 1) {
      complete();
      return;
    }
    await goToIndex(currentIndex.value + 1, settings().autoPlayNext);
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

  async function replay() {
    if (state.value === "playing") {
      audio.currentTime = abEnabled.value ? abA.value : 0;
      return;
    }
    await play();
  }

  function stop() {
    playToken += 1;
    clearGap();
    audio.pause();
    state.value = "idle";
  }

  function enableAB(enabled: boolean) {
    abEnabled.value = enabled;
    if (!enabled) return;
    if (abB.value === null || abB.value <= abA.value + 0.1) {
      abA.value = 0;
      abB.value = duration.value > 0.1 ? duration.value : null;
    }
  }

  function setA(value = audio.currentTime) {
    const max = duration.value > 0 ? duration.value : Math.max(0, value);
    abA.value = Math.min(Math.max(0, value), max);
    if (abB.value !== null && abB.value <= abA.value + 0.1) abB.value = null;
  }

  function setB(value = audio.currentTime) {
    const max = duration.value > 0 ? duration.value : Math.max(0, value);
    const target = Math.min(Math.max(0, value), max);
    if (target <= abA.value + 0.1) {
      error.value = "B 点必须晚于 A 点。";
      return;
    }
    abB.value = target;
  }

  function resetAB() {
    abEnabled.value = false;
    abA.value = 0;
    abB.value = null;
  }

  function seek(value: number) {
    const target = Math.min(Math.max(0, value), duration.value || value);
    try {
      audio.currentTime = target;
      position.value = target;
    } catch {
      // Some browsers reject seeking before metadata; the next play starts at A/0.
    }
  }

  function onLoadedMetadata() {
    duration.value = Number.isFinite(audio.duration) ? audio.duration : 0;
    if (pendingSeek !== null) {
      try {
        audio.currentTime = pendingSeek;
        position.value = pendingSeek;
      } catch {
        // Safari can reject an early seek; the default start position is still safe.
      }
      pendingSeek = null;
    }
    if (abEnabled.value && (abB.value === null || abB.value > duration.value)) {
      abB.value = duration.value;
    }
  }

  function onTimeUpdate() {
    position.value = audio.currentTime;
    if (!abEnabled.value || abB.value === null || state.value !== "playing") return;
    if (audio.currentTime >= abB.value - 0.02) {
      audio.pause();
      handleCycleEnd();
    }
  }

  function onEnded() {
    handleCycleEnd();
  }

  function onAudioError() {
    if (!currentUrl) return;
    fail("音频加载失败，请重试。");
  }

  audio.addEventListener("loadedmetadata", onLoadedMetadata);
  audio.addEventListener("timeupdate", onTimeUpdate);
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

  watch(
    () => settings().intervalMs,
    (interval) => {
      if (state.value === "waiting" && loopCount.value < (settings().maxLoops ?? Infinity)) {
        scheduleGap(interval);
      }
    },
  );

  onScopeDispose(() => {
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    audio.removeEventListener("loadedmetadata", onLoadedMetadata);
    audio.removeEventListener("timeupdate", onTimeUpdate);
    audio.removeEventListener("ended", onEnded);
    audio.removeEventListener("error", onAudioError);
    clearGap();
    audio.pause();
    revokeUrl();
  });

  return {
    audio,
    state,
    currentIndex,
    currentItem,
    loopCount,
    gapRemainingMs,
    duration,
    position,
    error,
    pausedByVisibility,
    abEnabled,
    abA,
    abB,
    isPlaying,
    totalItems,
    play,
    pause,
    toggle: () => (state.value === "playing" ? pause() : play()),
    next,
    previous,
    replay,
    stop,
    setIndex: goToIndex,
    restart: () => goToIndex(0, true),
    enableAB,
    setA,
    setB,
    resetAB,
    seek,
    pauseForHidden,
    loadCurrent,
  };
}
