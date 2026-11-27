import { beforeEach, describe, expect, it } from "vitest";

import {
  clampProgress,
  clearAllProgress,
  clearProgressForLesson,
  emptyProgress,
  loadLastMode,
  loadProgress,
  saveLastMode,
  saveProgress,
} from "./progress";

beforeEach(() => {
  localStorage.clear();
});

describe("progress", () => {
  it("clamps indexes and completed state", () => {
    expect(clampProgress({ index: 99, completed: true, updatedAt: 0 }, 3)).toEqual({
      index: 2,
      completed: true,
      updatedAt: 0,
    });
    expect(clampProgress({ index: -4, completed: true, updatedAt: 0 }, 3)).toEqual({
      index: 0,
      completed: false,
      updatedAt: 0,
    });
    expect(clampProgress(emptyProgress(), 0).completed).toBe(false);
  });

  it("stores progress separately for each mode", () => {
    saveProgress("lesson", "sentence", { index: 2, completed: false, updatedAt: 0 });
    saveProgress("lesson", "all", { index: 7, completed: true, updatedAt: 0 });

    expect(loadProgress("lesson", "sentence").index).toBe(2);
    expect(loadProgress("lesson", "all").index).toBe(7);
    expect(loadProgress("lesson", "all").completed).toBe(true);
    expect(loadProgress("lesson", "sentence").completed).toBe(false);
  });

  it("stores the last mode and clears one lesson", () => {
    saveLastMode("lesson", "all");
    expect(loadLastMode("lesson")).toBe("all");
    saveProgress("lesson", "all", { index: 1, completed: false, updatedAt: 0 });
    clearProgressForLesson("lesson");
    expect(loadProgress("lesson", "all").index).toBe(0);
    expect(loadLastMode("lesson")).toBeUndefined();
  });

  it("clears all listener progress keys", () => {
    saveProgress("one", "sentence", { index: 1, completed: false, updatedAt: 0 });
    saveProgress("two", "all", { index: 3, completed: true, updatedAt: 0 });
    saveLastMode("one", "sentence");
    clearAllProgress();
    expect(loadProgress("one", "sentence").index).toBe(0);
    expect(loadProgress("two", "all").index).toBe(0);
    expect(loadLastMode("one")).toBeUndefined();
  });

  it("handles broken JSON", () => {
    localStorage.setItem("phraseweave-listener-progress-v1:x:all", "not-json");
    expect(loadProgress("x", "all").index).toBe(0);
  });
});
