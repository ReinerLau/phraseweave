import type { PackLesson } from "./types";

import { describe, expect, it } from "vitest";

import { itemsForMode, toStoredLesson, validatePackLesson } from "./pack";

function validPack(): PackLesson {
  return {
    format: "phraseweave-pack-v1",
    id: "morning-train",
    title: "Morning train",
    createdAt: "2026-11-27T09:00:00.000Z",
    voice: { model: "hexgrad/Kokoro-82M", name: "af_heart", baseRate: 1 },
    items: [
      {
        id: "g001-s1",
        kind: "segment",
        groupId: "g001",
        segmentIndex: 1,
        segmentCount: 2,
        english: "The morning train was almost empty",
        chinese: "早晨的列车几乎空无一人",
        audio: "audio/0123456789abcdef.mp3",
      },
      {
        id: "g001-full",
        kind: "sentence",
        groupId: "g001",
        english: "The morning train was almost empty.",
        chinese: "早晨的列车几乎空无一人。",
        audio: "audio/fedcba9876543210.mp3",
      },
    ],
  };
}

describe("pack validation", () => {
  it("accepts a valid pack", () => {
    const result = validatePackLesson(validPack());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.lesson.items).toHaveLength(2);
      expect(itemsForMode(result.lesson.items, "sentence")).toHaveLength(1);
      expect(itemsForMode(result.lesson.items, "all")).toHaveLength(2);
    }
  });

  it("requires the supported format and safe ids", () => {
    const wrongFormat = { ...validPack(), format: "v0" };
    expect(validatePackLesson(wrongFormat).ok).toBe(false);
    expect(validatePackLesson({ ...validPack(), id: "Morning Train" }).ok).toBe(false);
  });

  it("accepts and normalizes packs written before the rename", () => {
    const legacy = { ...validPack(), format: "phraseweave-listener-pack-v1" };
    const result = validatePackLesson(legacy);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.lesson.format).toBe("phraseweave-pack-v1");
  });

  it("requires at least one sentence and unique item ids", () => {
    const pack = validPack();
    pack.items = [pack.items[0]!];
    expect(validatePackLesson(pack).ok).toBe(false);

    const duplicate = validPack();
    duplicate.items[1]!.id = duplicate.items[0]!.id;
    expect(validatePackLesson(duplicate).ok).toBe(false);
  });

  it("rejects unsafe audio paths and bad segment metadata", () => {
    const unsafe = validPack();
    unsafe.items[0]!.audio = "../outside.mp3";
    expect(validatePackLesson(unsafe).ok).toBe(false);

    const badIndex = validPack();
    badIndex.items[0]!.segmentIndex = 3;
    expect(validatePackLesson(badIndex).ok).toBe(false);
  });

  it("checks that every referenced audio file exists in the zip", () => {
    const result = validatePackLesson(validPack(), new Set(["audio/0123456789abcdef.mp3"]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain("缺少音频");
  });

  it("stores import metadata outside the pack format", () => {
    const lesson = toStoredLesson(validPack(), 1234, 5678);
    expect(lesson.totalBytes).toBe(1234);
    expect(lesson.importedAt).toBe(5678);
    expect(lesson.format).toBe("phraseweave-pack-v1");
  });
});
