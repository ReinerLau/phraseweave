import { describe, expect, it } from "vitest";

import { spokenEnglish } from "./spoken";

describe("spokenEnglish", () => {
  it("rewrites clock times that Kokoro would read as numbers", () => {
    expect(spokenEnglish("and he usually comes home around 6:00 in the evening")).toBe(
      "and he usually comes home around six o'clock in the evening",
    );
    expect(spokenEnglish("at 6:30")).toBe("at six thirty");
    expect(spokenEnglish("at 6:05")).toBe("at six oh five");
    expect(spokenEnglish("at 6:45 p.m.")).toBe("at six forty-five p.m.");
    expect(spokenEnglish("at 12:00")).toBe("at twelve o'clock");
    expect(spokenEnglish("at 18:00")).toBe("at eighteen hundred");
    expect(spokenEnglish("at 23:59")).toBe("at twenty-three fifty-nine");
    expect(spokenEnglish("06:00 start")).toBe("six o'clock start");
  });

  it("separates a time stuck to a following word", () => {
    expect(spokenEnglish("wake up at 6:00am")).toBe("wake up at six o'clock am");
  });

  it("leaves numbers, abbreviations and URLs to Kokoro's own frontend", () => {
    const untouched = [
      "bring 1,000 cards.",
      "It's 3.5 miles.",
      "Mr. Lee said this.",
      "It costs $5.",
      "Visit https://example.com:8080 now.",
      "The score was 2:1.",
      "It took 1:30:00.",
      "Let's meet at 0:30.",
      "Nothing to rewrite here.",
    ];
    for (const text of untouched) expect(spokenEnglish(text)).toBe(text);
  });

  it("is stable when applied twice", () => {
    const once = spokenEnglish("at 6:00 and 6:30");
    expect(spokenEnglish(once)).toBe(once);
  });
});
