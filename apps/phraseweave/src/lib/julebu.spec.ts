import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  buildItems,
  JulebuParseError,
  limitParsedGroups,
  normalizeForMatch,
  parsedStats,
  parseJulebuMarkdown,
} from "./julebu";

const fixture = readFileSync("tests/fixtures/julebu-basic.md", "utf8");
const quotedFixture = readFileSync("tests/fixtures/julebu-quoted.md", "utf8");

describe("julebu parser", () => {
  it("keeps every fragment in julebu order and marks the full sentence", () => {
    const parsed = parseJulebuMarkdown(fixture);
    expect(parsed.groups).toHaveLength(9);
    expect(parsedStats(parsed)).toEqual({ itemCount: 20, sentenceCount: 9, segmentCount: 11 });

    const notebook = parsed.groups[1];
    expect(notebook?.segments.map((segment) => segment.english)).toEqual([
      "She opened her notebook",
      "and wrote down three words.",
    ]);
    expect(notebook?.sentence.english).toBe("She opened her notebook, and wrote down three words.");

    const notebookItems = parsed.items.filter((item) => item.groupId === "g002");
    expect(notebookItems.map((item) => [item.kind, item.segmentIndex])).toEqual([
      ["segment", 1],
      ["segment", 2],
      ["sentence", undefined],
    ]);
  });

  it("handles quotes, clause-level splits and numbers", () => {
    const parsed = parseJulebuMarkdown(fixture);
    const quoted = parsed.groups[2];
    expect(quoted?.segments.map((segment) => segment.english)).toEqual([
      "He asked",
      "Are you ready?",
    ]);
    expect(quoted?.sentence.english).toBe('He asked, "Are you ready?"');

    const clause = parsed.groups[3];
    expect(clause?.segments).toHaveLength(2);
    expect(clause?.sentence.english).toBe("The team kept working because the deadline was close.");

    const number = parsed.groups[8];
    expect(number?.segments.map((segment) => segment.english)).toEqual([
      "It starts at 6:00",
      "Mr. Lee will bring 1,000 cards.",
    ]);
    expect(number?.sentence.english).toBe("It starts at 6:00; Mr. Lee will bring 1,000 cards.");
  });

  it("preserves duplicate complete sentences as separate groups", () => {
    const parsed = parseJulebuMarkdown(fixture);
    const duplicates = parsed.groups.filter(
      (group) => group.sentence.english === "Thank you." && group.segments.length === 0,
    );
    expect(duplicates).toHaveLength(2);
  });

  it("merges the rare one-fragment plus complete-sentence group", () => {
    const parsed = parseJulebuMarkdown(fixture);
    const hello = parsed.groups.find((group) => group.sentence.english === "Hello,");
    expect(hello?.segments.map((segment) => segment.english)).toEqual(["Hello"]);
  });

  it("keeps a pure name as a fragment while allowing a missing translation", () => {
    const parsed = parseJulebuMarkdown(fixture);
    const nameGroup = parsed.groups.find(
      (group) => group.sentence.english === "Emma, how are you?",
    );
    expect(nameGroup?.segments[0]).toEqual({ english: "Emma" });
    expect(nameGroup?.segments[1]?.chinese).toBe("你好吗？");
  });

  it("normalizes punctuation and quote differences for matching", () => {
    expect(normalizeForMatch('She said, "Don’t go."')).toBe(normalizeForMatch("she said don't go"));
    expect(normalizeForMatch("1,000 cards: 6:00")).toBe("1 000 cards 6 00");
  });

  it("limits previews by source group", () => {
    const parsed = parseJulebuMarkdown(fixture);
    const limited = limitParsedGroups(parsed, 2);
    expect(limited.groups).toHaveLength(2);
    expect(limited.items.filter((item) => item.kind === "sentence")).toHaveLength(2);
  });

  it("rejects empty input", () => {
    expect(() => parseJulebuMarkdown(" \n\n ")).toThrow(JulebuParseError);
  });

  it("builds items from pre-parsed groups", () => {
    const parsed = parseJulebuMarkdown(fixture);
    expect(buildItems(parsed.groups)).toHaveLength(parsed.items.length);
  });
});

describe("julebu parser with retained quotes", () => {
  it("keeps quotes on segments and still groups them with the sentence", () => {
    const parsed = parseJulebuMarkdown(quotedFixture);
    expect(parsed.groups.map((group) => group.segments.map((segment) => segment.english))).toEqual([
      ["She said", '"Hello, Daniel."'],
      ["He asked", '"Are you ready?"'],
      ['"Hi," he said', '"how are you?"'],
      ['We use "and"', "for example", "to add more information."],
      [],
    ]);
    expect(parsed.groups[0]?.sentence.english).toBe('She said, "Hello, Daniel."');
    expect(parsed.groups[3]?.sentence.english).toBe(
      'We use "and", for example, to add more information.',
    );
    expect(parsed.items).toHaveLength(14);
  });

  it("keeps a quoted word in the sentence when there is no split boundary", () => {
    const parsed = parseJulebuMarkdown(quotedFixture);
    const last = parsed.groups[parsed.groups.length - 1];
    expect(last?.segments).toHaveLength(0);
    expect(last?.sentence.english).toBe('We use "and" to add more information.');
  });
});
