import type { ContentMode, LessonProgress, ModeProgress } from "./types";
import { isContentMode } from "./types";

const PROGRESS_PREFIX = "phraseweave-listener-progress-v1";
const LAST_LESSON_KEY = "phraseweave-listener-last-lesson-v1";
const LAST_MODE_PREFIX = "phraseweave-listener-last-mode-v1";

function storage() {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function emptyProgress(): ModeProgress {
  return { index: 0, completed: false, updatedAt: 0 };
}

export function clampProgress(progress: ModeProgress, itemCount: number): ModeProgress {
  if (itemCount <= 0) return { ...emptyProgress(), completed: progress.completed };
  const maxIndex = itemCount - 1;
  const index = Math.min(maxIndex, Math.max(0, Math.floor(progress.index)));
  return {
    index,
    completed: progress.completed && index >= maxIndex,
    updatedAt: progress.updatedAt || 0,
  };
}

export function progressKey(lessonId: string, mode: ContentMode) {
  return `${PROGRESS_PREFIX}:${lessonId}:${mode}`;
}

export function loadProgress(lessonId: string, mode: ContentMode): ModeProgress {
  const raw = storage()?.getItem(progressKey(lessonId, mode));
  if (!raw) return emptyProgress();
  try {
    const value = JSON.parse(raw) as Partial<ModeProgress>;
    return {
      index: Number.isFinite(Number(value.index)) ? Math.max(0, Number(value.index)) : 0,
      completed: value.completed === true,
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
  const value = storage()?.getItem(`${LAST_MODE_PREFIX}:${lessonId}`);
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
  return storage()?.getItem(LAST_LESSON_KEY) || undefined;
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
  }
  local.removeItem(`${LAST_MODE_PREFIX}:${lessonId}`);
}

export function clearAllProgress() {
  const local = storage();
  if (!local) return;
  for (let index = local.length - 1; index >= 0; index -= 1) {
    const key = local.key(index);
    if (key?.startsWith(PROGRESS_PREFIX) || key?.startsWith(LAST_MODE_PREFIX)) {
      local.removeItem(key);
    }
  }
  local.removeItem(LAST_LESSON_KEY);
}
