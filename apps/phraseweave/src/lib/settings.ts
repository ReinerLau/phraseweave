import type { ContentMode, Settings } from "./types";

import { reactive } from "vue";

import { DEFAULT_SETTINGS, isContentMode } from "./types";

export const SETTINGS_KEY = "phraseweave-settings-v1";
const LEGACY_SETTINGS_KEY = "phraseweave-listener-settings-v1";

/** Clickable reading-speed presets; also the persisted values. */
export const RATE_OPTIONS = [0.25, 0.5, 0.75, 1] as const;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/** Snap to the nearest preset, preferring the slower one on a tie. */
export function snapRate(value: number): number {
  let best: number = RATE_OPTIONS[0];
  for (const option of RATE_OPTIONS) {
    if (Math.abs(option - value) < Math.abs(best - value)) best = option;
  }
  return best;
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
  const maxLoopsRaw = source.maxLoops;
  const maxLoops =
    maxLoopsRaw === null || maxLoopsRaw === undefined
      ? null
      : [1, 3, 5, 10].includes(Number(maxLoopsRaw))
        ? Number(maxLoopsRaw)
        : null;

  return {
    defaultMode: isContentMode(source.defaultMode)
      ? source.defaultMode
      : DEFAULT_SETTINGS.defaultMode,
    rate: Number.isFinite(rate)
      ? snapRate(clamp(rate, RATE_OPTIONS[0], RATE_OPTIONS[RATE_OPTIONS.length - 1]))
      : DEFAULT_SETTINGS.rate,
    // The old `intervalMs` preference is intentionally dropped: the pause now
    // follows the sentence length and has no user setting. Other preferences
    // keep the same storage key.
    maxLoops,
    // The old `showChinese` preference is intentionally not migrated: subtitles
    // now default to hidden for blind listening, and the two persistent switches
    // are separate. Other preferences keep the same storage key.
    alwaysShowEnglish:
      typeof source.alwaysShowEnglish === "boolean"
        ? source.alwaysShowEnglish
        : DEFAULT_SETTINGS.alwaysShowEnglish,
    alwaysShowChinese:
      typeof source.alwaysShowChinese === "boolean"
        ? source.alwaysShowChinese
        : DEFAULT_SETTINGS.alwaysShowChinese,
    showProgress:
      typeof source.showProgress === "boolean"
        ? source.showProgress
        : DEFAULT_SETTINGS.showProgress,
    wakeLock: typeof source.wakeLock === "boolean" ? source.wakeLock : DEFAULT_SETTINGS.wakeLock,
    autoPlayNext:
      typeof source.autoPlayNext === "boolean"
        ? source.autoPlayNext
        : DEFAULT_SETTINGS.autoPlayNext,
  };
}

function readStored(): Settings {
  const local = storage();
  let raw = local?.getItem(SETTINGS_KEY) ?? null;
  if (raw === null && local) {
    const legacy = local.getItem(LEGACY_SETTINGS_KEY);
    if (legacy !== null) {
      try {
        local.setItem(SETTINGS_KEY, legacy);
        local.removeItem(LEGACY_SETTINGS_KEY);
      } catch {
        // Keep the legacy value if the copy cannot be persisted.
      }
      raw = legacy;
    }
  }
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
  const local = storage();
  local?.removeItem(SETTINGS_KEY);
  local?.removeItem(LEGACY_SETTINGS_KEY);
}

export function loadSettingsForTests(raw: string | null) {
  const local = storage();
  if (!local) return;
  if (raw === null) {
    local.removeItem(SETTINGS_KEY);
  } else {
    local.setItem(SETTINGS_KEY, raw);
    local.removeItem(LEGACY_SETTINGS_KEY);
  }
  Object.assign(settings, readStored());
}
