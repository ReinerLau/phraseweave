import type { Lesson } from "./types";

import { PACK_FORMAT } from "./types";

const DB_NAME = "phraseweave";
const LEGACY_DB_NAME = "phraseweave-listener";
const DB_VERSION = 1;
const LESSONS = "lessons";
const AUDIO = "audio";

let databasePromise: Promise<IDBDatabase> | undefined;

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("课程数据库操作失败。"));
  });
}

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error(`无法删除数据库：${name}`));
    request.onblocked = () => resolve();
  });
}

/** Best-effort removal of the previous database name; a blocked delete is retried next launch. */
async function deleteLegacyDatabase() {
  try {
    await deleteDatabase(LEGACY_DB_NAME);
  } catch {
    // Keep the legacy data when the browser refuses to delete it.
  }
}

function openNewDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(LESSONS)) {
        database.createObjectStore(LESSONS, { keyPath: "id" });
      }
      if (!database.objectStoreNames.contains(AUDIO)) {
        database.createObjectStore(AUDIO);
      }
    };
    request.onerror = () => reject(request.error ?? new Error("无法打开课程数据库。"));
    request.onblocked = () =>
      reject(new Error("课程数据库被其他页面占用，请关闭其他标签页后重试。"));
    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        databasePromise = undefined;
      };
      resolve(database);
    };
  });
}

async function legacyDatabaseExists() {
  if (typeof indexedDB.databases !== "function") return true;
  try {
    const databases = await indexedDB.databases();
    return databases.some((entry) => entry.name === LEGACY_DB_NAME);
  } catch {
    return true;
  }
}

/**
 * Open the previous database name. Opening a missing database creates an empty
 * one, so an upgrade with no stores is treated as "absent" and removed again.
 */
function openLegacyDatabase(): Promise<IDBDatabase | undefined> {
  return new Promise((resolve) => {
    let creating = false;
    const request = indexedDB.open(LEGACY_DB_NAME);
    request.onupgradeneeded = () => {
      creating = true;
    };
    request.onerror = () => resolve(undefined);
    request.onblocked = () => resolve(undefined);
    request.onsuccess = () => {
      const database = request.result;
      if (creating || database.objectStoreNames.length === 0) {
        database.close();
        void deleteLegacyDatabase();
        resolve(undefined);
        return;
      }
      resolve(database);
    };
  });
}

async function readLegacyAudio(
  database: IDBDatabase,
  key: string,
): Promise<Uint8Array | undefined> {
  if (!database.objectStoreNames.contains(AUDIO)) return undefined;
  const value = (await requestResult(
    database.transaction(AUDIO, "readonly").objectStore(AUDIO).get(key),
  )) as unknown;
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  return undefined;
}

/**
 * Copy lessons missing from the current database. Missing items are copied one
 * at a time in their own transaction so a large pack is never held in memory
 * all at once, and so an interrupted run can resume on the next launch.
 */
async function migrateLegacyDatabase(database: IDBDatabase): Promise<void> {
  if (!(await legacyDatabaseExists())) return;
  let legacy: IDBDatabase | undefined;
  let complete = true;
  try {
    legacy = await openLegacyDatabase();
    if (!legacy) return;

    const legacyLessons = legacy.objectStoreNames.contains(LESSONS)
      ? ((await requestResult(
          legacy.transaction(LESSONS, "readonly").objectStore(LESSONS).getAll(),
        )) as Lesson[])
      : [];
    const existing = new Set(
      await requestResult(
        database.transaction(LESSONS, "readonly").objectStore(LESSONS).getAllKeys(),
      ),
    );

    for (const lesson of legacyLessons) {
      if (existing.has(lesson.id)) continue;

      const audio = new Map<string, Uint8Array>();
      let lessonComplete = true;
      for (const audioPath of new Set(lesson.items.map((item) => item.audio))) {
        const bytes = await readLegacyAudio(legacy, audioKey(lesson.id, audioPath));
        if (!bytes) {
          lessonComplete = false;
          break;
        }
        audio.set(audioPath, bytes);
      }
      if (!lessonComplete) {
        complete = false;
        continue;
      }

      const transaction = database.transaction([LESSONS, AUDIO], "readwrite");
      const done = transactionDone(transaction);
      transaction.objectStore(LESSONS).put({ ...lesson, format: PACK_FORMAT });
      for (const [audioPath, bytes] of audio) {
        transaction.objectStore(AUDIO).put(bytes, audioKey(lesson.id, audioPath));
      }
      await done;
    }
  } catch {
    // Best effort: keep the legacy database for the next launch.
    complete = false;
  } finally {
    legacy?.close();
  }
  if (complete) await deleteLegacyDatabase();
}

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("当前浏览器不支持本地课程存储。"));
  }

  databasePromise = openNewDatabase().then(async (database) => {
    await migrateLegacyDatabase(database);
    return database;
  });
  return databasePromise;
}

