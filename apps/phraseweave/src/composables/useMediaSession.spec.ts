import type { LessonItem } from "../lib/types";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMediaSession } from "./useMediaSession";

const item: LessonItem = {
  id: "g001-1",
  kind: "sentence",
  groupId: "g001",
  english: "The morning train was almost empty",
  chinese: "早晨的列车几乎空无一人",
  audio: "audio/0123456789abcdef.mp3",
};

const session = {
  metadata: null as { title?: string; artist?: string } | null,
  setActionHandler: vi.fn(),
};

beforeEach(() => {
  vi.stubGlobal(
    "MediaMetadata",
    class {
      constructor(init: { title?: string; artist?: string }) {
        Object.assign(this, init);
      }
    },
  );
  Object.defineProperty(navigator, "mediaSession", {
    configurable: true,
    value: session,
  });
});

afterEach(() => {
  delete (navigator as unknown as { mediaSession?: unknown }).mediaSession;
  session.metadata = null;
  vi.unstubAllGlobals();
});

describe("useMediaSession", () => {
  it("masks the sentence title while English is hidden", () => {
    useMediaSession().update("课程标题", item, 0, 3, { exposeEnglish: false });

    expect(session.metadata?.title).toBe("Phraseweave");
    expect(session.metadata?.artist).toBe("课程标题 · 1/3");
  });

  it("shows the sentence title when English is persistently shown", () => {
    useMediaSession().update("课程标题", item, 1, 3, { exposeEnglish: true });

    expect(session.metadata?.title).toBe(item.english);
    expect(session.metadata?.artist).toBe("课程标题 · 2/3");
  });
});
