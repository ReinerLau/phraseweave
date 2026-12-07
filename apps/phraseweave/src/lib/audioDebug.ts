/**
 * Temporary on-device audio diagnostics for the shadowing-cue bug.
 *
 * The panel is hidden unless explicitly enabled with `?audioDebug=1` or by
 * tapping the version line in Settings five times. It records the audio-context
 * lifecycle, cue scheduling and a rendered-signal level so a phone capture can
 * tell "context not running" apart from "context running but silent".
 *
 * Remove this module and its call sites once the bug is closed.
 */

import { readonly, ref } from "vue";

import { APP_VERSION } from "./version";

export interface AudioDebugEntry {
  at: number;
  event: string;
  details: Record<string, unknown>;
}

const MAX_ENTRIES = 400;
const ENABLED_KEY = "phraseweave-audio-debug-v1";
const LOG_KEY = "phraseweave-audio-debug-log-v1";

const enabled = ref(false);
const entries = ref<AudioDebugEntry[]>([]);
let initialized = false;
let visibilityHandler: (() => void) | undefined;

export const audioDebugEnabled = readonly(enabled);
export const audioDebugEntries = readonly(entries);

function storage(kind: "local" | "session"): Storage | undefined {
  try {
    return kind === "local" ? localStorage : sessionStorage;
  } catch {
    return undefined;
  }
}

function readFlag(): boolean {
  try {
    return storage("local")?.getItem(ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeFlag(value: boolean) {
  try {
    const store = storage("local");
    if (!store) return;
    if (value) store.setItem(ENABLED_KEY, "1");
    else store.removeItem(ENABLED_KEY);
  } catch {
    // Diagnostics never block the app.
  }
}

function urlFlag(): "on" | "off" | undefined {
  try {
    const value = new URL(window.location.href).searchParams.get("audioDebug");
    if (value === "1") return "on";
    if (value === "0") return "off";
  } catch {
    // A malformed URL just means no URL flag.
  }
  return undefined;
}

function audioSession() {
  const session = (navigator as unknown as { audioSession?: { type?: string; state?: string } })
    .audioSession;
  if (!session) return "n/a";
  return `${session.state ?? "?"}/${session.type ?? "?"}`;
}

function environment(): Record<string, unknown> {
  const standalone =
    typeof matchMedia === "function" && matchMedia("(display-mode: standalone)").matches;
  return {
    version: APP_VERSION,
    standalone,
    visibility: typeof document === "undefined" ? "n/a" : document.visibilityState,
    audioSession: audioSession(),
    serviceWorker:
      typeof navigator !== "undefined" && navigator.serviceWorker?.controller
        ? "controlled"
        : "none",
    userAgent: typeof navigator === "undefined" ? "n/a" : navigator.userAgent,
  };
}

function persistLog() {
  try {
    storage("session")?.setItem(LOG_KEY, JSON.stringify(entries.value));
  } catch {
    // A full or unavailable sessionStorage only loses the reload survival.
  }
}

function restoreLog() {
  try {
    const raw = storage("session")?.getItem(LOG_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    entries.value = (parsed as AudioDebugEntry[]).filter(
      (entry): entry is AudioDebugEntry =>
        typeof entry === "object" &&
        entry !== null &&
        typeof entry.at === "number" &&
        typeof entry.event === "string",
    );
    if (entries.value.length > MAX_ENTRIES) {
      entries.value = entries.value.slice(entries.value.length - MAX_ENTRIES);
    }
  } catch {
    entries.value = [];
  }
}

function pad(value: number, width = 2): string {
  return String(value).padStart(width, "0");
}

function formatTime(at: number): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
    date.getMilliseconds(),
    3,
  )}`;
}

function safeJson(value: Record<string, unknown>): string {
  try {
    return JSON.stringify(value);
  } catch {
    return "{}";
  }
}

export function initAudioDebug() {
  if (initialized) return;
  initialized = true;
  const flag = urlFlag();
  if (flag === "on") writeFlag(true);
  if (flag === "off") writeFlag(false);
  enabled.value = flag === "on" ? true : flag === "off" ? false : readFlag();
  if (enabled.value) restoreLog();
  visibilityHandler = () => logAudioDebug("visibility", { state: document.visibilityState });
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", visibilityHandler);
  }
  if (enabled.value) logAudioDebug("app.start", environment());
}

export function isAudioDebugEnabled(): boolean {
  return enabled.value;
}

export function logAudioDebug(event: string, details: Record<string, unknown> = {}) {
  if (!enabled.value) return;
  entries.value.push({ at: Date.now(), event, details });
  if (entries.value.length > MAX_ENTRIES) {
    entries.value.splice(0, entries.value.length - MAX_ENTRIES);
  }
  persistLog();
}

export function setAudioDebugEnabled(value: boolean) {
  writeFlag(value);
  enabled.value = value;
  entries.value = [];
  persistLog();
  if (value) logAudioDebug("debug.enabled", environment());
}

export function clearAudioDebugLog() {
  entries.value = [];
  persistLog();
}

export function formatAudioDebugLog(): string {
  const header = [
    `Phraseweave v${APP_VERSION} 音频诊断`,
    `导出时间 ${formatTime(Date.now())}`,
    ...Object.entries(environment()).map(([key, value]) => `${key}: ${String(value)}`),
    `事件数: ${entries.value.length}`,
    "",
  ];
  const lines = entries.value.map(
    (entry) => `${formatTime(entry.at)} ${entry.event} ${safeJson(entry.details)}`,
  );
  return [...header, ...lines].join("\n");
}

export async function copyAudioDebugLog(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(formatAudioDebugLog());
    return true;
  } catch {
    return false;
  }
}

export async function shareAudioDebugLog(): Promise<"shared" | "copied" | "failed"> {
  const text = formatAudioDebugLog();
  const nav = navigator as Navigator & {
    share?: (data: { title?: string; text?: string }) => Promise<void>;
  };
  if (typeof nav.share === "function") {
    try {
      await nav.share({ title: "Phraseweave 音频诊断", text });
      return "shared";
    } catch (cause) {
      if ((cause as Error | undefined)?.name === "AbortError") return "failed";
    }
  }
  return (await copyAudioDebugLog()) ? "copied" : "failed";
}

/** Test helper: forget the module state and the persisted flag/log. */
export function resetAudioDebugForTests() {
  enabled.value = false;
  entries.value = [];
  if (visibilityHandler && typeof document !== "undefined") {
    document.removeEventListener("visibilitychange", visibilityHandler);
  }
  visibilityHandler = undefined;
  initialized = false;
  try {
    storage("local")?.removeItem(ENABLED_KEY);
    storage("session")?.removeItem(LOG_KEY);
  } catch {
    // Nothing to clean up.
  }
}
