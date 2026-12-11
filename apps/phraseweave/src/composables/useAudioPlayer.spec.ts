import type { ShadowCue } from "../lib/cue";
import type { LessonItem, Settings } from "../lib/types";
import type { AudioLike } from "./useAudioPlayer";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, reactive } from "vue";

import { CUE_MS } from "../lib/cue";
import { DEFAULT_SETTINGS } from "../lib/types";
import { useAudioPlayer } from "./useAudioPlayer";

const LEAD_IN_MS = 500;
const TAIL_MS = 500;
const SHADOW_EXTRA_MS = 2_000;
const WATCHDOG_INTERVAL_MS = 500;
const END_GRACE_MS = 1_000;

class FakeAudio extends EventTarget implements AudioLike {
  src = "";
  currentTime = 0;
  duration = 10;
  paused = true;
  ended = false;
  playbackRate = 1;
  preservesPitch = true;
  loop = false;
  preload = "auto";

  play = vi.fn(async () => {
    this.paused = false;
  });
  pause = vi.fn(() => {
    this.paused = true;
  });
  load = vi.fn();

  dispatch(type: string) {
    this.dispatchEvent(new Event(type));
  }
}

class FakeCue implements ShadowCue {
  unlock = vi.fn();
  play = vi.fn();
  stop = vi.fn();
  dispose = vi.fn();
}

function item(id: string): LessonItem {
  return {
    id,
    kind: "sentence",
    groupId: id,
    english: `Sentence ${id}.`,
    chinese: `句子 ${id}。`,
    audio: `audio/${id}.mp3`,
  };
}

