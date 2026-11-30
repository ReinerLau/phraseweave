import "fake-indexeddb/auto";

import { flushPromises, mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App.vue";
import { resetSettingsForTests } from "./lib/settings";
import { resetStorageForTests } from "./lib/storage";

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
    expect(wrapper.text()).toContain("朗读速度");
    expect(wrapper.text()).not.toContain("循环间隔");
    expect(wrapper.text()).not.toContain("A-B");
    expect(wrapper.text()).toContain("常驻显示原文");
    expect(wrapper.text()).toContain("常驻显示中文");
  });
});
