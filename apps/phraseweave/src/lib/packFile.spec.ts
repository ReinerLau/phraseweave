import type { PackLesson } from "./types";

import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { readPackFile } from "./packFile";

const HASH = "0123456789abcdef";
const AUDIO = `audio/${HASH}.mp3`;
const MP3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, 0x00, 0x00]);

function pack(overrides: Partial<PackLesson> = {}): PackLesson {
  return {
    format: "phraseweave-pack-v1",
    id: "test-pack",
    title: "Test pack",
    createdAt: "2026-11-27T09:00:00.000Z",
    voice: { model: "hexgrad/Kokoro-82M", name: "af_heart", baseRate: 1 },
    items: [
      {
        id: "g001-full",
        kind: "sentence",
        groupId: "g001",
        english: "A complete sentence.",
        chinese: "一个完整句。",
        audio: AUDIO,
      },
    ],
    ...overrides,
  };
}

function makeZip(extra: Record<string, Uint8Array> = {}, lesson = pack()) {
  return zipSync({
    "lesson.json": strToU8(JSON.stringify(lesson)),
    [AUDIO]: MP3,
    ...extra,
  });
}

describe("pack file import", () => {
  it("reads lesson.json and audio blobs", async () => {
    const file = new File([makeZip()], "test.phraseweave.zip");
    const result = await readPackFile(file);
    expect(result.lesson.id).toBe("test-pack");
    expect(result.audio.get(AUDIO)?.byteLength).toBe(MP3.byteLength);
    expect(result.totalBytes).toBe(MP3.byteLength);
  });

  it("imports packs written before the rename", async () => {
    const legacy = pack({ format: "phraseweave-listener-pack-v1" as never });
    const result = await readPackFile(new File([makeZip({}, legacy)], "legacy.listener.zip"));
    expect(result.lesson.format).toBe("phraseweave-pack-v1");
  });

  it("rejects a pack without the referenced audio", async () => {
    const zip = zipSync({
      "lesson.json": strToU8(JSON.stringify(pack())),
    });
    await expect(readPackFile(new File([zip], "missing.phraseweave.zip"))).rejects.toThrow(
      "缺少音频",
    );
  });

  it("rejects unexpected files and path traversal", async () => {
    const extra = makeZip({ "notes.txt": strToU8("not allowed") });
    await expect(readPackFile(new File([extra], "extra.phraseweave.zip"))).rejects.toThrow(
      "不允许的文件",
    );

    const traversal = makeZip({ "../evil.mp3": MP3 });
    await expect(readPackFile(new File([traversal], "traversal.phraseweave.zip"))).rejects.toThrow(
      "不允许的文件",
    );
  });

  it("rejects invalid JSON and unsupported formats", async () => {
    const invalidJson = zipSync({ "lesson.json": strToU8("{") });
    await expect(readPackFile(new File([invalidJson], "json.phraseweave.zip"))).rejects.toThrow(
      "lesson.json",
    );

    const unsupported = makeZip({}, pack({ format: "other" as never }));
    await expect(readPackFile(new File([unsupported], "format.phraseweave.zip"))).rejects.toThrow(
      "格式",
    );
  });

  it("rejects a file that is not MP3", async () => {
    const zip = zipSync({
      "lesson.json": strToU8(JSON.stringify(pack())),
      [AUDIO]: strToU8("this is not audio"),
    });
    await expect(readPackFile(new File([zip], "audio.phraseweave.zip"))).rejects.toThrow(
      "音频文件损坏",
    );
  });

  it("rejects oversized zip files before unzipping", async () => {
    const file = { size: 151 * 1024 * 1024, arrayBuffer: async () => new ArrayBuffer(0) };
    await expect(readPackFile(file)).rejects.toThrow("150MB");
  });
});
