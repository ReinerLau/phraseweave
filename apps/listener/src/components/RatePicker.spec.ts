import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";

import RatePicker from "./RatePicker.vue";

describe("RatePicker", () => {
  it("renders the presets and marks the current one", () => {
    const wrapper = mount(RatePicker, { props: { modelValue: 1 } });
    const buttons = wrapper.findAll("button");
    expect(buttons.map((button) => button.text())).toEqual([
      "0.5x",
      "0.75x",
      "1x",
      "1.25x",
      "1.5x",
    ]);
    expect(buttons[2]?.attributes("aria-pressed")).toBe("true");
    expect(buttons.filter((button) => button.attributes("aria-pressed") === "true")).toHaveLength(
      1,
    );
  });

  it("emits the clicked preset", async () => {
    const wrapper = mount(RatePicker, { props: { modelValue: 1 } });
    await wrapper.findAll("button")[3]?.trigger("click");
    expect(wrapper.emitted("update:modelValue")?.[0]).toEqual([1.25]);
  });

  it("fills the width only when asked", () => {
    const plain = mount(RatePicker, { props: { modelValue: 1 } });
    expect(plain.classes()).not.toContain("is-fill");

    const filled = mount(RatePicker, { props: { modelValue: 1, fill: true } });
    expect(filled.classes()).toContain("is-fill");
  });
});
