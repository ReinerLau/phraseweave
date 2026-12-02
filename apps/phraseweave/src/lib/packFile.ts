import type { PackLesson } from "./types";

import { unzip } from "fflate";

import { validatePackLesson } from "./pack";

const MAX_ZIP_BYTES = 150 * 1024 * 1024;
const MAX_UNCOMPRESSED_BYTES = 150 * 1024 * 1024;
const MAX_AUDIO_BYTES = 20 * 1024 * 1024;
const MAX_ENTRIES = 2000;
const AUDIO_PATH = /^audio\/[a-f0-9]{16}\.mp3$/;

export class PackImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PackImportError";
  }
}

export interface PackFileLike {
  name?: string;
  size: number;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface ReadPackResult {
  lesson: PackLesson;
  audio: Map<string, Uint8Array>;
  totalBytes: number;
}

function looksLikeMp3(bytes: Uint8Array) {
  if (bytes.length < 4) return false;
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
  return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

function decodeUtf8(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new PackImportError("课程包中的 lesson.json 不是有效 UTF-8。");
  }
}

export async function readPackFile(file: PackFileLike): Promise<ReadPackResult> {
  if (!file.size) throw new PackImportError("课程包是空文件。");
  if (file.size > MAX_ZIP_BYTES) {
    throw new PackImportError("课程包超过 150MB，无法在手机上导入。");
  }

  let totalUncompressed = 0;
  let entryCount = 0;
  let blocked: string | undefined;
  const zipBytes = new Uint8Array(await file.arrayBuffer());

  const files = await new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    unzip(
      zipBytes,
      {
        filter: (info) => {
          entryCount += 1;
          if (entryCount > MAX_ENTRIES) {
            blocked = `课程包条目超过 ${MAX_ENTRIES} 个。`;
            return false;
          }
          const name = info.name;
          if (name === "lesson.json") {
            totalUncompressed += info.originalSize ?? 0;
            if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
              blocked = "课程包解压后超过 150MB。";
              return false;
            }
            return true;
          }
          if (!AUDIO_PATH.test(name)) {
            blocked = `课程包包含不允许的文件：${name}`;
            return false;
          }
          const size = info.originalSize ?? 0;
          if (size > MAX_AUDIO_BYTES) {
            blocked = `音频文件超过 20MB：${name}`;
            return false;
          }
          totalUncompressed += size;
          if (totalUncompressed > MAX_UNCOMPRESSED_BYTES) {
            blocked = "课程包解压后超过 150MB。";
            return false;
          }
          return true;
        },
      },
      (error, result) => {
        if (error) reject(new PackImportError("无法解压课程包，请重新生成后再试。"));
        else resolve(result);
      },
    );
  }).catch((error: unknown) => {
    throw error instanceof PackImportError ? error : new PackImportError("无法解压课程包。");
  });

  if (blocked) throw new PackImportError(blocked);

  const lessonBytes = files["lesson.json"];
  if (!lessonBytes) throw new PackImportError("课程包缺少 lesson.json。");

  let raw: unknown;
  try {
    raw = JSON.parse(decodeUtf8(lessonBytes));
  } catch (error) {
    if (error instanceof PackImportError) throw error;
    throw new PackImportError("lesson.json 不是有效 JSON。");
  }

  const availableAudio = new Set(Object.keys(files).filter((name) => AUDIO_PATH.test(name)));
  const validation = validatePackLesson(raw, availableAudio);
  if (!validation.ok) throw new PackImportError(validation.error);

  const audio = new Map<string, Uint8Array>();
  let totalBytes = 0;
  for (const path of new Set(validation.lesson.items.map((item) => item.audio))) {
    const bytes = files[path];
    if (!bytes) throw new PackImportError(`课程包缺少音频文件：${path}`);
    if (!looksLikeMp3(bytes)) throw new PackImportError(`音频文件损坏：${path}`);
    audio.set(path, bytes);
    totalBytes += bytes.byteLength;
  }

  return { lesson: validation.lesson, audio, totalBytes };
}
