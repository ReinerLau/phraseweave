import type { Lesson } from "./types";

const DB_NAME = "phraseweave-listener";
const DB_VERSION = 1;
const LESSONS = "lessons";
const AUDIO = "audio";

let databasePromise: Promise<IDBDatabase> | undefined;

function openDatabase(): Promise<IDBDatabase> {
  if (databasePromise) return databasePromise;
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("当前浏览器不支持本地课程存储。"));
  }

  databasePromise = new Promise((resolve, reject) => {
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
}

/** Test helper: close and delete the database. */
export async function resetStorageForTests() {
  if (databasePromise) {
    const database = await databasePromise.catch(() => undefined);
    database?.close();
    databasePromise = undefined;
  }
  if (typeof indexedDB === "undefined") return;
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("无法删除测试数据库。"));
    request.onblocked = () => resolve();
  });
}
