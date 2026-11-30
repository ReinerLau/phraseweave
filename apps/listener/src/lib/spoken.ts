/**
 * Spoken form used only for synthesis; the subtitle keeps the original text.
 *
 * Kokoro's English frontend already speaks plain numbers ("1,000"), decimals
 * ("3.5"), currency ("$5"), abbreviations ("Mr.") and URLs correctly, but it
 * treats the colon in a clock time as punctuation: "6:00" becomes
 * "six ... zero zero" and "6:30" becomes "six ... thirty". Writing clock times
 * out in words is the only case this module rewrites.
 */

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];

const TENS = ["", "", "twenty", "thirty", "forty", "fifty"];

const CLOCK_TIME = /(?<![\d:])(\d{1,2}):([0-5]\d)(?![\d:])/g;

function belowSixty(value: number): string {
  if (value < 20) return ONES[value] ?? "";
  const ones = value % 10;
  const tens = TENS[Math.floor(value / 10)] ?? "";
  return ones ? `${tens}-${ONES[ones]}` : tens;
}

function clockTime(hour: number, minute: number): string | undefined {
  // 0:30 and other zero-hour forms are ambiguous in speech; leave them alone.
  if (hour < 1 || hour > 23) return undefined;
  const hourWord = belowSixty(hour);
  if (minute === 0) return hour > 12 ? `${hourWord} hundred` : `${hourWord} o'clock`;
  const minuteWord = minute < 10 ? `oh ${ONES[minute]}` : belowSixty(minute);
  return `${hourWord} ${minuteWord}`;
}

/** Return the text to synthesize; equal to the input when nothing needs rewriting. */
export function spokenEnglish(text: string): string {
  return text.replace(
    CLOCK_TIME,
    (match, hour: string, minute: string, offset: number, source: string) => {
      const spoken = clockTime(Number(hour), Number(minute));
      if (!spoken) return match;
      // Keep "6:00am" from collapsing into one token.
      const next = source.slice(offset + match.length, offset + match.length + 1);
      return /[A-Za-z]/.test(next) ? `${spoken} ` : spoken;
    },
  );
}
