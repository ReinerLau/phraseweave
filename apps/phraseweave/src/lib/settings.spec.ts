import { beforeEach, describe, expect, it } from "vitest";

import {
  loadSettingsForTests,
  normalizeSettings,
  resetSettingsForTests,
  SETTINGS_KEY,
  useSettings,
} from "./settings";
import { DEFAULT_SETTINGS } from "./types";

beforeEach(() => {
  resetSettingsForTests();
});

describe("settings", () => {
  it("clamps and rounds persisted values", () => {
    const settings = normalizeSettings({
      defaultMode: "all",
      rate: 9,
      maxLoops: 7,
      alwaysShowEnglish: true,
      alwaysShowChinese: false,
      showProgress: false,
      wakeLock: "yes",
      autoPlayNext: false,
    });

    expect(settings.defaultMode).toBe("all");
    expect(settings.rate).toBe(1);
    expect(settings.maxLoops).toBeNull();
    expect(settings.alwaysShowEnglish).toBe(true);
    expect(settings.alwaysShowChinese).toBe(false);
    expect(settings.showProgress).toBe(false);
    expect(settings.wakeLock).toBe(true);
    expect(settings.autoPlayNext).toBe(false);
  });

  it("accepts every finite loop preset", () => {
    for (const maxLoops of [1, 3, 5, 10]) {
      expect(normalizeSettings({ maxLoops }).maxLoops).toBe(maxLoops);
    }
  });

  it("drops the legacy intervalMs preference", () => {
    const settings = normalizeSettings({ intervalMs: 4000, rate: 0.5 });

    expect(settings).not.toHaveProperty("intervalMs");
    expect(settings.rate).toBe(0.5);
  });

  it("keeps subtitles hidden by default and ignores the legacy showChinese preference", () => {
    expect(normalizeSettings({})).toMatchObject({
      alwaysShowEnglish: false,
      alwaysShowChinese: false,
    });
    expect(normalizeSettings({ showChinese: true })).toMatchObject({
      alwaysShowEnglish: false,
      alwaysShowChinese: false,
    });
  });

  it("shows the top progress by default and preserves an opt-out", () => {
    expect(normalizeSettings({}).showProgress).toBe(true);
    expect(normalizeSettings({ showProgress: false }).showProgress).toBe(false);
    expect(normalizeSettings({ showProgress: "no" }).showProgress).toBe(true);
  });

  it("snaps persisted speeds to the nearest preset", () => {
    expect(normalizeSettings({ rate: 0.65 }).rate).toBe(0.75);
    expect(normalizeSettings({ rate: 0.9 }).rate).toBe(1);
    expect(normalizeSettings({ rate: 0.875 }).rate).toBe(0.75);
    expect(normalizeSettings({ rate: 0.51 }).rate).toBe(0.5);
    expect(normalizeSettings({ rate: 0.25 }).rate).toBe(0.25);
    expect(normalizeSettings({ rate: 0.1 }).rate).toBe(0.25);
  });

  it("migrates removed fast presets to the fastest remaining preset", () => {
    expect(normalizeSettings({ rate: 1.25 }).rate).toBe(1);
    expect(normalizeSettings({ rate: 1.5 }).rate).toBe(1);
  });

  it("updates and persists the singleton settings", () => {
    const { settings, update } = useSettings();
    update({
      rate: 0.75,
      alwaysShowEnglish: true,
      alwaysShowChinese: false,
      showProgress: false,
    });

    expect(settings.rate).toBe(0.75);
    expect(settings.alwaysShowEnglish).toBe(true);
    expect(settings.alwaysShowChinese).toBe(false);
    expect(settings.showProgress).toBe(false);
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      rate: 0.75,
      alwaysShowEnglish: true,
      alwaysShowChinese: false,
      showProgress: false,
    });
  });

  it("falls back to defaults for broken storage", () => {
    loadSettingsForTests("{broken");
    const { settings } = useSettings();
    expect(settings).toMatchObject(DEFAULT_SETTINGS);
  });

  it("migrates settings saved before the rename", () => {
    localStorage.setItem(
      "phraseweave-listener-settings-v1",
      JSON.stringify({ rate: 0.5, defaultMode: "all" }),
    );
    loadSettingsForTests(null);

    const { settings } = useSettings();
    expect(settings.rate).toBe(0.5);
    expect(settings.defaultMode).toBe("all");
    expect(localStorage.getItem("phraseweave-listener-settings-v1")).toBeNull();
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}")).toMatchObject({
      rate: 0.5,
      defaultMode: "all",
    });
  });

  it("clears the previous settings key when resetting", () => {
    localStorage.setItem("phraseweave-listener-settings-v1", JSON.stringify({ rate: 0.5 }));
    resetSettingsForTests();
    expect(localStorage.getItem("phraseweave-listener-settings-v1")).toBeNull();
  });

  it("resets to defaults", () => {
    const { settings, update, reset } = useSettings();
    update({ rate: 0.5, defaultMode: "all" });
    reset();
    expect(settings).toMatchObject(DEFAULT_SETTINGS);
  });
});
