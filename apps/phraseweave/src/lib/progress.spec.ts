import { beforeEach, describe, expect, it } from "vitest";

import {
  clampProgress,
  clearAllProgress,
  clearProgressForLesson,
  emptyProgress,
  loadLastLesson,
  loadLastMode,
  loadProgress,
  loadRounds,
  resetLessonPractice,
  saveLastLesson,
  saveLastMode,
  saveProgress,
  saveRounds,
} from "./progress";

beforeEach(() => {
  localStorage.clear();
});

describe("progress", () => {
  it("clamps indexes to the item range", () => {
    expect(clampProgress({ index: 99, updatedAt: 0 }, 3)).toEqual({ index: 2, updatedAt: 0 });
    expect(clampProgress({ index: -4, updatedAt: 0 }, 3)).toEqual({ index: 0, updatedAt: 0 });
    expect(clampProgress(emptyProgress(), 0)).toEqual(emptyProgress());
  });

  it("stores progress separately for each mode", () => {
    saveProgress("lesson", "sentence", { index: 2, updatedAt: 0 });
    saveProgress("lesson", "all", { index: 7, updatedAt: 0 });

    expect(loadProgress("lesson", "sentence").index).toBe(2);
    expect(loadProgress("lesson", "all").index).toBe(7);
  });

  it("ignores the legacy completed flag", () => {
    localStorage.setItem(
      "phraseweave-progress-v1:lesson:all",
      JSON.stringify({ index: 2, completed: true, updatedAt: 5 }),
    );
    expect(loadProgress("lesson", "all")).toEqual({ index: 2, updatedAt: 5 });
  });

  it("stores the last mode and clears one lesson", () => {
    saveLastMode("lesson", "all");
    expect(loadLastMode("lesson")).toBe("all");
    saveProgress("lesson", "all", { index: 1, updatedAt: 0 });
    clearProgressForLesson("lesson");
    expect(loadProgress("lesson", "all").index).toBe(0);
    expect(loadLastMode("lesson")).toBeUndefined();
  });

  it("clears all Phraseweave progress keys", () => {
    saveProgress("one", "sentence", { index: 1, updatedAt: 0 });
    saveProgress("two", "all", { index: 3, updatedAt: 0 });
    saveLastMode("one", "sentence");
    saveLastLesson("one");
    clearAllProgress();
    expect(loadProgress("one", "sentence").index).toBe(0);
    expect(loadProgress("two", "all").index).toBe(0);
    expect(loadLastMode("one")).toBeUndefined();
    expect(loadLastLesson()).toBeUndefined();
  });

  it("migrates progress saved before the rename", () => {
    localStorage.setItem(
      "phraseweave-listener-progress-v1:lesson:all",
      JSON.stringify({ index: 4, updatedAt: 9 }),
    );
    localStorage.setItem("phraseweave-listener-last-mode-v1:lesson", "all");
    localStorage.setItem("phraseweave-listener-last-lesson-v1", "lesson");

    expect(loadProgress("lesson", "all")).toEqual({ index: 4, updatedAt: 9 });
    expect(loadLastMode("lesson")).toBe("all");
    expect(loadLastLesson()).toBe("lesson");

    expect(localStorage.getItem("phraseweave-listener-progress-v1:lesson:all")).toBeNull();
    expect(localStorage.getItem("phraseweave-listener-last-mode-v1:lesson")).toBeNull();
    expect(localStorage.getItem("phraseweave-listener-last-lesson-v1")).toBeNull();
    expect(localStorage.getItem("phraseweave-progress-v1:lesson:all")).not.toBeNull();
    expect(localStorage.getItem("phraseweave-last-mode-v1:lesson")).toBe("all");
    expect(localStorage.getItem("phraseweave-last-lesson-v1")).toBe("lesson");
  });

  it("prefers the current key over the previous one", () => {
    localStorage.setItem(
      "phraseweave-listener-progress-v1:lesson:all",
      JSON.stringify({ index: 1, updatedAt: 1 }),
    );
    saveProgress("lesson", "all", { index: 5, updatedAt: 0 });

    expect(loadProgress("lesson", "all").index).toBe(5);
    expect(localStorage.getItem("phraseweave-listener-progress-v1:lesson:all")).not.toBeNull();
  });

  it("clears progress keys saved before the rename", () => {
    localStorage.setItem(
      "phraseweave-listener-progress-v1:one:all",
      JSON.stringify({ index: 2, updatedAt: 1 }),
    );
    localStorage.setItem("phraseweave-listener-last-mode-v1:one", "all");
    localStorage.setItem("phraseweave-listener-last-lesson-v1", "one");

    clearAllProgress();

    expect(localStorage.getItem("phraseweave-listener-progress-v1:one:all")).toBeNull();
    expect(localStorage.getItem("phraseweave-listener-last-mode-v1:one")).toBeNull();
    expect(localStorage.getItem("phraseweave-listener-last-lesson-v1")).toBeNull();
  });

  it("clears one lesson across old and new keys", () => {
    localStorage.setItem(
      "phraseweave-listener-progress-v1:one:all",
      JSON.stringify({ index: 2, updatedAt: 1 }),
    );
    localStorage.setItem("phraseweave-listener-last-mode-v1:one", "all");
    localStorage.setItem("phraseweave-progress-v1:one:sentence", "{}");

    clearProgressForLesson("one");

    expect(localStorage.getItem("phraseweave-listener-progress-v1:one:all")).toBeNull();
    expect(localStorage.getItem("phraseweave-listener-last-mode-v1:one")).toBeNull();
    expect(localStorage.getItem("phraseweave-progress-v1:one:sentence")).toBeNull();
  });

  it("stores and clears the per-lesson round count", () => {
    expect(loadRounds("lesson")).toBe(0);
    saveRounds("lesson", 2);
    expect(loadRounds("lesson")).toBe(2);

    clearProgressForLesson("lesson");
    expect(loadRounds("lesson")).toBe(0);
  });

  it("resets positions and rounds but keeps the last mode", () => {
    saveProgress("lesson", "sentence", { index: 2, updatedAt: 1 });
    saveProgress("lesson", "all", { index: 4, updatedAt: 1 });
    saveRounds("lesson", 3);
    saveLastMode("lesson", "all");

    resetLessonPractice("lesson");

    expect(loadProgress("lesson", "sentence").index).toBe(0);
    expect(loadProgress("lesson", "all").index).toBe(0);
    expect(loadRounds("lesson")).toBe(0);
    expect(loadLastMode("lesson")).toBe("all");
  });

  it("clears round counts with all progress", () => {
    saveRounds("one", 3);
    saveRounds("two", 1);

    clearAllProgress();

    expect(loadRounds("one")).toBe(0);
    expect(loadRounds("two")).toBe(0);
  });

  it("treats malformed round values as zero", () => {
    localStorage.setItem("phraseweave-rounds-v1:lesson", "not-a-number");
    expect(loadRounds("lesson")).toBe(0);
  });

  it("handles broken JSON", () => {
    localStorage.setItem("phraseweave-progress-v1:x:all", "not-json");
    expect(loadProgress("x", "all").index).toBe(0);
  });
});
