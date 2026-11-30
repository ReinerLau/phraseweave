import type { LessonItem } from "../lib/types";

import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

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
    status: string;
  }> = {},
) {
  return mount(SubtitleCard, {
    props: {
      item,
      alwaysShowEnglish: false,
      alwaysShowChinese: false,
      playing: false,
      status: "准备开始",
      ...overrides,
    },
  });
}

describe("SubtitleCard", () => {
  it("hides both by default and offers the card as the reveal control", () => {
    const wrapper = mountCard();

    expect(wrapper.text()).not.toContain(item.english);
    expect(wrapper.text()).not.toContain(item.chinese);
    expect(wrapper.text()).toContain("原文和中文已隐藏");
    expect(wrapper.text()).toContain("点卡片看答案");
    expect(wrapper.text()).toContain("片段 1/2");

    const card = wrapper.get(".subtitle-card");
    expect(card.attributes("role")).toBe("button");
    expect(card.attributes("tabindex")).toBe("0");
    expect(card.classes()).toContain("is-revealable");
  });

  it("reveals both on click and does not collapse on a second click", async () => {
    const wrapper = mountCard();
    const card = wrapper.get(".subtitle-card");

    await card.trigger("click");

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).toContain("切句后自动收起");
    expect(card.attributes("role")).toBeUndefined();
    expect(card.classes()).not.toContain("is-revealable");

    await card.trigger("click");

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
  });

  it("reveals both with the keyboard", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("keydown", { key: "Enter" });

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
  });

  it("resets the reveal when the current item changes", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("click");
    expect(wrapper.text()).toContain(item.english);

    await wrapper.setProps({ item: otherItem });

    expect(wrapper.text()).not.toContain(otherItem.english);
    expect(wrapper.text()).not.toContain(otherItem.chinese);
    expect(wrapper.get(".subtitle-card").attributes("role")).toBe("button");
  });

  it("still offers the card when only one side is persistently shown", async () => {
    const englishOnly = mountCard({ alwaysShowEnglish: true });
    expect(englishOnly.text()).toContain(item.english);
    expect(englishOnly.text()).not.toContain(item.chinese);
    expect(englishOnly.get(".subtitle-card").attributes("role")).toBe("button");

    await englishOnly.get(".subtitle-card").trigger("click");
    expect(englishOnly.text()).toContain(item.chinese);

    const chineseOnly = mountCard({ alwaysShowChinese: true });
    expect(chineseOnly.text()).toContain(item.chinese);
    expect(chineseOnly.text()).not.toContain(item.english);

    await chineseOnly.get(".subtitle-card").trigger("click");
    expect(chineseOnly.text()).toContain(item.english);
  });

  it("shows both without interaction when both are persistently shown", () => {
    const wrapper = mountCard({ alwaysShowEnglish: true, alwaysShowChinese: true });

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
    expect(wrapper.text()).toContain("设置中常驻显示");
    expect(wrapper.get(".subtitle-card").attributes("role")).toBeUndefined();
    expect(wrapper.get(".subtitle-card").attributes("tabindex")).toBeUndefined();
  });

  it("shows a missing-translation placeholder after revealing", async () => {
    const wrapper = mountCard({ item: { ...item, chinese: undefined } });

    await wrapper.get(".subtitle-card").trigger("click");

    expect(wrapper.text()).toContain(item.english);
    expect(wrapper.text()).toContain("（无译文）");
  });

  it("clears a transient reveal when a persistent setting changes", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("click");
    expect(wrapper.text()).toContain(item.english);

    await wrapper.setProps({ alwaysShowChinese: true });

    expect(wrapper.text()).not.toContain(item.english);
    expect(wrapper.text()).toContain(item.chinese);
  });

  it("marks the card as playing and shows the empty state", () => {
    const playing = mountCard({ playing: true });
    expect(playing.find(".subtitle-card").classes()).toContain("is-playing");

    const empty = mountCard({ item: undefined });
    expect(empty.text()).toContain("没有可朗读的内容");
    expect(empty.get(".subtitle-card").attributes("role")).toBeUndefined();
  });

  it("renders the loop status in the card footer", () => {
    const idle = mountCard({ status: "准备开始" });
    expect(idle.get(".subtitle-status").text()).toBe("准备开始");
    expect(idle.get(".subtitle-status .loop-dot").classes()).not.toContain("is-active");
    expect(idle.find(".sound-wave").exists()).toBe(false);

    const playing = mountCard({ status: "第 2 遍", playing: true });
    expect(playing.get(".subtitle-status").text()).toBe("第 2 遍");
    expect(playing.get(".subtitle-status .loop-dot").classes()).toContain("is-active");
  });
});
