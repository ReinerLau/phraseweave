import { reactive } from "vue";

import type { ContentMode, Settings } from "./types";
import { DEFAULT_SETTINGS, isContentMode } from "./types";

export const SETTINGS_KEY = "phraseweave-listener-settings-v1";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function storage() {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function normalizeSettings(value: unknown): Settings {
  const source =
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  const rate = Number(source.rate);
  const intervalMs = Number(source.intervalMs);
  const maxLoopsRaw = source.maxLoops;
  const maxLoops =
    maxLoopsRaw === null || maxLoopsRaw === undefined
      ? null
      : [3, 5, 10].includes(Number(maxLoopsRaw))
        ? Number(maxLoopsRaw)
        : null;

  return {
    defaultMode: isContentMode(source.defaultMode)
      ? source.defaultMode
      : DEFAULT_SETTINGS.defaultMode,
    rate: Number.isFinite(rate)
      ? Math.round(clamp(rate, 0.5, 1.5) * 20) / 20
      : DEFAULT_SETTINGS.rate,
    intervalMs: Number.isFinite(intervalMs)
      ? Math.round(clamp(intervalMs, 0, 10_000) / 500) * 500
      : DEFAULT_SETTINGS.intervalMs,
    maxLoops,
    showChinese:
      typeof source.showChinese === "boolean" ? source.showChinese : DEFAULT_SETTINGS.showChinese,
    wakeLock: typeof source.wakeLock === "boolean" ? source.wakeLock : DEFAULT_SETTINGS.wakeLock,
    autoPlayNext:
      typeof source.autoPlayNext === "boolean"
        ? source.autoPlayNext
        : DEFAULT_SETTINGS.autoPlayNext,
  };
}

function readStored(): Settings {
  const raw = storage()?.getItem(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    return normalizeSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

const settings = reactive<Settings>(readStored());

function persist() {
  try {
    storage()?.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage may be unavailable in private mode; the app still works for this session.
  }
}

export function useSettings() {
  function update(patch: Partial<Settings>) {
    Object.assign(settings, normalizeSettings({ ...settings, ...patch }));
    persist();
  }

  function setDefaultMode(mode: ContentMode) {
    update({ defaultMode: mode });
  }

  function reset() {
    Object.assign(settings, DEFAULT_SETTINGS);
    persist();
  }

  return { settings, update, setDefaultMode, reset };
}

/** Test helper: restore the module singleton to defaults. */
export function resetSettingsForTests() {
  Object.assign(settings, DEFAULT_SETTINGS);
  storage()?.removeItem(SETTINGS_KEY);
}

export function loadSettingsForTests(raw: string | null) {
  const local = storage();
  if (!local) return;
  if (raw === null) local.removeItem(SETTINGS_KEY);
  else local.setItem(SETTINGS_KEY, raw);
  Object.assign(settings, readStored());
}
