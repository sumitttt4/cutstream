import { describe, expect, it } from "vitest";
import {
  buildCues,
  cueAt,
  joinWords,
  toSrt,
  toText,
  toVtt,
  wordsFromChunks,
  type CaptionWord,
} from "@/lib/captions/captions";

const w = (start: number, end: number, text: string): CaptionWord => ({ start, end, text });
const words = [
  w(0.2, 0.5, "Hello"),
  w(0.55, 0.9, "and"),
  w(0.95, 1.4, "welcome."),
  w(3.0, 3.3, "This"),
  w(3.35, 3.6, "gets"),
  w(3.65, 4.0, "cut."),
  w(6.0, 6.4, "Back"),
  w(6.45, 6.9, "again!"),
];
const kept = [
  { start: 0, end: 2.5 },
  { start: 5.5, end: 10 },
];

describe("buildCues", () => {
  it("drops words in cuts and never spans a cut", () => {
    const cues = buildCues(words, kept);
    expect(cues.map((c) => c.text)).toEqual(["Hello and welcome.", "Back again!"]);
    expect(cues[0].end).toBeLessThanOrEqual(2.5);
    expect(cues[1].start).toBeGreaterThanOrEqual(5.5);
  });

  it("keeps a word whose timing runs into a cut pause", () => {
    // "Americans" is stamped 2.1-3.7 s but the pause after it (2.6-3.6 s) was cut.
    const cues = buildCues(
      [w(1.5, 2.0, "fellow"), w(2.1, 3.7, "Americans"), w(3.7, 4.0, "ask")],
      [
        { start: 0, end: 2.6 },
        { start: 3.6, end: 10 },
      ],
    );
    expect(cues.map((c) => c.text).join(" ")).toBe("fellow Americans ask");
  });

  it("splits long or slow lines and long pauses", () => {
    const many = Array.from({ length: 20 }, (_, i) => w(i * 0.3, i * 0.3 + 0.25, `word${i}`));
    const cues = buildCues(many, [{ start: 0, end: 100 }]);
    expect(cues.length).toBeGreaterThan(2);
    for (const cue of cues) expect(cue.text.length).toBeLessThanOrEqual(42);
    const paused = buildCues([w(0, 0.3, "one"), w(2, 2.3, "two")], [{ start: 0, end: 10 }]);
    expect(paused).toHaveLength(2);
  });

  it("applies edits by cue id", () => {
    const [first] = buildCues(words, kept);
    const edited = buildCues(words, kept, { [first.id]: "Hi, welcome." });
    expect(edited[0].text).toBe("Hi, welcome.");
  });
});

describe("exports", () => {
  const cues = buildCues(words, kept);

  it("times SRT on the final timeline", () => {
    const srt = toSrt(cues, kept);
    expect(srt).toContain("1\n00:00:00,200 --> 00:00:01,400\nHello and welcome.");
    // 6.0 raw = 2.5 kept before + 0.5 into the second span = 3.0 final.
    expect(srt).toContain("2\n00:00:03,000 --> 00:00:03,900\nBack again!");
  });

  it("writes WebVTT and timestamped text", () => {
    expect(toVtt(cues, kept).startsWith("WEBVTT\n\n00:00:00.200 --> 00:00:01.400")).toBe(true);
    expect(toText(cues, kept)).toBe("[0:00] Hello and welcome.\n[0:03] Back again!");
  });

  it("finds the cue at a raw time", () => {
    expect(cueAt(cues, 1)?.text).toBe("Hello and welcome.");
    expect(cueAt(cues, 2)).toBeNull();
  });
});

describe("words", () => {
  it("joins punctuation to its word", () => {
    expect(joinWords([" Hello", " ,", " world", " ."])).toBe("Hello, world.");
  });

  it("reads Whisper word chunks, clamped to the take", () => {
    expect(
      wordsFromChunks(
        [
          { text: " Hi", timestamp: [0.1, 0.4] },
          { text: " ", timestamp: [0.4, 0.5] },
          { text: " there", timestamp: [9.8, null] },
          { text: " skip", timestamp: [null, null] },
        ],
        10,
      ),
    ).toEqual([
      { start: 0.1, end: 0.4, text: "Hi" },
      { start: 9.8, end: 10, text: "there" },
    ]);
  });
});
