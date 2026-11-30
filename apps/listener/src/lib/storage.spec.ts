import "fake-indexeddb/auto";

import type { PackLesson } from "./types";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { toStoredLesson } from "./pack";
import {
  clearStorage,
  deleteLesson,
  getAllLessons,
  getAudioBytes,
  getLesson,
  putLessonWithAudio,
  resetStorageForTests,
} from "./storage";

const AUDIO_A = "audio/aaaaaaaaaaaaaaaa.mp3";
const AUDIO_B = "audio/bbbbbbbbbbbbbbbb.mp3";

function lessonWithAudio(audioPath: string, title = "Test"): PackLesson {
  return {
    format: "phraseweave-listener-pack-v1",
    id: "test-lesson",
    title,
    createdAt: "2026-11-27T09:00:00.000Z",
    voice: { model: "hexgrad/Kokoro-82M", name: "af_heart", baseRate: 1 },
    items: [
      {
        id: "g001-full",
        kind: "sentence",
        groupId: "g001",
        english: "A complete sentence.",
        chinese: "一个完整句。",
        audio: audioPath,
      },
    ],
  };
}

beforeEach(async () => {
  await resetStorageForTests();
});

afterEach(async () => {
  await resetStorageForTests();
});

describe("listener storage", () => {
  it("stores and reads a lesson with audio bytes", async () => {
    const audio = new Map([[AUDIO_A, new Uint8Array([1, 2, 3, 4])]]);
    const stored = toStoredLesson(lessonWithAudio(AUDIO_A), 4, 1000);
    await putLessonWithAudio(stored, audio);

    expect((await getAllLessons()).map((lesson) => lesson.id)).toEqual(["test-lesson"]);
    expect((await getLesson("test-lesson"))?.title).toBe("Test");
    expect(Array.from((await getAudioBytes("test-lesson", AUDIO_A)) ?? [])).toEqual([1, 2, 3, 4]);
  });

  it("replaces a lesson and removes old audio", async () => {
    const first = toStoredLesson(lessonWithAudio(AUDIO_A), 4, 1000);
    await putLessonWithAudio(first, new Map([[AUDIO_A, new Uint8Array([1])]]));

    const second = toStoredLesson(lessonWithAudio(AUDIO_B, "Replaced"), 4, 2000);
    await putLessonWithAudio(second, new Map([[AUDIO_B, new Uint8Array([2])]]), first);

    expect((await getAllLessons())[0]?.title).toBe("Replaced");
    expect(await getAudioBytes("test-lesson", AUDIO_A)).toBeUndefined();
    expect(Array.from((await getAudioBytes("test-lesson", AUDIO_B)) ?? [])).toEqual([2]);
  });

  it("deletes a lesson and its audio", async () => {
    const stored = toStoredLesson(lessonWithAudio(AUDIO_A), 4, 1000);
    await putLessonWithAudio(stored, new Map([[AUDIO_A, new Uint8Array([1])]]));
    await deleteLesson(stored);

    expect(await getAllLessons()).toEqual([]);
    expect(await getAudioBytes("test-lesson", AUDIO_A)).toBeUndefined();
  });

  it("clears all lessons and audio", async () => {
    const stored = toStoredLesson(lessonWithAudio(AUDIO_A), 4, 1000);
    await putLessonWithAudio(stored, new Map([[AUDIO_A, new Uint8Array([1])]]));
    await clearStorage();

    expect(await getAllLessons()).toEqual([]);
    expect(await getAudioBytes("test-lesson", AUDIO_A)).toBeUndefined();
  });
});
