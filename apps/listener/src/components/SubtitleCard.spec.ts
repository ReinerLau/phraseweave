import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import type { LessonItem } from "../lib/types";
import SubtitleCard from "./SubtitleCard.vue";

const item: LessonItem = {
  id: "g001-s1",
  kind: "segment",
  groupId: "g001",
  segmentIndex: 1,
  segmentCount: 2,
  english: "The morning train was almost empty",
  chinese: "早晨的列车几乎空无一人",
  audio: "audio/0123456789abcdef.mp3",
};

describe("SubtitleCard", () => {
  it("shows the item, translation and fragment badge", () => {
    const wrapper = mount(SubtitleCard, {
      props: { item, showChinese: true, playing: true },
    });
    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).toContain("片段 1/2");
    expect(wrapper.find(".subtitle-card").classes()).toContain("is-playing");
  });

  it("hides Chinese on request and emits the toggle", async () => {
    const wrapper = mount(SubtitleCard, {
      props: { item, showChinese: false, playing: false },
    });
    expect(wrapper.text()).not.toContain(item.chinese);
    await wrapper.get(".subtitle-card").trigger("click");
    expect(wrapper.emitted("toggleChinese")).toHaveLength(1);
  });

  it("shows a placeholder for an empty item", () => {
    const wrapper = mount(SubtitleCard, {
      props: { item: undefined, showChinese: true, playing: false },
    });
    expect(wrapper.text()).toContain("没有可朗读的内容");
  });
});
