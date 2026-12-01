import type { PackFileLike } from "../lib/packFile";
import type { Lesson, PackLesson } from "../lib/types";

import { ref, shallowRef } from "vue";

import { toStoredLesson } from "../lib/pack";
import { readPackFile } from "../lib/packFile";
import { putLessonWithAudio } from "../lib/storage";

export interface PackPreview {
  fileName: string;
  lesson: PackLesson;
  audio: Map<string, Uint8Array>;
  totalBytes: number;
  existing?: Lesson;
}

export function usePackImport() {
  const busy = ref(false);
  const error = ref("");
  const preview = shallowRef<PackPreview | null>(null);

  async function selectFile(
    file: PackFileLike,
    existingFor?: (lessonId: string) => Lesson | undefined,
  ) {
    busy.value = true;
    error.value = "";
    try {
      const read = await readPackFile(file);
      preview.value = {
        fileName: file.name ?? "课程包",
        lesson: read.lesson,
        audio: read.audio,
        totalBytes: read.totalBytes,
        existing: existingFor?.(read.lesson.id),
      };
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : "无法读取课程包。";
      preview.value = null;
    } finally {
      busy.value = false;
    }
  }

  async function commit() {
    const current = preview.value;
    if (!current) return undefined;
    busy.value = true;
    error.value = "";
    try {
      const stored = toStoredLesson(current.lesson, current.totalBytes);
      await putLessonWithAudio(stored, current.audio, current.existing);
      if (typeof navigator !== "undefined" && navigator.storage?.persist) {
        await navigator.storage.persist().catch(() => false);
      }
      preview.value = null;
      return stored;
    } catch (cause) {
      error.value = cause instanceof Error ? cause.message : "无法保存课程包。";
      return undefined;
    } finally {
      busy.value = false;
    }
  }

  function cancel() {
    preview.value = null;
    error.value = "";
  }

  function clearError() {
    error.value = "";
  }

  return { busy, error, preview, selectFile, commit, cancel, clearError };
}
