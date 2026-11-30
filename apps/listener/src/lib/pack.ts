import type { ItemKind, Lesson, LessonItem, PackLesson } from "./types";

import { PACK_FORMAT } from "./types";

const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ITEM_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;
const AUDIO_PATTERN = /^audio\/[a-f0-9]{16}\.mp3$/;
const MAX_ITEMS = 2000;
const MAX_ENGLISH_LENGTH = 2000;
const MAX_CHINESE_LENGTH = 4000;
const MAX_SPOKEN_LENGTH = 2000;
const MAX_TITLE_LENGTH = 200;

export interface PackValidationSuccess {
  ok: true;
  lesson: PackLesson;
}

export interface PackValidationFailure {
  ok: false;
  error: string;
}

export type PackValidationResult = PackValidationSuccess | PackValidationFailure;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return undefined;
  return trimmed;
}

export function isSafeAudioPath(value: unknown): value is string {
  return typeof value === "string" && AUDIO_PATTERN.test(value);
}

function validateItem(value: unknown, seenIds: Set<string>): LessonItem | string {
  if (!isRecord(value)) return "条目格式不正确。";
  const id = typeof value.id === "string" ? value.id : "";
  if (!ITEM_ID_PATTERN.test(id)) return `条目 id 不合法：${id || "（空）"}`;
  if (seenIds.has(id)) return `条目 id 重复：${id}`;
  seenIds.add(id);

  const kind = value.kind;
  if (kind !== "segment" && kind !== "sentence") return `条目 ${id} 的 kind 不合法。`;

  const groupId = typeof value.groupId === "string" ? value.groupId : "";
  if (!ID_PATTERN.test(groupId)) return `条目 ${id} 的 groupId 不合法。`;

  const english = text(value.english, MAX_ENGLISH_LENGTH);
  if (!english) return `条目 ${id} 的英文为空或过长。`;
  if (value.chinese !== undefined && value.chinese !== null && typeof value.chinese !== "string") {
    return `条目 ${id} 的中文类型不正确。`;
  }
  const chinese =
    typeof value.chinese === "string" ? text(value.chinese, MAX_CHINESE_LENGTH) : undefined;
  if (typeof value.chinese === "string" && value.chinese.trim() && !chinese) {
    return `条目 ${id} 的中文过长。`;
  }

  if (value.spoken !== undefined && value.spoken !== null && typeof value.spoken !== "string") {
    return `条目 ${id} 的朗读文本类型不正确。`;
  }
  const spoken =
    typeof value.spoken === "string" ? text(value.spoken, MAX_SPOKEN_LENGTH) : undefined;
  if (typeof value.spoken === "string" && value.spoken.trim() && !spoken) {
    return `条目 ${id} 的朗读文本为空或过长。`;
  }

  const audio = value.audio;
  if (!isSafeAudioPath(audio)) return `条目 ${id} 的音频路径不合法。`;

  const segmentIndex = value.segmentIndex === undefined ? undefined : Number(value.segmentIndex);
  const segmentCount = value.segmentCount === undefined ? undefined : Number(value.segmentCount);
  if (kind === "segment") {
    if (!Number.isInteger(segmentIndex) || (segmentIndex as number) < 1) {
      return `条目 ${id} 的 segmentIndex 不合法。`;
    }
    if (!Number.isInteger(segmentCount) || (segmentCount as number) < (segmentIndex as number)) {
      return `条目 ${id} 的 segmentCount 不合法。`;
    }
  }

  return {
    id,
    kind: kind as ItemKind,
    groupId,
    ...(kind === "segment"
      ? { segmentIndex: segmentIndex as number, segmentCount: segmentCount as number }
      : {}),
    english,
    ...(chinese ? { chinese } : {}),
    ...(spoken ? { spoken } : {}),
    audio,
  };
}

export function validatePackLesson(
  value: unknown,
  availableAudio?: ReadonlySet<string>,
): PackValidationResult {
  if (!isRecord(value)) return { ok: false, error: "课程包缺少 lesson.json 对象。" };
  if (value.format !== PACK_FORMAT) {
    return { ok: false, error: "课程包格式版本不受支持。" };
  }

  const id = typeof value.id === "string" ? value.id : "";
  if (!ID_PATTERN.test(id)) return { ok: false, error: "课程 id 不合法。" };

  const title = text(value.title, MAX_TITLE_LENGTH);
  if (!title) return { ok: false, error: "课程标题为空或过长。" };

  const createdAt = typeof value.createdAt === "string" ? value.createdAt : "";
  if (!createdAt || Number.isNaN(Date.parse(createdAt))) {
    return { ok: false, error: "课程创建时间不合法。" };
  }

  if (!isRecord(value.voice)) return { ok: false, error: "课程包缺少语音信息。" };
  const voiceModel = text(value.voice.model, 120);
  const voiceName = text(value.voice.name, 120);
  const baseRate = Number(value.voice.baseRate);
  if (!voiceModel || !voiceName || !Number.isFinite(baseRate) || baseRate <= 0) {
    return { ok: false, error: "课程包语音信息不合法。" };
  }

  if (!Array.isArray(value.items)) return { ok: false, error: "课程包缺少条目列表。" };
  if (value.items.length < 1 || value.items.length > MAX_ITEMS) {
    return { ok: false, error: `条目数量必须在 1 到 ${MAX_ITEMS} 之间。` };
  }

  const seenIds = new Set<string>();
  const items: LessonItem[] = [];
  for (const raw of value.items) {
    const parsed = validateItem(raw, seenIds);
    if (typeof parsed === "string") return { ok: false, error: parsed };
    items.push(parsed);
  }

  if (!items.some((item) => item.kind === "sentence")) {
    return { ok: false, error: "课程包至少需要一个完整句。" };
  }

  if (availableAudio) {
    const missing = items.find((item) => !availableAudio.has(item.audio));
    if (missing) return { ok: false, error: `课程包缺少音频文件：${missing.audio}` };
  }

  return {
    ok: true,
    lesson: {
      format: PACK_FORMAT,
      id,
      title,
      createdAt,
      voice: { model: voiceModel, name: voiceName, baseRate },
      items,
    },
  };
}

export function toStoredLesson(
  pack: PackLesson,
  totalBytes: number,
  importedAt = Date.now(),
): Lesson {
  return { ...pack, totalBytes, importedAt };
}

export function itemsForMode(items: LessonItem[], mode: "sentence" | "all"): LessonItem[] {
  return mode === "sentence" ? items.filter((item) => item.kind === "sentence") : items;
}
