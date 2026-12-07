import { beforeEach, describe, expect, it } from "vitest";

import {
  audioDebugEnabled,
  audioDebugEntries,
  clearAudioDebugLog,
  formatAudioDebugLog,
  initAudioDebug,
  logAudioDebug,
  resetAudioDebugForTests,
  setAudioDebugEnabled,
} from "./audioDebug";

describe("audioDebug", () => {
  function setUrl(url: string) {
    (window as unknown as { happyDOM: { setURL: (value: string) => void } }).happyDOM.setURL(url);
  }

  beforeEach(() => {
    resetAudioDebugForTests();
    setUrl("/");
  });

  it("stays off by default", () => {
    initAudioDebug();

    logAudioDebug("cue.play", { kind: "start" });

    expect(audioDebugEnabled.value).toBe(false);
    expect(audioDebugEntries.value).toHaveLength(0);
  });

  it("enables from the audioDebug=1 URL parameter and remembers it", () => {
    setUrl("/?audioDebug=1");

    initAudioDebug();

    expect(audioDebugEnabled.value).toBe(true);
    expect(localStorage.getItem("phraseweave-audio-debug-v1")).toBe("1");
  });

  it("records recent events and caps the buffer", () => {
    setAudioDebugEnabled(true);
    for (let index = 0; index < 410; index += 1) {
      logAudioDebug("tick", { index });
    }

    expect(audioDebugEntries.value).toHaveLength(400);
    expect(audioDebugEntries.value[0]?.details.index).toBe(10);
    expect(audioDebugEntries.value.at(-1)?.details.index).toBe(409);
  });

  it("formats a shareable log with the app version", () => {
    setAudioDebugEnabled(true);
    logAudioDebug("context.state", { state: "interrupted" });

    const text = formatAudioDebugLog();

    expect(text).toContain("Phraseweave v");
    expect(text).toContain("context.state");
    expect(text).toContain("interrupted");
    expect(text).toContain("userAgent");
  });

  it("clears the recorded events", () => {
    setAudioDebugEnabled(true);
    logAudioDebug("cue.play", { kind: "end" });

    clearAudioDebugLog();

    expect(audioDebugEntries.value).toHaveLength(0);
  });
});