export function audioKey(lessonId: string, audioPath: string) {
  return `${lessonId}:${audioPath}`;
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error("课程数据库写入失败。"));
    transaction.onabort = () => reject(transaction.error ?? new Error("课程数据库写入已取消。"));
  });
}

export async function getAllLessons(): Promise<Lesson[]> {
  const database = await openDatabase();
  const transaction = database.transaction(LESSONS, "readonly");
  const request = transaction.objectStore(LESSONS).getAll();
  const lessons = await new Promise<Lesson[]>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as Lesson[]);
    request.onerror = () => reject(request.error ?? new Error("无法读取课程列表。"));
  });
  return lessons.sort((left, right) => right.importedAt - left.importedAt);
}

export async function getLesson(lessonId: string): Promise<Lesson | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(LESSONS, "readonly");
  const request = transaction.objectStore(LESSONS).get(lessonId);
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result as Lesson | undefined);
    request.onerror = () => reject(request.error ?? new Error("无法读取课程。"));
  });
}

export async function putLessonWithAudio(
  lesson: Lesson,
  audio: Map<string, Uint8Array>,
  previous?: Lesson,
) {
  const database = await openDatabase();
  const transaction = database.transaction([LESSONS, AUDIO], "readwrite");
  const done = transactionDone(transaction);

  const lessonStore = transaction.objectStore(LESSONS);
  const audioStore = transaction.objectStore(AUDIO);

  if (previous) {
    const previousAudio = new Set(previous.items.map((item) => item.audio));
    for (const audioPath of previousAudio) {
      audioStore.delete(audioKey(previous.id, audioPath));
    }
  }
  lessonStore.put(lesson);
  for (const [audioPath, bytes] of audio) {
    audioStore.put(bytes, audioKey(lesson.id, audioPath));
  }

  await done;
}

export async function deleteLesson(lesson: Lesson) {
  const database = await openDatabase();
  const transaction = database.transaction([LESSONS, AUDIO], "readwrite");
  const done = transactionDone(transaction);
  const lessonStore = transaction.objectStore(LESSONS);
  const audioStore = transaction.objectStore(AUDIO);

  for (const audioPath of new Set(lesson.items.map((item) => item.audio))) {
    audioStore.delete(audioKey(lesson.id, audioPath));
  }
  lessonStore.delete(lesson.id);
  await done;
}

export async function getAudioBytes(
  lessonId: string,
  audioPath: string,
): Promise<Uint8Array | undefined> {
  const database = await openDatabase();
  const transaction = database.transaction(AUDIO, "readonly");
  const request = transaction.objectStore(AUDIO).get(audioKey(lessonId, audioPath));
  return new Promise((resolve, reject) => {
    request.onsuccess = () => {
      const value = request.result as unknown;
      if (value instanceof Uint8Array) resolve(value);
      else if (value instanceof ArrayBuffer) resolve(new Uint8Array(value));
      else resolve(undefined);
    };
    request.onerror = () => reject(request.error ?? new Error("无法读取音频。"));
  });
}

export async function clearStorage() {
  const database = await openDatabase();
  const transaction = database.transaction([LESSONS, AUDIO], "readwrite");
  const done = transactionDone(transaction);
  transaction.objectStore(LESSONS).clear();
  transaction.objectStore(AUDIO).clear();
  await done;
  // "Clear everything" must not leave data behind that a later migration would restore.
  await deleteLegacyDatabase();
}

/** Test helper: close and delete the database. */
export async function resetStorageForTests() {
  if (databasePromise) {
    const database = await databasePromise.catch(() => undefined);
    database?.close();
    databasePromise = undefined;
  }
  if (typeof indexedDB === "undefined") return;
  await deleteDatabase(DB_NAME);
  await deleteDatabase(LEGACY_DB_NAME);
}
