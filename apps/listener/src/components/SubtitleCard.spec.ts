import type { VueWrapper } from "@vue/test-utils";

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

const otherItem: LessonItem = {
  id: "g002-1",
  kind: "sentence",
  groupId: "g002",
  english: "She left before dawn",
  chinese: "她在黎明前离开",
  audio: "audio/fedcba9876543210.mp3",
};

function mountCard(
  overrides: Partial<{
    item: LessonItem | undefined;
    alwaysShowEnglish: boolean;
    alwaysShowChinese: boolean;
    playing: boolean;
  }> = {},
) {
  return mount(SubtitleCard, {
    props: {
      item,
      alwaysShowEnglish: false,
      alwaysShowChinese: false,
      playing: false,
      ...overrides,
    },
  });
}

function findButton(wrapper: VueWrapper, label: string) {
  return wrapper.findAll("button").find((button) => button.text() === label);
}

describe("SubtitleCard", () => {
  it("hides English and Chinese by default and shows the two peek controls", () => {
    const wrapper = mountCard();

    expect(wrapper.text()).not.toContain(item.english);
    expect(wrapper.text()).not.toContain(item.chinese);
    expect(wrapper.text()).toContain("原文和中文已隐藏");
    expect(wrapper.text()).toContain("片段 1/2");
    expect(findButton(wrapper, "看原文")).toBeDefined();
    expect(findButton(wrapper, "看中文")).toBeDefined();
  });

  it("reveals only English and can hide it again", async () => {
    const wrapper = mountCard();

    await findButton(wrapper, "看原文")?.trigger("click");

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).not.toContain(item.chinese);
    expect(findButton(wrapper, "收起原文")).toBeDefined();

    await findButton(wrapper, "收起原文")?.trigger("click");

    expect(wrapper.text()).not.toContain(item.english);
    expect(findButton(wrapper, "看原文")).toBeDefined();
  });

  it("reveals only Chinese and can hide it again", async () => {
    const wrapper = mountCard();

    await findButton(wrapper, "看中文")?.trigger("click");

    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).not.toContain(item.english);
    expect(findButton(wrapper, "收起中文")).toBeDefined();

    await findButton(wrapper, "收起中文")?.trigger("click");

    expect(wrapper.text()).not.toContain(item.chinese);
    expect(findButton(wrapper, "看中文")).toBeDefined();
  });

  it("keeps the two peek states independent", async () => {
    const wrapper = mountCard();

    await findButton(wrapper, "看原文")?.trigger("click");
    await findButton(wrapper, "看中文")?.trigger("click");
    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);

    await findButton(wrapper, "收起原文")?.trigger("click");
    expect(wrapper.text()).not.toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
  });

  it("resets both peeks when the current item changes", async () => {
    const wrapper = mountCard();

    await findButton(wrapper, "看原文")?.trigger("click");
    await findButton(wrapper, "看中文")?.trigger("click");
    expect(wrapper.text()).toContain(item.english);

    await wrapper.setProps({ item: otherItem });

    expect(wrapper.text()).not.toContain(otherItem.english);
    expect(wrapper.text()).not.toContain(otherItem.chinese);
    expect(findButton(wrapper, "看原文")).toBeDefined();
    expect(findButton(wrapper, "看中文")).toBeDefined();
  });

  it("clears a peek when that type becomes persistently shown", async () => {
    const wrapper = mountCard();

    await findButton(wrapper, "看原文")?.trigger("click");
    expect(wrapper.text()).toContain(item.english);

    await wrapper.setProps({ alwaysShowEnglish: true });
    expect(findButton(wrapper, "看原文")).toBeUndefined();
    expect(wrapper.text()).toContain(item.english);

    await wrapper.setProps({ alwaysShowEnglish: false });
    expect(wrapper.text()).not.toContain(item.english);
  });

  it("keeps English visible when it is persistently shown", async () => {
    const wrapper = mountCard({ alwaysShowEnglish: true });

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).not.toContain(item.chinese);
    expect(findButton(wrapper, "看原文")).toBeUndefined();
    expect(findButton(wrapper, "看中文")).toBeDefined();

    await findButton(wrapper, "看中文")?.trigger("click");
    expect(wrapper.text()).toContain(item.chinese);
  });

  it("keeps Chinese visible when it is persistently shown", async () => {
    const wrapper = mountCard({ alwaysShowChinese: true });

    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).not.toContain(item.english);
    expect(findButton(wrapper, "看中文")).toBeUndefined();
    expect(findButton(wrapper, "看原文")).toBeDefined();

    await findButton(wrapper, "看原文")?.trigger("click");
    expect(wrapper.text()).toContain(item.english);
  });

  it("shows no peek controls when both are persistently shown", () => {
    const wrapper = mountCard({ alwaysShowEnglish: true, alwaysShowChinese: true });

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).toContain("设置中常驻显示");
    expect(wrapper.findAll("button")).toHaveLength(0);
  });

  it("shows a missing-translation placeholder when Chinese is peeked", async () => {
    const wrapper = mountCard({
      item: { ...item, chinese: undefined },
    });

    await findButton(wrapper, "看中文")?.trigger("click");

    expect(wrapper.text()).toContain("（无译文）");
  });

  it("marks the card as playing and shows the empty state", () => {
    const playing = mountCard({ playing: true });
    expect(playing.find(".subtitle-card").classes()).toContain("is-playing");

    const empty = mountCard({ item: undefined });
    expect(empty.text()).toContain("没有可朗读的内容");
  });
});
