import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";

import {
  audioDebugEnabled,
  logAudioDebug,
  resetAudioDebugForTests,
  setAudioDebugEnabled,
} from "../lib/audioDebug";
import AudioDebugPanel from "./AudioDebugPanel.vue";

describe("AudioDebugPanel", () => {
  beforeEach(() => {
    resetAudioDebugForTests();
  });

  it("shows the recorded events and can turn diagnostics off", async () => {
    setAudioDebugEnabled(true);
    logAudioDebug("context.state", { state: "interrupted" });

    const wrapper = mount(AudioDebugPanel);

    expect(wrapper.text()).toContain("音频日志");
    expect(wrapper.text()).toContain("context.state");
    expect(wrapper.text()).toContain("interrupted");

    const disable = wrapper.findAll("button").find((button) => button.text() === "关闭诊断");
    await disable?.trigger("click");
    await wrapper.vm.$nextTick();

    expect(audioDebugEnabled.value).toBe(false);
    expect(wrapper.find(".audio-debug-panel").exists()).toBe(false);
  });
});
