import type { ContentMode, LessonItem } from "../lib/types";

import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";

import JumpListSheet from "./JumpListSheet.vue";

const items: LessonItem[] = [
  {
    id: "g001-seg-1",
    kind: "segment",
    groupId: "g001",
    segmentIndex: 1,
    segmentCount: 2,
    english: "The morning train was almost empty",
    chinese: "早晨的列车几乎空无一人",
    audio: "audio/0123456789abcdef.mp3",
  },
  {
    id: "g001-seg-2",
    kind: "segment",
    groupId: "g001",
    segmentIndex: 2,
    segmentCount: 2,
    english: "and the platform smelled of rain",
    chinese: "站台上飘着雨的味道",
    audio: "audio/fedcba9876543210.mp3",
  },
  {
    id: "g001",
    kind: "sentence",
    groupId: "g001",
    english: "The morning train was almost empty, and the platform smelled of rain.",
    chinese: "早晨的列车几乎空无一人，站台上飘着雨的味道。",
    audio: "audio/aaaabbbbccccdddd.mp3",
  },
];

function mountSheet(
  overrides: Partial<{
    open: boolean;
    items: LessonItem[];
    mode: ContentMode;
    currentIndex: number;
  }> = {},
) {
  return mount(JumpListSheet, {
    props: {
      open: true,
      items,
      mode: "all",
      currentIndex: 1,
      ...overrides,
    },
  });
}

