import type { Lesson } from "../lib/types";

import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";

import { saveProgress } from "../lib/progress";
import LessonCard from "./LessonCard.vue";

const lesson: Lesson = {
  format: "phraseweave-pack-v1",
  id: "demo",
  title: "示例课程",
  createdAt: new Date(0).toISOString(),
  voice: { model: "kokoro", name: "af_heart", baseRate: 1 },
  items: [
    {
      id: "demo-1",
      kind: "sentence",
      groupId: "demo",
      english: "Hello.",
      chinese: "你好。",
      audio: "audio/0123456789abcdef.mp3",
    },
  ],
  importedAt: 1,
  totalBytes: 1024 * 1024,
};

beforeEach(() => {
  localStorage.clear();
});

function mountCard() {
  return mount(LessonCard, { props: { lesson } });
}

describe("LessonCard", () => {
  it("shows the title and a start action", () => {
    const wrapper = mountCard();

    expect(wrapper.get(".lesson-card-title").text()).toBe("示例课程");
    const open = wrapper.get(".lesson-open");
    expect(open.text()).toContain("开始");
    expect(open.classes()).not.toContain("is-continue");
    expect(open.attributes("aria-label")).toBe("开始：示例课程");
  });

  it("opens from the row and from the action without double emitting", async () => {
    const wrapper = mountCard();

    await wrapper.get(".lesson-card").trigger("click");
    expect(wrapper.emitted("open")).toHaveLength(1);

    await wrapper.get(".lesson-open").trigger("click");
    expect(wrapper.emitted("open")).toHaveLength(2);
  });

  it("marks a started course as continue and keeps the title in the label", () => {
    saveProgress(lesson.id, "sentence", { index: 2, updatedAt: 0 });

    const wrapper = mountCard();
    const open = wrapper.get(".lesson-open");
    expect(open.text()).toContain("继续");
    expect(open.classes()).toContain("is-continue");
    expect(open.attributes("aria-label")).toBe("继续：示例课程");
  });
});
