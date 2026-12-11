import "fake-indexeddb/auto";

import type { UseAudioPlayerOptions } from "../composables/useAudioPlayer";
import type { Lesson } from "../lib/types";
import type { Ref } from "vue";

import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, ref } from "vue";

import { loadRounds } from "../lib/progress";
import PlayerView from "./PlayerView.vue";

const lesson: Lesson = {
  format: "phraseweave-pack-v1",
  id: "multi",
  title: "多句课程",
  createdAt: new Date(0).toISOString(),
  voice: { model: "kokoro", name: "af_heart", baseRate: 1 },
  items: [
    {
      id: "multi-1",
      kind: "sentence",
      groupId: "multi",
      english: "First sentence.",
      chinese: "第一句。",
      audio: "audio/0123456789abcdef.mp3",
    },
    {
      id: "multi-2",
      kind: "sentence",
      groupId: "multi",
      english: "Second sentence.",
      chinese: "第二句。",
      audio: "audio/fedcba9876543210.mp3",
    },
    {
      id: "multi-3",
      kind: "sentence",
      groupId: "multi",
      english: "Third sentence.",
      chinese: "第三句。",
      audio: "audio/aaaabbbbccccdddd.mp3",
    },
  ],
  importedAt: 1,
  totalBytes: 0,
};

type TestState = "idle" | "playing" | "waiting" | "paused" | "error";

let captured: UseAudioPlayerOptions | undefined;
let currentIndex: Ref<number>;
let state: Ref<TestState>;
let loopCount: Ref<number>;
let setIndex: ReturnType<typeof vi.fn>;
let next: ReturnType<typeof vi.fn>;

// The player itself is unit-tested separately; this spec only covers how the
// view wires the auto-advance hook to the round confirmation.
vi.mock("../composables/useAudioPlayer", () => ({
  useAudioPlayer: (options: UseAudioPlayerOptions) => {
    captured = options;
    const items = computed(() => options.getItems());
    return {
      audio: {},
      state,
      currentIndex,
      currentItem: computed(() => items.value[currentIndex.value]),
      loopCount,
      gapPhase: ref(null),
      gapRemainingMs: ref(0),
      error: ref(""),
      pausedByVisibility: ref(false),
      isPlaying: computed(() => state.value === "playing"),
      totalItems: computed(() => items.value.length),
      play: vi.fn(),
      pause: vi.fn(),
      toggle: vi.fn(),
      next,
      previous: vi.fn(),
      stop: vi.fn(),
      setIndex,
      pauseForHidden: vi.fn(),
      loadCurrent: vi.fn(),
    };
  },
}));

beforeEach(() => {
  localStorage.clear();
  captured = undefined;
  currentIndex = ref(2);
  state = ref("idle");
  loopCount = ref(0);
  setIndex = vi.fn(async (index: number) => {
    currentIndex.value = index;
  });
  next = vi.fn(async () => undefined);
});

async function mountPlayer() {
  const wrapper = mount(PlayerView, { props: { lesson, mode: "sentence" } });
  await flushPromises();
  // Restoring the saved position calls setIndex(0) on mount; move back to the
  // last item so the limit trigger is in scope.
  currentIndex.value = 2;
  await flushPromises();
  return wrapper;
}

function click(wrapper: Awaited<ReturnType<typeof mountPlayer>>, label: string) {
  const button = wrapper.findAll(".modal-actions button").find((item) => item.text() === label);
  expect(button).toBeDefined();
  return button!.trigger("click");
}

describe("PlayerView round confirmation", () => {
  it("prompts for the round when a finite loop reaches the last item", async () => {
    const wrapper = await mountPlayer();

    expect(captured).toBeDefined();
    expect(captured!.onAutoAdvance!(0)).toBe(true);
    await flushPromises();

    expect(wrapper.get(".modal-card").attributes("aria-label")).toBe("计入轮次");
    expect(wrapper.get(".round-old").text()).toBe("0");
    expect(wrapper.get(".round-new").text()).toBe("1");
  });

  it("does not prompt when the loop advances between items", async () => {
    const wrapper = await mountPlayer();
    currentIndex.value = 0;
    await flushPromises();

    expect(captured!.onAutoAdvance!(1)).toBe(false);
    await flushPromises();

    expect(wrapper.find(".modal-card").exists()).toBe(false);
  });

  it("counts the round and moves on after confirming", async () => {
    const wrapper = await mountPlayer();
    captured!.onAutoAdvance!(0);
    await flushPromises();

    await click(wrapper, "计入本轮");
    await flushPromises();

    expect(loadRounds(lesson.id)).toBe(1);
    expect(next).toHaveBeenCalledTimes(1);
    expect(wrapper.find(".modal-card").exists()).toBe(false);
  });

  it("replays the last item when the auto prompt is cancelled", async () => {
    const wrapper = await mountPlayer();
    captured!.onAutoAdvance!(0);
    await flushPromises();

    await click(wrapper, "取消");
    await flushPromises();

    expect(setIndex).toHaveBeenLastCalledWith(2, true);
    expect(loadRounds(lesson.id)).toBe(0);
    expect(wrapper.find(".modal-card").exists()).toBe(false);
  });

  it("keeps the manual cancel behaviour at the last item", async () => {
    const wrapper = await mountPlayer();

    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();
    expect(wrapper.get(".modal-card").attributes("aria-label")).toBe("计入轮次");

    await click(wrapper, "取消");
    await flushPromises();

    expect(setIndex).not.toHaveBeenCalledWith(2, true);
    expect(wrapper.find(".modal-card").exists()).toBe(false);
  });
});
