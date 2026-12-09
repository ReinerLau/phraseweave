import "fake-indexeddb/auto";

import type { Lesson } from "./lib/types";

import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App.vue";
import { loadLastMode, loadProgress, loadRounds, saveProgress, saveRounds } from "./lib/progress";
import { resetSettingsForTests, SETTINGS_KEY } from "./lib/settings";
import { getLesson, putLessonWithAudio, resetStorageForTests } from "./lib/storage";
import { APP_VERSION } from "./lib/version";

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
  totalBytes: 0,
};

const multiLesson: Lesson = {
  ...lesson,
  id: "multi",
  title: "多句课程",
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
};

beforeEach(async () => {
  window.location.hash = "#/";
  localStorage.clear();
  resetSettingsForTests();
  await resetStorageForTests();
});

describe("App", () => {
  it("renders the empty catalog from local storage", async () => {
    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".catalog-view").exists()).toBe(true));
    expect(wrapper.get(".brand").text()).toContain("Phraseweave");
    expect(wrapper.get(".catalog-intro h1").text()).toContain("极致重复");
    expect(wrapper.get(".catalog-intro h1").text()).toContain("脱口而出");
    expect(wrapper.find(".catalog-lead").exists()).toBe(false);
    expect(wrapper.text()).toContain("先导入一个课程包");
    expect(wrapper.text()).toContain("导入课程包");
    expect(wrapper.text()).not.toContain("正在读取本地课程");
  });

  it("opens the settings sheet", async () => {
    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".catalog-view").exists()).toBe(true));
    const settingsButton = wrapper.get('button[aria-label="设置"]');
    await settingsButton.trigger("click");
    expect(wrapper.text()).toContain("播放偏好");
    expect(wrapper.text()).toContain("朗读模式");
    expect(wrapper.text()).toContain("朗读速度");
    expect(wrapper.text()).toContain("循环次数");
    expect(wrapper.text()).not.toContain("循环间隔");
    expect(wrapper.text()).not.toContain("A-B");
    expect(wrapper.text()).toContain("常驻显示原文");
    expect(wrapper.text()).toContain("常驻显示中文");
    expect(wrapper.text()).toContain("显示顶部进度");
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(wrapper.get(".sheet-version").text()).toBe(`Phraseweave v${APP_VERSION}`);
  });

  it("hides the top progress from settings and remembers the opt-out", async () => {
    await putLessonWithAudio(lesson, new Map());
    window.location.hash = "#/lesson/demo";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));
    expect(wrapper.find(".player-progress").exists()).toBe(true);

    await wrapper.get('button[aria-label="设置"]').trigger("click");
    const row = wrapper
      .findAll("label.toggle-row")
      .find((label) => label.text().includes("显示顶部进度"));
    expect(row).toBeDefined();
    const input = row!.get('input[type="checkbox"]');
    expect((input.element as HTMLInputElement).checked).toBe(true);

    await input.setValue(false);

    expect(wrapper.find(".player-progress").exists()).toBe(false);
    expect(wrapper.get(".player-rounds").text().replace(/\s+/g, "")).toBe("第1轮");
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      showProgress: false,
    });
  });

  it("keeps the loop status inside the subtitle card", async () => {
    await putLessonWithAudio(lesson, new Map());
    window.location.hash = "#/lesson/demo";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    expect(wrapper.find(".player-main > .loop-status").exists()).toBe(false);
    const visible = wrapper.get(".subtitle-card .subtitle-status");
    expect(visible.find(".loop-dot").exists()).toBe(true);
    expect(visible.text()).not.toBe("");
    expect(wrapper.get('.player-main .visually-hidden[aria-live="polite"]').text()).toBe(
      visible.text(),
    );
  });

  it("deletes the open lesson from the settings sheet", async () => {
    await putLessonWithAudio(lesson, new Map());
    window.location.hash = "#/lesson/demo";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="设置"]').trigger("click");
    const deleteButton = wrapper
      .findAll("button")
      .find((button) => button.text().includes("删除这门课程"));
    expect(deleteButton).toBeDefined();
    await deleteButton!.trigger("click");

    expect(wrapper.text()).toContain("删除课程？");
    await wrapper.get(".modal-card .danger-button").trigger("click");
    await flushPromises();

    await vi.waitFor(() => expect(wrapper.find(".catalog-view").exists()).toBe(true));
    expect(await getLesson("demo")).toBeUndefined();
  });

  it("keeps the mode and speed controls in settings and applies a mode change live", async () => {
    await putLessonWithAudio(lesson, new Map());
    window.location.hash = "#/lesson/demo";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    expect(wrapper.find(".mode-switch").exists()).toBe(false);
    expect(wrapper.find(".speed-row").exists()).toBe(false);
    expect(wrapper.find(".rate-picker").exists()).toBe(false);

    await wrapper.get('button[aria-label="设置"]').trigger("click");
    expect(wrapper.find(".rate-picker").exists()).toBe(true);

    const allPill = wrapper.findAll("button").find((button) => button.text() === "全部分句");
    expect(allPill).toBeDefined();
    await allPill!.trigger("click");

    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      defaultMode: "all",
    });
    expect(loadLastMode("demo")).toBe("all");

    await wrapper.get('button[aria-label="关闭设置"]').trigger("click");
    await flushPromises();
    expect(wrapper.find(".progress-copy").text()).toContain("全部分句");
  });

  it("jumps to a sentence from the list and saves the position", async () => {
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="句子列表"]').trigger("click");
    expect(wrapper.find(".jump-sheet").exists()).toBe(true);
    expect(wrapper.get("#jump-list-title").text()).toBe("完整句列表");
    expect(wrapper.get(".jump-note").text()).toContain("当前第 1 条");
    expect(wrapper.findAll(".jump-row")).toHaveLength(3);

    await wrapper.findAll(".jump-row")[1].trigger("click");
    await flushPromises();

    await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));
    expect(wrapper.get(".progress-copy").text()).toContain("2 / 3");
    expect(loadProgress("multi", "sentence").index).toBe(1);
  });

  it("closes the list without restarting the current item", async () => {
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="句子列表"]').trigger("click");
    await wrapper.findAll(".jump-row")[0].trigger("click");
    await flushPromises();

    await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));
    expect(wrapper.get(".progress-copy").text()).toContain("1 / 3");
    expect(loadProgress("multi", "sentence").index).toBe(0);
  });

  it("prompts for a round at the last sentence and can cancel or skip", async () => {
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();
    expect(wrapper.find(".modal-card").exists()).toBe(false);
    expect(wrapper.get(".progress-copy").text()).toContain("2 / 3");

    await wrapper.get('button[aria-label="句子列表"]').trigger("click");
    await wrapper.findAll(".jump-row")[2].trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));
    expect(wrapper.get(".progress-copy").text()).toContain("3 / 3");

    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();
    expect(wrapper.find(".modal-card h2").exists()).toBe(false);
    expect(wrapper.get(".modal-card").attributes("aria-label")).toBe("计入轮次");
    expect(wrapper.get(".round-old").text()).toBe("0");
    expect(wrapper.get(".round-new").text()).toBe("1");
    expect(wrapper.get(".progress-copy").text()).toContain("3 / 3");

    const cancel = wrapper
      .findAll(".modal-actions button")
      .find((button) => button.text() === "取消");
    expect(cancel).toBeDefined();
    await cancel!.trigger("click");
    await flushPromises();
    expect(wrapper.find(".modal-card").exists()).toBe(false);
    expect(wrapper.get(".progress-copy").text()).toContain("3 / 3");
    expect(loadRounds("multi")).toBe(0);

    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();
    const skip = wrapper
      .findAll(".modal-actions button")
      .find((button) => button.text() === "不计入");
    expect(skip).toBeDefined();
    await skip!.trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".modal-card").exists()).toBe(false));
    expect(wrapper.get(".progress-copy").text()).toContain("1 / 3");
    expect(loadRounds("multi")).toBe(0);
  });

  it("counts a confirmed round and remembers it per lesson", async () => {
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    for (const round of [1, 2]) {
      await wrapper.get('button[aria-label="句子列表"]').trigger("click");
      await wrapper.findAll(".jump-row")[2].trigger("click");
      await flushPromises();
      await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));

      await wrapper.get('button[aria-label="下一句"]').trigger("click");
      await flushPromises();
      expect(wrapper.get(".round-old").text()).toBe(String(round - 1));
      expect(wrapper.get(".round-new").text()).toBe(String(round));
      const count = wrapper
        .findAll(".modal-actions button")
        .find((button) => button.text() === "计入本轮");
      expect(count).toBeDefined();
      await count!.trigger("click");
      await flushPromises();

      expect(loadRounds("multi")).toBe(round);
      await vi.waitFor(() =>
        expect(wrapper.get(".player-rounds").text().replace(/\s+/g, "")).toBe(`第${round + 1}轮`),
      );
      expect(wrapper.get(".progress-copy").text()).toContain("1 / 3");
    }

    wrapper.unmount();
    const reopened = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(reopened.find(".player-view").exists()).toBe(true));
    expect(reopened.get(".player-rounds").text().replace(/\s+/g, "")).toBe("第3轮");
    expect(loadRounds("multi")).toBe(2);
  });

  it("resets the current lesson's rounds and positions from settings", async () => {
    await putLessonWithAudio(multiLesson, new Map());
    saveProgress("multi", "sentence", { index: 2, updatedAt: 1 });
    saveProgress("multi", "all", { index: 1, updatedAt: 1 });
    saveRounds("multi", 3);
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));
    expect(wrapper.get(".player-rounds").text().replace(/\s+/g, "")).toBe("第4轮");

    await wrapper.get('button[aria-label="设置"]').trigger("click");
    const resetButton = wrapper
      .findAll("button")
      .find((button) => button.text() === "重置轮次和进度");
    expect(resetButton).toBeDefined();
    await resetButton!.trigger("click");
    expect(wrapper.text()).toContain("重置轮次和进度？");

    const confirm = wrapper
      .findAll(".modal-actions button")
      .find((button) => button.text() === "重置");
    expect(confirm).toBeDefined();
    await confirm!.trigger("click");
    await flushPromises();

    expect(loadProgress("multi", "sentence").index).toBe(0);
    expect(loadProgress("multi", "all").index).toBe(0);
    expect(loadRounds("multi")).toBe(0);
    await vi.waitFor(() =>
      expect(wrapper.get(".player-rounds").text().replace(/\s+/g, "")).toBe("第1轮"),
    );
    expect(wrapper.get(".progress-copy").text()).toContain("1 / 3");
    expect(wrapper.find(".sheet-panel").exists()).toBe(false);
  });

  it("counts a round for a single-item lesson", async () => {
    const singleLesson = { ...lesson, id: "single", title: "单句课程" };
    await putLessonWithAudio(singleLesson, new Map());
    window.location.hash = "#/lesson/single";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();
    expect(wrapper.get(".round-old").text()).toBe("0");
    expect(wrapper.get(".round-new").text()).toBe("1");

    const count = wrapper
      .findAll(".modal-actions button")
      .find((button) => button.text() === "计入本轮");
    expect(count).toBeDefined();
    await count!.trigger("click");
    await flushPromises();

    expect(loadRounds("single")).toBe(1);
    expect(wrapper.get(".player-rounds").text().replace(/\s+/g, "")).toBe("第2轮");
    expect(wrapper.get(".progress-copy").text()).toContain("1 / 1");
  });

  it("rolls each two-digit column independently", async () => {
    localStorage.setItem("phraseweave-rounds-v1:multi", "9");
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="句子列表"]').trigger("click");
    await wrapper.findAll(".jump-row")[2].trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));
    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();

    const columns = wrapper.findAll(".round-column");
    expect(columns).toHaveLength(2);
    expect(columns[0].classes()).toContain("is-leading");
    expect(columns[0].find(".round-old").text()).toBe("");
    expect(columns[0].find(".round-new").text()).toBe("1");
    expect(columns[1].classes()).not.toContain("is-leading");
    expect(columns[1].find(".round-old").text()).toBe("9");
    expect(columns[1].find(".round-new").text()).toBe("0");
  });

  it("keeps unchanged digits still", async () => {
    localStorage.setItem("phraseweave-rounds-v1:multi", "10");
    await putLessonWithAudio(multiLesson, new Map());
    window.location.hash = "#/lesson/multi";

    const wrapper = mount(App);
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".player-view").exists()).toBe(true));

    await wrapper.get('button[aria-label="句子列表"]').trigger("click");
    await wrapper.findAll(".jump-row")[2].trigger("click");
    await flushPromises();
    await vi.waitFor(() => expect(wrapper.find(".jump-sheet").exists()).toBe(false));
    await wrapper.get('button[aria-label="下一句"]').trigger("click");
    await flushPromises();

    const columns = wrapper.findAll(".round-column");
    expect(columns).toHaveLength(2);
    expect(columns[0].findAll(".round-track")).toHaveLength(0);
    expect(columns[0].get(".round-new").text()).toBe("1");
    expect(columns[1].findAll(".round-track")).toHaveLength(1);
    expect(columns[1].get(".round-old").text()).toBe("0");
    expect(columns[1].get(".round-new").text()).toBe("1");
  });
});
