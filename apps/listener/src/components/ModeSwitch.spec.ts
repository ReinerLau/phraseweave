import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import ModeSwitch from "./ModeSwitch.vue";

describe("ModeSwitch", () => {
  it("marks the current mode and emits a change", async () => {
    const wrapper = mount(ModeSwitch, {
      props: { modelValue: "sentence", sentenceCount: 16, allCount: 36 },
    });
    const buttons = wrapper.findAll("button");
    expect(buttons[0]?.attributes("aria-pressed")).toBe("true");
    expect(buttons[0]?.text()).toContain("16");
    expect(buttons[1]?.text()).toContain("36");

    await buttons[1]?.trigger("click");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual(["all"]);
  });

  it("disables a mode with no items", () => {
    const wrapper = mount(ModeSwitch, {
      props: { modelValue: "sentence", sentenceCount: 0, allCount: 0 },
    });
    expect(
      wrapper.findAll("button").every((button) => button.attributes("disabled") !== undefined),
    ).toBe(true);
  });
});
