import type { ContentMode, LessonProgress, ModeProgress } from "./types";

import { isContentMode } from "./types";

const PROGRESS_PREFIX = "phraseweave-progress-v1";
const LAST_LESSON_KEY = "phraseweave-last-lesson-v1";
const LAST_MODE_PREFIX = "phraseweave-last-mode-v1";
const ROUNDS_PREFIX = "phraseweave-rounds-v1";

const LEGACY_PROGRESS_PREFIX = "phraseweave-listener-progress-v1";
const LEGACY_LAST_LESSON_KEY = "phraseweave-listener-last-lesson-v1";
const LEGACY_LAST_MODE_PREFIX = "phraseweave-listener-last-mode-v1";

function storage() {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/**
 * Read the current key, falling back to the key used before the rename.
 * A hit is copied to the current key and the old key is removed.
 */
function readMigrated(key: string, legacyKey: string): string | undefined {
  const local = storage();
  if (!local) return undefined;
  const current = local.getItem(key);
  if (current !== null) return current;
  const legacy = local.getItem(legacyKey);
  if (legacy === null) return undefined;
  try {
    local.setItem(key, legacy);
    local.removeItem(legacyKey);
  } catch {
    // Keep the legacy value if the copy cannot be persisted.
  }
  return legacy;
}

export function emptyProgress(): ModeProgress {
  return { index: 0, updatedAt: 0 };
}

export function clampProgress(progress: ModeProgress, itemCount: number): ModeProgress {
  if (itemCount <= 0) return emptyProgress();
  const maxIndex = itemCount - 1;
  const index = Math.min(maxIndex, Math.max(0, Math.floor(progress.index)));
  return {
    index,
    updatedAt: progress.updatedAt || 0,
  };
}

export function progressKey(lessonId: string, mode: ContentMode) {
  return `${PROGRESS_PREFIX}:${lessonId}:${mode}`;
}

function roundsKey(lessonId: string) {
  return `${ROUNDS_PREFIX}:${lessonId}`;
}

/** Manual per-lesson round count. A missing or malformed value counts as zero. */
export function loadRounds(lessonId: string): number {
  const raw = storage()?.getItem(roundsKey(lessonId));
  if (raw === null || raw === undefined) return 0;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

export function saveRounds(lessonId: string, rounds: number) {
  try {
    storage()?.setItem(roundsKey(lessonId), String(Math.max(0, Math.floor(rounds))));
  } catch {
    // Ignore storage failures; the count still updates for this session.
  }
}

function legacyProgressKey(lessonId: string, mode: ContentMode) {
  return `${LEGACY_PROGRESS_PREFIX}:${lessonId}:${mode}`;
}

export function loadProgress(lessonId: string, mode: ContentMode): ModeProgress {
  const raw = readMigrated(progressKey(lessonId, mode), legacyProgressKey(lessonId, mode));
  if (!raw) return emptyProgress();
  try {
    const value = JSON.parse(raw) as Partial<ModeProgress>;
    return {
      index: Number.isFinite(Number(value.index)) ? Math.max(0, Number(value.index)) : 0,
      updatedAt: Number.isFinite(Number(value.updatedAt)) ? Number(value.updatedAt) : 0,
    };
  } catch {
    return emptyProgress();
  }
}

export function saveProgress(lessonId: string, mode: ContentMode, progress: ModeProgress) {
  try {
    storage()?.setItem(
      progressKey(lessonId, mode),
      JSON.stringify({ ...progress, updatedAt: Date.now() }),
    );
  } catch {
    // Ignore storage failures; playback can continue for this session.
  }
}

export function loadLessonProgress(
  lessonId: string,
  itemCounts: Record<ContentMode, number>,
): LessonProgress {
  return {
    sentence: clampProgress(loadProgress(lessonId, "sentence"), itemCounts.sentence),
    all: clampProgress(loadProgress(lessonId, "all"), itemCounts.all),
    lastMode: loadLastMode(lessonId) ?? "sentence",
  };
}

export function loadLastMode(lessonId: string): ContentMode | undefined {
  const value = readMigrated(
    `${LAST_MODE_PREFIX}:${lessonId}`,
    `${LEGACY_LAST_MODE_PREFIX}:${lessonId}`,
  );
  return isContentMode(value) ? value : undefined;
}

export function saveLastMode(lessonId: string, mode: ContentMode) {
  try {
    storage()?.setItem(`${LAST_MODE_PREFIX}:${lessonId}`, mode);
  } catch {
    // Ignore storage failures.
  }
}

export function loadLastLesson(): string | undefined {
  return readMigrated(LAST_LESSON_KEY, LEGACY_LAST_LESSON_KEY) || undefined;
}

export function saveLastLesson(lessonId: string) {
  try {
    storage()?.setItem(LAST_LESSON_KEY, lessonId);
  } catch {
    // Ignore storage failures.
  }
}

export function clearProgressForLesson(lessonId: string) {
  const local = storage();
  if (!local) return;
  for (const mode of ["sentence", "all"] as const) {
    local.removeItem(progressKey(lessonId, mode));
    local.removeItem(legacyProgressKey(lessonId, mode));
  }
  local.removeItem(`${LAST_MODE_PREFIX}:${lessonId}`);
  local.removeItem(`${LEGACY_LAST_MODE_PREFIX}:${lessonId}`);
  local.removeItem(roundsKey(lessonId));
}

/** Reset both mode positions and the round count, keeping the last-used mode. */
export function resetLessonPractice(lessonId: string) {
  const local = storage();
  if (!local) return;
  for (const mode of ["sentence", "all"] as const) {
    local.removeItem(progressKey(lessonId, mode));
    local.removeItem(legacyProgressKey(lessonId, mode));
  }
  local.removeItem(roundsKey(lessonId));
}

export function clearAllProgress() {
  const local = storage();
  if (!local) return;
  for (let index = local.length - 1; index >= 0; index -= 1) {
    const key = local.key(index);
    if (
      key?.startsWith(PROGRESS_PREFIX) ||
      key?.startsWith(LAST_MODE_PREFIX) ||
      key?.startsWith(ROUNDS_PREFIX) ||
      key?.startsWith(LEGACY_PROGRESS_PREFIX) ||
      key?.startsWith(LEGACY_LAST_MODE_PREFIX)
    ) {
      local.removeItem(key);
    }
  }
  local.removeItem(LAST_LESSON_KEY);
  local.removeItem(LEGACY_LAST_LESSON_KEY);
}
