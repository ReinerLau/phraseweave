import type { ParsedGroup, ParsedItem, ParsedLesson, ParsedStats, ParsedUnit } from "./types";

interface GroupSpan {
  start: number;
  end: number;
}

interface Candidate {
  cost: number;
  multiUnits: number;
  groups: GroupSpan[];
}

export class JulebuParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JulebuParseError";
  }
}

const TERMINAL_PUNCTUATION = /[.!?…。！？]$/;
const ANY_TRAILING_PUNCTUATION = /[.,;:!?…。！？]$/;
const TRAILING_QUOTES = /["'”’）)\]]+$/;

function stripTrailingQuotes(text: string) {
  return text.trim().replace(TRAILING_QUOTES, "").trim();
}

function hasTerminalPunctuation(text: string) {
  return TERMINAL_PUNCTUATION.test(stripTrailingQuotes(text));
}

function hasTrailingPunctuation(text: string) {
  return ANY_TRAILING_PUNCTUATION.test(stripTrailingQuotes(text));
}

/** Punctuation-insensitive token form used to rebuild julebu's complete sentences. */
export function normalizeForMatch(text: string) {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”"]/g, " ")
    .replace(/[^a-z0-9']+/g, " ")
    .replace(/'/g, "")
    .trim()
    .replace(/\s+/g, " ");
}

function splitUnits(markdown: string): ParsedUnit[] {
  const source = markdown.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const blocks = source
    .split(/\n[ \t]*\n+/)
    .map((block) => block.trim())
    .filter(Boolean);

  const units: ParsedUnit[] = [];
  for (const block of blocks) {
    const lines = block
      .split("\n")
      .map((line) => line.replace(/\s+$/, "").trim())
      .filter(Boolean);
    if (!lines.length) continue;

    const english = lines[0];
    if (!english) continue;
    if (!/[A-Za-z]/.test(english)) {
      throw new JulebuParseError(`无法识别的英文单元：${english.slice(0, 40)}`);
    }

    const rest = lines.slice(1);
    const chinese = rest.length ? rest.join(" ").trim() : undefined;
    units.push({ english, chinese: chinese || undefined });
  }

  if (!units.length) {
    throw new JulebuParseError("没有可解析的英文内容。");
  }
  return units;
}

function better(candidate: Candidate, current: Candidate | undefined) {
  if (!current) return true;
  if (candidate.cost !== current.cost) return candidate.cost < current.cost;
  return candidate.multiUnits > current.multiUnits;
}

function canFormTwoUnitGroup(first: ParsedUnit, second: ParsedUnit) {
  if (hasTerminalPunctuation(first.english)) return false;
  if (!hasTrailingPunctuation(second.english)) return false;
  const firstNormalized = normalizeForMatch(first.english);
  const secondNormalized = normalizeForMatch(second.english);
  return (
    firstNormalized.length > 0 &&
    (secondNormalized === firstNormalized || secondNormalized.startsWith(`${firstNormalized} `))
  );
}

function partition(units: ParsedUnit[]): GroupSpan[] {
  const count = units.length;
  const normalized = units.map((unit) => normalizeForMatch(unit.english));
  const dp = new Array<Candidate | undefined>(count + 1);
  dp[0] = { cost: 0, multiUnits: 0, groups: [] };

  for (let end = 1; end <= count; end += 1) {
    const singlePrevious = dp[end - 1];
    if (singlePrevious) {
      dp[end] = {
        cost: singlePrevious.cost + 1,
        multiUnits: singlePrevious.multiUnits,
        groups: [...singlePrevious.groups, { start: end - 1, end }],
      };
    }

    for (let start = 0; start <= end - 3; start += 1) {
      const previous = dp[start];
      if (!previous) continue;
      const rebuilt = normalized
        .slice(start, end - 1)
        .filter(Boolean)
        .join(" ");
      if (!rebuilt || rebuilt !== normalized[end - 1]) continue;
      const candidate: Candidate = {
        cost: previous.cost + 1,
        multiUnits: previous.multiUnits + (end - start),
        groups: [...previous.groups, { start, end }],
      };
      if (better(candidate, dp[end])) dp[end] = candidate;
    }

    // julebu can emit one fragment plus its complete sentence when the
    // separator sits at an edge. Only accept this when the first line does
    // not already look like a complete sentence, so duplicate sentences are
    // never merged into one practice item.
    for (let start = 0; start <= end - 2; start += 1) {
      if (end - start !== 2) continue;
      const previous = dp[start];
      if (!previous) continue;
      if (!canFormTwoUnitGroup(units[start], units[end - 1])) continue;
      const candidate: Candidate = {
        cost: previous.cost + 1,
        multiUnits: previous.multiUnits + 2,
        groups: [...previous.groups, { start, end }],
      };
      if (better(candidate, dp[end])) dp[end] = candidate;
    }
  }

  const result = dp[count];
  if (!result) throw new JulebuParseError("无法把 julebu 输出切分为完整句。");
  return result.groups;
}

function groupId(index: number) {
  return `g${String(index + 1).padStart(3, "0")}`;
}

export function buildGroups(units: ParsedUnit[]): ParsedGroup[] {
  return partition(units).map((span, index) => {
    const id = groupId(index);
    const sentence = units[span.end - 1];
    if (!sentence) throw new JulebuParseError("完整句缺失。");
    return {
      id,
      segments: units.slice(span.start, span.end - 1),
      sentence,
    };
  });
}

export function buildItems(groups: ParsedGroup[]): ParsedItem[] {
  const items: ParsedItem[] = [];
  for (const group of groups) {
    group.segments.forEach((segment, index) => {
      items.push({
        id: `${group.id}-s${index + 1}`,
        kind: "segment",
        groupId: group.id,
        segmentIndex: index + 1,
        segmentCount: group.segments.length,
        english: segment.english,
        ...(segment.chinese ? { chinese: segment.chinese } : {}),
      });
    });
    items.push({
      id: `${group.id}-full`,
      kind: "sentence",
      groupId: group.id,
      english: group.sentence.english,
      ...(group.sentence.chinese ? { chinese: group.sentence.chinese } : {}),
    });
  }
  return items;
}

export function parseJulebuMarkdown(markdown: string): ParsedLesson {
  const units = splitUnits(markdown);
  const groups = buildGroups(units);
  return { groups, items: buildItems(groups) };
}

export function parsedStats(parsed: ParsedLesson): ParsedStats {
  const sentenceCount = parsed.items.filter((item) => item.kind === "sentence").length;
  const segmentCount = parsed.items.filter((item) => item.kind === "segment").length;
  return {
    itemCount: parsed.items.length,
    sentenceCount,
    segmentCount,
  };
}

/** Keep the first N source groups; used by --limit for quick local checks. */
export function limitParsedGroups(parsed: ParsedLesson, limit: number): ParsedLesson {
  if (!Number.isFinite(limit) || limit >= parsed.groups.length) return parsed;
  const groups = parsed.groups.slice(0, Math.max(0, Math.floor(limit)));
  return { groups, items: buildItems(groups) };
}
