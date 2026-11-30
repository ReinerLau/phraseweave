import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, nextTick, reactive } from "vue";

import type { LessonItem, Settings } from "../lib/types";
import type { AudioLike } from "./useAudioPlayer";
import { DEFAULT_SETTINGS } from "../lib/types";
import { useAudioPlayer } from "./useAudioPlayer";

class FakeAudio extends EventTarget implements AudioLike {
  src = "";
  currentTime = 0;
  duration = 10;
  paused = true;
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
  let settings: Settings;
  let player: ReturnType<typeof useAudioPlayer>;
  let indexChanges: number[];

  beforeEach(async () => {
    vi.useFakeTimers();
    indexChanges = [];
    settings = reactive({ ...DEFAULT_SETTINGS });
    audio = new FakeAudio();
    scope = effectScope();
    scope.run(() => {
      player = useAudioPlayer({
        getItems: () => [item("a"), item("b"), item("c")],
        getSettings: () => settings,
        resolveUrl: async (current) => `blob:test/${current.id}`,
        audioFactory: () => audio,
        onIndexChange: (index) => indexChanges.push(index),
      });
    });
    await player.setIndex(0, false);
    indexChanges.length = 0;
  });

  afterEach(() => {
    scope.stop();
  });

  it("plays, waits for the configured gap, and repeats the same item", async () => {
    await player.play();
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(audio.src).toBe("blob:test/a");

    audio.dispatch("ended");
    expect(player.loopCount.value).toBe(1);
    expect(player.state.value).toBe("waiting");
    expect(player.gapRemainingMs.value).toBe(1500);

    await vi.advanceTimersByTimeAsync(1400);
    expect(player.state.value).toBe("waiting");
    await vi.advanceTimersByTimeAsync(100);
    expect(player.state.value).toBe("playing");
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(player.currentIndex.value).toBe(0);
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

  it("stops after the maximum number of loops without advancing", async () => {
    settings.maxLoops = 2;
    await player.play();
    audio.dispatch("ended");
    await vi.advanceTimersByTimeAsync(1500);
    expect(player.state.value).toBe("playing");
    audio.dispatch("ended");
    expect(player.state.value).toBe("waiting");
    expect(player.loopCount.value).toBe(2);

    await vi.advanceTimersByTimeAsync(10_000);
    expect(audio.play).toHaveBeenCalledTimes(2);
    expect(player.currentIndex.value).toBe(0);
  });

  it("applies rate and interval changes live", async () => {
    await player.play();
    settings.rate = 0.75;
    await nextTick();
    expect(audio.playbackRate).toBe(0.75);

    audio.dispatch("ended");
    settings.intervalMs = 4000;
    await nextTick();
    expect(player.gapRemainingMs.value).toBe(4000);
    await vi.advanceTimersByTimeAsync(4000);
    expect(player.state.value).toBe("playing");
  });

  it("loops a manual A-B range", async () => {
    player.enableAB(true);
    player.setA(1);
    player.setB(3);
    await player.play();
    expect(audio.currentTime).toBe(1);

    player.seek(2);
    expect(audio.currentTime).toBe(2);
    expect(player.position.value).toBe(2);

    audio.currentTime = 3;
    audio.dispatch("timeupdate");
    expect(player.state.value).toBe("waiting");
    expect(player.loopCount.value).toBe(1);

    await vi.advanceTimersByTimeAsync(1500);
    expect(audio.currentTime).toBe(1);
    expect(player.state.value).toBe("playing");
  });

  it("rejects an invalid B point", () => {
    player.enableAB(true);
    player.setA(4);
    player.setB(2);
    expect(player.error.value).toContain("B 点");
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

  it("resets A-B when the item changes", async () => {
    player.enableAB(true);
    player.setA(1);
    player.setB(3);
    await player.next();
    expect(player.abEnabled.value).toBe(false);
    expect(player.abA.value).toBe(0);
    expect(player.abB.value).toBeNull();
  });
});