describe("useAudioPlayer", () => {
  let scope: ReturnType<typeof effectScope>;
  let audio: FakeAudio;
  let cue: FakeCue;
  let settings: Settings;
  let player: ReturnType<typeof useAudioPlayer>;
  let indexChanges: number[];
  let autoAdvance: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    vi.useFakeTimers();
    indexChanges = [];
    autoAdvance = vi.fn(() => false);
    settings = reactive({ ...DEFAULT_SETTINGS });
    audio = new FakeAudio();
    cue = new FakeCue();
    scope = effectScope();
    scope.run(() => {
      player = useAudioPlayer({
        getItems: () => [item("a"), item("b"), item("c")],
        getSettings: () => settings,
        resolveUrl: async (current) => `blob:test/${current.id}`,
        audioFactory: () => audio,
        cueFactory: () => cue,
        onIndexChange: (index) => indexChanges.push(index),
        onAutoAdvance: (index) => Boolean(autoAdvance(index)),
      });
    });
    await player.setIndex(0, false);
    indexChanges.length = 0;
  });

  afterEach(() => {
    scope.stop();
  });

  it("plays, cues the shadowing window, then repeats the same item", async () => {
    await player.play();
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe("blob:test/a");
    expect(cue.unlock).toHaveBeenCalled();

    audio.dispatch("ended");
    expect(player.loopCount.value).toBe(1);
    expect(player.state.value).toBe("waiting");
    expect(player.gapPhase.value).toBe("lead-in");
    expect(player.gapRemainingMs.value).toBe(LEAD_IN_MS);
    expect(cue.play).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(200);
    expect(player.gapRemainingMs.value).toBe(300);

    await vi.advanceTimersByTimeAsync(300);
    expect(cue.play).toHaveBeenCalledTimes(1);
    expect(cue.play).toHaveBeenLastCalledWith("start");
    expect(player.gapPhase.value).toBe("cue-start");
    expect(player.gapRemainingMs.value).toBe(CUE_MS);

    await vi.advanceTimersByTimeAsync(CUE_MS);
    expect(player.gapPhase.value).toBe("shadow");
    expect(player.gapRemainingMs.value).toBe(1500 + SHADOW_EXTRA_MS);

    await vi.advanceTimersByTimeAsync(1500 + SHADOW_EXTRA_MS);
    expect(cue.play).toHaveBeenCalledTimes(2);
    expect(cue.play).toHaveBeenLastCalledWith("end");
    expect(player.gapPhase.value).toBe("cue-end");

    await vi.advanceTimersByTimeAsync(CUE_MS);
    expect(player.gapPhase.value).toBe("tail");
    expect(player.gapRemainingMs.value).toBe(TAIL_MS);

    await vi.advanceTimersByTimeAsync(TAIL_MS);
    expect(player.state.value).toBe("playing");
    expect(player.gapPhase.value).toBeNull();
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(player.currentIndex.value).toBe(0);
  });

  it("times one normal-speed read regardless of playback rate", async () => {
    audio.duration = 4;
    audio.dispatch("loadedmetadata");
    settings.rate = 0.25;

    await player.play();
    expect(audio.playbackRate).toBe(0.25);

    audio.dispatch("ended");
    expect(player.gapPhase.value).toBe("lead-in");

    await vi.advanceTimersByTimeAsync(LEAD_IN_MS + CUE_MS);
    expect(player.gapPhase.value).toBe("shadow");
    expect(player.gapRemainingMs.value).toBe(4000 + SHADOW_EXTRA_MS);

    await vi.advanceTimersByTimeAsync(4000 + SHADOW_EXTRA_MS);
    expect(player.gapPhase.value).toBe("cue-end");
  });

  it("keeps the full sentence length for long audio without capping", async () => {
    audio.duration = 60;
    audio.dispatch("loadedmetadata");

    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(LEAD_IN_MS + CUE_MS);
    expect(player.gapPhase.value).toBe("shadow");
    expect(player.gapRemainingMs.value).toBe(60_000 + SHADOW_EXTRA_MS);

    await vi.advanceTimersByTimeAsync(60_000 + SHADOW_EXTRA_MS);
    expect(player.gapPhase.value).toBe("cue-end");
    expect(cue.play).toHaveBeenLastCalledWith("end");
  });

  it("ignores timeupdate while playing", async () => {
    audio.duration = 4;
    audio.dispatch("loadedmetadata");

    await player.play();
    audio.currentTime = 4;
    audio.dispatch("timeupdate");
    expect(player.state.value).toBe("playing");
    expect(player.loopCount.value).toBe(0);

    audio.dispatch("ended");
    expect(player.state.value).toBe("waiting");
    expect(player.loopCount.value).toBe(1);
    expect(player.gapPhase.value).toBe("lead-in");
  });

  it("cancels the start cue when paused during the lead-in", async () => {
    await player.play();
    audio.dispatch("ended");

    player.pause();
    expect(player.state.value).toBe("paused");
    expect(player.gapPhase.value).toBeNull();
    expect(player.gapRemainingMs.value).toBe(0);
    expect(cue.stop).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(20_000);
    expect(cue.play).not.toHaveBeenCalled();
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it("cancels the end cue when paused during shadowing and replays on play", async () => {
    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(LEAD_IN_MS + CUE_MS);
    expect(player.gapPhase.value).toBe("shadow");

    player.pause();
    expect(player.state.value).toBe("paused");
    expect(player.gapPhase.value).toBeNull();

    await vi.advanceTimersByTimeAsync(20_000);
    expect(cue.play).toHaveBeenCalledTimes(1);
    expect(audio.play).toHaveBeenCalledTimes(1);

    await player.play();
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it("cancels pending cues when moving to the next item", async () => {
    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(LEAD_IN_MS + CUE_MS);
    expect(player.gapPhase.value).toBe("shadow");

    await player.next();
    expect(player.currentIndex.value).toBe(1);
    expect(audio.src).toBe("blob:test/b");
    expect(cue.stop).toHaveBeenCalled();

    // Pause before jumping ahead: the fake element never advances its own
    // playhead, and without a pause the recovery watchdog would restart it.
    player.pause();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(cue.play).toHaveBeenCalledTimes(1);
    expect(player.currentIndex.value).toBe(1);
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it("advances to the next item after the maximum number of loops", async () => {
    settings.maxLoops = 2;
    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(player.state.value).toBe("playing");
    expect(player.loopCount.value).toBe(1);
    expect(cue.play).toHaveBeenCalledTimes(2);
    expect(player.currentIndex.value).toBe(0);

    audio.dispatch("ended");
    // The final read still gets the full shadowing window before moving on.
    expect(player.state.value).toBe("waiting");
    expect(player.gapPhase.value).toBe("lead-in");
    expect(player.loopCount.value).toBe(2);

    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(cue.play).toHaveBeenCalledTimes(4);
    expect(autoAdvance).toHaveBeenLastCalledWith(1);
    expect(player.currentIndex.value).toBe(1);
    expect(audio.src).toBe("blob:test/b");
    expect(player.state.value).toBe("playing");
    expect(player.loopCount.value).toBe(0);
    expect(audio.play).toHaveBeenCalledTimes(3);
    expect(indexChanges).toEqual([1]);
  });

  it("wraps to the first item after the last item reaches the loop limit", async () => {
    settings.maxLoops = 1;
    await player.setIndex(2, false);
    indexChanges.length = 0;
    await player.play();

    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(autoAdvance).toHaveBeenLastCalledWith(0);
    expect(player.currentIndex.value).toBe(0);
    expect(player.state.value).toBe("playing");
    expect(indexChanges).toEqual([0]);
  });

  it("holds the item in place when the caller takes over the advance", async () => {
    autoAdvance.mockReturnValue(true);
    settings.maxLoops = 1;
    await player.play();

    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(autoAdvance).toHaveBeenCalledWith(1);
    expect(player.currentIndex.value).toBe(0);
    expect(player.state.value).toBe("waiting");
    expect(player.gapPhase.value).toBeNull();
    expect(player.loopCount.value).toBe(1);
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it("keeps playing an auto-advanced item even when manual next would not", async () => {
    settings.autoPlayNext = false;
    settings.maxLoops = 1;
    await player.play();

    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(player.currentIndex.value).toBe(1);
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it("cancels the pending advance when paused during the final gap", async () => {
    settings.maxLoops = 1;
    await player.play();
    audio.dispatch("ended");

    player.pause();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(player.state.value).toBe("paused");
    expect(player.currentIndex.value).toBe(0);
    expect(autoAdvance).not.toHaveBeenCalled();

    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(player.currentIndex.value).toBe(1);
    expect(autoAdvance).toHaveBeenCalledWith(1);
  });

  it("keeps looping when the cue sound throws", async () => {
    cue.play.mockImplementation(() => {
      throw new Error("cue failed");
    });

    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(
      LEAD_IN_MS + CUE_MS + 1500 + SHADOW_EXTRA_MS + CUE_MS + TAIL_MS,
    );
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(cue.play).toHaveBeenCalledTimes(2);
  });

  it("restarts the same read when the OS silently pauses the element", async () => {
    await player.play();
    expect(audio.play).toHaveBeenCalledTimes(1);

    // iOS pauses the element behind our back: no "ended", no error event.
    audio.paused = true;
    await vi.advanceTimersByTimeAsync(WATCHDOG_INTERVAL_MS);

    expect(player.state.value).toBe("playing");
    expect(audio.paused).toBe(false);
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(player.currentIndex.value).toBe(0);
  });

  it("leaves a read that is still moving alone", async () => {
    await player.play();
    audio.currentTime = 2;
    await vi.advanceTimersByTimeAsync(WATCHDOG_INTERVAL_MS);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(player.state.value).toBe("playing");
  });

  it("ends the cycle when the ended event never arrives", async () => {
    audio.duration = 10;
    audio.dispatch("loadedmetadata");
    await player.play();

    // The playhead reached the end and the element paused, but WebKit never
    // delivered "ended".
    audio.currentTime = 10;
    audio.paused = true;
    audio.ended = true;
    await vi.advanceTimersByTimeAsync(WATCHDOG_INTERVAL_MS);
    expect(player.state.value).toBe("playing");
    expect(player.loopCount.value).toBe(0);

    await vi.advanceTimersByTimeAsync(END_GRACE_MS);
    expect(player.loopCount.value).toBe(1);
    expect(player.state.value).toBe("waiting");
    expect(player.gapPhase.value).toBe("lead-in");
    expect(cue.play).not.toHaveBeenCalled();
  });

  it("does not mistake a normal end for an interruption", async () => {
    await player.play();
    audio.dispatch("ended");

    await vi.advanceTimersByTimeAsync(WATCHDOG_INTERVAL_MS);
    expect(player.state.value).toBe("waiting");
    expect(audio.play).toHaveBeenCalledTimes(1);
  });

  it("reports a pause instead of faking playback when restarts keep failing", async () => {
    await player.play();
    audio.play.mockRejectedValue(Object.assign(new Error("blocked"), { name: "NotAllowedError" }));
    audio.paused = true;

    await vi.advanceTimersByTimeAsync(10_000);

    expect(player.state.value).toBe("paused");
    expect(player.error.value).toContain("系统暂停");
  });

  it("catches up a gap phase after timers were suspended", async () => {
    await player.play();
    audio.dispatch("ended");
    expect(player.gapPhase.value).toBe("lead-in");

    // The page was frozen far longer than the lead-in, but its timers did not
    // run; the next tick must end the phase instead of waiting again.
    vi.setSystemTime(Date.now() + 5_000);
    await vi.advanceTimersByTimeAsync(100);

    expect(player.gapPhase.value).toBe("cue-start");
    expect(cue.play).toHaveBeenCalledWith("start");
  });

  it("advances only when next is requested", async () => {
    await player.play();
    await player.next();
    expect(player.currentIndex.value).toBe(1);
    expect(audio.src).toBe("blob:test/b");
    expect(player.state.value).toBe("playing");
    expect(indexChanges).toContain(1);
  });

  it("does not autoplay the next item when the setting is off", async () => {
    settings.autoPlayNext = false;
    await player.play();
    await player.next();
    expect(player.currentIndex.value).toBe(1);
    expect(player.state.value).toBe("idle");
  });

  it("applies rate changes live", async () => {
    await player.play();
    settings.rate = 0.75;
    await nextTick();
    expect(audio.playbackRate).toBe(0.75);
  });

  it("pauses and flags leaving the page", async () => {
    await player.play();
    player.pauseForHidden();
    expect(player.state.value).toBe("paused");
    expect(player.pausedByVisibility.value).toBe(true);
    expect(audio.paused).toBe(true);
  });

  it("wraps from the last item back to the first", async () => {
    await player.setIndex(2, false);
    await player.play();
    await player.next();
    expect(player.currentIndex.value).toBe(0);
    expect(audio.src).toBe("blob:test/a");
    expect(player.state.value).toBe("playing");
    expect(indexChanges.at(-1)).toBe(0);
  });

  it("wraps without autoplay when the setting is off", async () => {
    settings.autoPlayNext = false;
    await player.setIndex(2, false);
    await player.next();
    expect(player.currentIndex.value).toBe(0);
    expect(player.state.value).toBe("idle");
  });
});
