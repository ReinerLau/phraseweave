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

function expectMasked(wrapper: ReturnType<typeof mountCard>, selector: string, masked: boolean) {
  const el = wrapper.get(selector);
  expect(el.classes().includes("is-masked")).toBe(masked);
  expect(el.attributes("aria-hidden")).toBe(masked ? "true" : undefined);
}

describe("SubtitleCard", () => {
  it("blurs both by default and offers the card as the reveal control", () => {
    const wrapper = mountCard();

    expect(wrapper.get(".subtitle-english").text()).toBe(item.english);
    expect(wrapper.get(".subtitle-chinese").text()).toBe(item.chinese);
    expectMasked(wrapper, ".subtitle-english", true);
    expectMasked(wrapper, ".subtitle-chinese", true);
    expect(wrapper.find(".subtitle-masked").exists()).toBe(false);
    expect(wrapper.text()).toContain("点卡片看答案");
    expect(wrapper.text()).toContain("片段 1/2");

    const card = wrapper.get(".subtitle-card");
    expect(card.attributes("role")).toBe("button");
    expect(card.attributes("tabindex")).toBe("0");
    expect(card.classes()).toContain("is-revealable");
  });

  it("reveals both on click without replacing the answer nodes", async () => {
    const wrapper = mountCard();
    const card = wrapper.get(".subtitle-card");
    const english = wrapper.get(".subtitle-english").element;
    const chinese = wrapper.get(".subtitle-chinese").element;

    await card.trigger("click");

    expect(wrapper.get(".subtitle-english").element).toBe(english);
    expect(wrapper.get(".subtitle-chinese").element).toBe(chinese);
    expectMasked(wrapper, ".subtitle-english", false);
    expectMasked(wrapper, ".subtitle-chinese", false);
    expect(wrapper.text()).not.toContain("切句后自动收起");
    expect(wrapper.find(".subtitle-hint").exists()).toBe(false);
    expect(card.attributes("role")).toBeUndefined();
    expect(card.classes()).not.toContain("is-revealable");

    await card.trigger("click");

    expectMasked(wrapper, ".subtitle-english", false);
    expectMasked(wrapper, ".subtitle-chinese", false);
  });

  it("reveals both with the keyboard", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("keydown", { key: "Enter" });

    expectMasked(wrapper, ".subtitle-english", false);
    expectMasked(wrapper, ".subtitle-chinese", false);
  });

  it("resets the reveal when the current item changes", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("click");
    expectMasked(wrapper, ".subtitle-english", false);

    await wrapper.setProps({ item: otherItem });

    expect(wrapper.get(".subtitle-english").text()).toBe(otherItem.english);
    expect(wrapper.get(".subtitle-chinese").text()).toBe(otherItem.chinese);
    expectMasked(wrapper, ".subtitle-english", true);
    expectMasked(wrapper, ".subtitle-chinese", true);
    expect(wrapper.get(".subtitle-card").attributes("role")).toBe("button");
  });

  it("still offers the card when only one side is persistently shown", async () => {
    const englishOnly = mountCard({ alwaysShowEnglish: true });
    expectMasked(englishOnly, ".subtitle-english", false);
    expectMasked(englishOnly, ".subtitle-chinese", true);
    expect(englishOnly.get(".subtitle-card").attributes("role")).toBe("button");

    await englishOnly.get(".subtitle-card").trigger("click");
    expectMasked(englishOnly, ".subtitle-chinese", false);

    const chineseOnly = mountCard({ alwaysShowChinese: true });
    expectMasked(chineseOnly, ".subtitle-english", true);
    expectMasked(chineseOnly, ".subtitle-chinese", false);
    expect(chineseOnly.get(".subtitle-card").attributes("role")).toBe("button");

    await chineseOnly.get(".subtitle-card").trigger("click");
    expectMasked(chineseOnly, ".subtitle-english", false);
  });

  it("shows both without interaction when both are persistently shown", () => {
    const wrapper = mountCard({ alwaysShowEnglish: true, alwaysShowChinese: true });

    expectMasked(wrapper, ".subtitle-english", false);
    expectMasked(wrapper, ".subtitle-chinese", false);
    expect(wrapper.text()).not.toContain("设置中常驻显示");
    expect(wrapper.find(".subtitle-hint").exists()).toBe(false);
    expect(wrapper.get(".subtitle-card").attributes("role")).toBeUndefined();
    expect(wrapper.get(".subtitle-card").attributes("tabindex")).toBeUndefined();
  });

  it("shows the missing-translation placeholder without masking it", async () => {
    const wrapper = mountCard({ item: { ...item, chinese: undefined } });
    const placeholder = wrapper.get(".subtitle-chinese.is-muted");

    expect(placeholder.text()).toContain("（无译文）");
    expect(placeholder.classes()).not.toContain("is-masked");
    expect(placeholder.attributes("aria-hidden")).toBeUndefined();
    expectMasked(wrapper, ".subtitle-english", true);

    await wrapper.get(".subtitle-card").trigger("click");

    expect(placeholder.text()).toContain("（无译文）");
    expectMasked(wrapper, ".subtitle-english", false);
  });

  it("clears a transient reveal when a persistent setting changes", async () => {
    const wrapper = mountCard();

    await wrapper.get(".subtitle-card").trigger("click");
    expectMasked(wrapper, ".subtitle-english", false);

    await wrapper.setProps({ alwaysShowChinese: true });

    expectMasked(wrapper, ".subtitle-english", true);
    expectMasked(wrapper, ".subtitle-chinese", false);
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
