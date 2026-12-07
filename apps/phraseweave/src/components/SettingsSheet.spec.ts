import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it } from "vitest";

import { audioDebugEnabled, resetAudioDebugForTests } from "../lib/audioDebug";
import { DEFAULT_SETTINGS } from "../lib/types";
import SettingsSheet from "./SettingsSheet.vue";

describe("SettingsSheet audio diagnostics", () => {
  beforeEach(() => {
    resetAudioDebugForTests();
  });

  it("enables audio diagnostics after five taps on the version line", async () => {
    const wrapper = mount(SettingsSheet, {
      props: {
        open: true,
        settings: { ...DEFAULT_SETTINGS },
        contentMode: "sentence",
        wakeLockSupported: true,
      },
    });

    const version = wrapper.find(".sheet-version");
    for (let index = 0; index < 5; index += 1) {
      await version.trigger("click");
    }

    expect(audioDebugEnabled.value).toBe(true);
    expect(wrapper.text()).toContain("已开启音频诊断");
  });
});