describe("JumpListSheet", () => {
  it("lists the current mode items with matching numbers, badges and current state", () => {
    const wrapper = mountSheet();

    expect(wrapper.get("#jump-list-title").text()).toBe("全部分句列表");
    expect(wrapper.findAll(".jump-row")).toHaveLength(3);
    expect(wrapper.get(".jump-note").text()).toContain("共 3 条");
    expect(wrapper.get(".jump-note").text()).toContain("当前第 2 条");
    expect(wrapper.get(".jump-hint").text()).toContain("英文原文");

    const current = wrapper.get('[data-index="1"]');
    expect(current.classes()).toContain("is-current");
    expect(current.attributes("aria-current")).toBe("true");
    expect(current.text()).toContain("片段 2/2");
    expect(current.text()).toContain("当前");

    expect(wrapper.get('[data-index="0"]').text()).toContain("片段 1/2");
    expect(wrapper.get('[data-index="0"]').attributes("aria-current")).toBeUndefined();
    expect(wrapper.get('[data-index="2"]').text()).toContain("完整句");
    expect(wrapper.get(".jump-index").text()).toBe("1");
  });

  it("shows the sentence-only title for sentence mode", () => {
    const wrapper = mountSheet({
      items: items.filter((item) => item.kind === "sentence"),
      mode: "sentence",
      currentIndex: 0,
    });

    expect(wrapper.get("#jump-list-title").text()).toBe("完整句列表");
    expect(wrapper.findAll(".jump-row")).toHaveLength(1);
  });

  it("emits the selected zero-based index", async () => {
    const wrapper = mountSheet();

    await wrapper.get('[data-index="2"]').trigger("click");

    expect(wrapper.emitted("select")).toEqual([[2]]);
  });

  it("closes from the close button, the backdrop and Escape", async () => {
    const closeButton = mountSheet();
    await closeButton.get('button[aria-label="关闭句子列表"]').trigger("click");
    expect(closeButton.emitted("close")).toHaveLength(1);

    const backdrop = mountSheet();
    await backdrop.get(".sheet-backdrop").trigger("click");
    expect(backdrop.emitted("close")).toHaveLength(1);

    const escape = mountSheet();
    await escape.get(".sheet-backdrop").trigger("keydown", { key: "Escape" });
    expect(escape.emitted("close")).toHaveLength(1);
  });

  it("scrolls the current row into view when opened", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      const wrapper = mountSheet({ open: false });
      await wrapper.setProps({ open: true });
      await flushPromises();

      expect(scrollIntoView).toHaveBeenCalledWith({ block: "center" });
    } finally {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", descriptor);
      else Reflect.deleteProperty(HTMLElement.prototype, "scrollIntoView");
    }
  });

  it("shows an empty state when there is nothing to jump to", () => {
    const wrapper = mountSheet({ items: [], currentIndex: 0 });

    expect(wrapper.text()).toContain("这门课程没有可跳转的条目");
  });

  it("filters by English text without dropping original numbers", async () => {
    const wrapper = mountSheet();
    const input = wrapper.get(".jump-search-input");

    expect(input.attributes("placeholder")).toBe("搜索英文原文");
    expect(input.attributes("aria-controls")).toBe("jump-list-results");
    expect(wrapper.find("#jump-list-results").exists()).toBe(true);

    await input.setValue("PLATFORM");
    await flushPromises();

    expect(wrapper.get(".jump-note").text()).toContain("找到 2 条");
    expect(wrapper.get(".jump-note").text()).toContain("共 3 条");
    expect(wrapper.findAll(".jump-row")).toHaveLength(2);
    expect(wrapper.find('[data-index="0"]').exists()).toBe(false);
    expect(wrapper.get('[data-index="1"]').text()).toContain("and the platform");
    expect(wrapper.get('[data-index="2"]').text()).toContain("The morning train");
  });

  it("selects the original index by click and by Enter", async () => {
    const clicked = mountSheet();
    await clicked.get(".jump-search-input").setValue("platform");
    await flushPromises();

    await clicked.get('[data-index="1"]').trigger("click");
    expect(clicked.emitted("select")).toEqual([[1]]);

    const entered = mountSheet();
    const input = entered.get(".jump-search-input");
    await input.setValue("platform");
    await flushPromises();
    await input.trigger("keydown", { key: "Enter" });

    expect(entered.emitted("select")).toEqual([[1]]);
  });

  it("does not jump on Enter without a query", async () => {
    const wrapper = mountSheet();

    await wrapper.get(".jump-search-input").trigger("keydown", { key: "Enter" });

    expect(wrapper.emitted("select")).toBeUndefined();
  });

  it("clears the query and shows a no-match state", async () => {
    const wrapper = mountSheet();
    const input = wrapper.get(".jump-search-input");

    await input.setValue("zzz");
    await flushPromises();
    expect(wrapper.findAll(".jump-row")).toHaveLength(0);
    expect(wrapper.text()).toContain("没有找到匹配的句子");

    await wrapper.get('button[aria-label="清除搜索"]').trigger("click");
    await flushPromises();

    expect(wrapper.findAll(".jump-row")).toHaveLength(3);
    expect((wrapper.get(".jump-search-input").element as HTMLInputElement).value).toBe("");
  });

  it("clears the query before Escape closes the sheet", async () => {
    const wrapper = mountSheet();
    const input = wrapper.get(".jump-search-input");

    await input.setValue("platform");
    await flushPromises();
    await input.trigger("keydown", { key: "Escape" });
    await flushPromises();

    expect(wrapper.emitted("close")).toBeUndefined();
    expect((input.element as HTMLInputElement).value).toBe("");

    await input.trigger("keydown", { key: "Escape" });
    expect(wrapper.emitted("close")).toHaveLength(1);
  });

  it("resets the query when the sheet is reopened", async () => {
    const wrapper = mountSheet({ open: false });
    await wrapper.setProps({ open: true });
    await flushPromises();

    await wrapper.get(".jump-search-input").setValue("platform");
    await flushPromises();
    expect(wrapper.findAll(".jump-row")).toHaveLength(2);

    await wrapper.setProps({ open: false });
    await wrapper.setProps({ open: true });
    await flushPromises();

    expect((wrapper.get(".jump-search-input").element as HTMLInputElement).value).toBe("");
    expect(wrapper.findAll(".jump-row")).toHaveLength(3);
  });
});
