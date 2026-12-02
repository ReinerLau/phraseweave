export const PACK_FORMAT = "phraseweave-pack-v1";

/** Pack format written before the app and skill were renamed to Phraseweave. */
export const LEGACY_PACK_FORMAT = "phraseweave-listener-pack-v1";

export type ItemKind = "segment" | "sentence";
export type ContentMode = "sentence" | "all";

export interface LessonItem {
  id: string;
  kind: ItemKind;
  groupId: string;
  segmentIndex?: number;
  segmentCount?: number;
  english: string;
  chinese?: string;
  /** Pack-relative path, for example audio/0123456789abcdef.mp3 */
  audio: string;
}

export interface PackVoice {
  model: string;
  name: string;
  baseRate: number;
}

export interface PackLesson {
  format: typeof PACK_FORMAT;
  id: string;
  title: string;
  createdAt: string;
  voice: PackVoice;
  items: LessonItem[];
}

export interface Lesson extends PackLesson {
  importedAt: number;
  totalBytes: number;
}

export interface ParsedUnit {
  english: string;
  chinese?: string;
}

export interface ParsedGroup {
  id: string;
  segments: ParsedUnit[];
  sentence: ParsedUnit;
}

export interface ParsedItem {
  id: string;
  kind: ItemKind;
  groupId: string;
  segmentIndex?: number;
  segmentCount?: number;
  english: string;
  chinese?: string;
}

export interface ParsedLesson {
  groups: ParsedGroup[];
  items: ParsedItem[];
}

export interface ParsedStats {
  itemCount: number;
  sentenceCount: number;
  segmentCount: number;
}

export interface Settings {
  defaultMode: ContentMode;
  rate: number;
  maxLoops: number | null;
  alwaysShowEnglish: boolean;
  alwaysShowChinese: boolean;
  showProgress: boolean;
  wakeLock: boolean;
  autoPlayNext: boolean;
}

export interface ModeProgress {
  index: number;
  updatedAt: number;
}

export interface LessonProgress {
  sentence: ModeProgress;
  all: ModeProgress;
  lastMode: ContentMode;
}

export const DEFAULT_SETTINGS: Settings = {
  defaultMode: "sentence",
  rate: 1,
  maxLoops: null,
  alwaysShowEnglish: false,
  alwaysShowChinese: false,
  showProgress: true,
  wakeLock: true,
  autoPlayNext: true,
};

export function isContentMode(value: unknown): value is ContentMode {
  return value === "sentence" || value === "all";
}
