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
    format: "phraseweave-pack-v1",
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

async function seedDatabase(
  name: string,
  lessons: PackLesson[],
  audio: Map<string, Uint8Array> = new Map(),
  format = "phraseweave-pack-v1",
) {
  const database = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      db.createObjectStore("lessons", { keyPath: "id" });
      db.createObjectStore("audio");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const transaction = database.transaction(["lessons", "audio"], "readwrite");
  const lessonStore = transaction.objectStore("lessons");
  for (const lesson of lessons) {
    lessonStore.put({ ...lesson, format });
  }
  const audioStore = transaction.objectStore("audio");
  for (const [key, bytes] of audio) {
    audioStore.put(bytes, key);
  }
  await new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
  database.close();
}

beforeEach(async () => {
  await resetStorageForTests();
});

afterEach(async () => {
  await resetStorageForTests();
});

describe("Phraseweave storage", () => {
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

  it("migrates lessons and audio saved before the rename", async () => {
    await seedDatabase(
      "phraseweave-listener",
      [lessonWithAudio(AUDIO_A, "Legacy")],
      new Map([[`test-lesson:${AUDIO_A}`, new Uint8Array([1, 2, 3])]]),
      "phraseweave-listener-pack-v1",
    );

    const lessons = await getAllLessons();
    expect(lessons).toHaveLength(1);
    expect(lessons[0]?.title).toBe("Legacy");
    expect(lessons[0]?.format).toBe("phraseweave-pack-v1");
    expect(Array.from((await getAudioBytes("test-lesson", AUDIO_A)) ?? [])).toEqual([1, 2, 3]);

    // Running again must not duplicate the lesson.
    expect((await getAllLessons()).map((lesson) => lesson.id)).toEqual(["test-lesson"]);

    const names = (await indexedDB.databases()).map((entry) => entry.name);
    expect(names).not.toContain("phraseweave-listener");
  });

  it("keeps a lesson already stored in the current database", async () => {
    await seedDatabase("phraseweave", [lessonWithAudio(AUDIO_A, "Current")]);
    await seedDatabase(
      "phraseweave-listener",
      [lessonWithAudio(AUDIO_A, "Legacy")],
      new Map([[`test-lesson:${AUDIO_A}`, new Uint8Array([9])]]),
      "phraseweave-listener-pack-v1",
    );

    expect((await getAllLessons())[0]?.title).toBe("Current");
    expect(await getAudioBytes("test-lesson", AUDIO_A)).toBeUndefined();
  });

  it("keeps the previous database when its audio is incomplete", async () => {
    await seedDatabase(
      "phraseweave-listener",
      [lessonWithAudio(AUDIO_A)],
      new Map(),
      "phraseweave-listener-pack-v1",
    );

    expect(await getAllLessons()).toEqual([]);
    const names = (await indexedDB.databases()).map((entry) => entry.name);
    expect(names).toContain("phraseweave-listener");
  });
});
