import { describe, expect, it } from "vitest";
import { cutId, keptSpans, mergeCuts } from "@/lib/detectors/cut-merger";
import type { CutSpan } from "@/lib/types";

describe("mergeCuts", () => {
  it("merges overlapping manual + silence with manual taking priority", () => {
    const list = mergeCuts(
      [
        { start: 5, end: 9, reason: "silence" },
        { start: 2, end: 6, reason: "manual" },
      ],
      20,
    );
    expect(list.cuts).toEqual([
      { id: "manual:20-90", start: 2, end: 9, reason: "manual", active: true },
    ]);
  });

  it("ranks manual > retake > idle > silence", () => {
    const list = mergeCuts(
      [
        { start: 0, end: 2, reason: "silence" },
        { start: 1, end: 3, reason: "idle" },
        { start: 2.5, end: 4, reason: "retake" },
      ],
      10,
    );
    expect(list.cuts).toHaveLength(1);
    expect(list.cuts[0]?.reason).toBe("retake");
  });

  it("keeps touching spans with different reasons separate", () => {
    const list = mergeCuts(
      [
        { start: 1, end: 2, reason: "silence" },
        { start: 2, end: 3, reason: "idle" },
      ],
      10,
    );
    expect(list.cuts.map((c) => c.reason)).toEqual(["silence", "idle"]);
    expect(list.kept).toEqual([
      { start: 0, end: 1 },
      { start: 3, end: 10 },
    ]);
  });

  it("fuses touching same-reason spans but keeps separated ones apart", () => {
    const list = mergeCuts(
      [
        { start: 1, end: 2, reason: "silence" },
        { start: 2, end: 3, reason: "silence" },
        { start: 3.5, end: 4, reason: "idle" },
      ],
      10,
    );
    expect(list.cuts.map((c) => [c.start, c.end])).toEqual([
      [1, 3],
      [3.5, 4],
    ]);
  });

  it("clamps spans to the recording and drops empty ones", () => {
    const list = mergeCuts(
      [
        { start: -2, end: 1, reason: "retake" },
        { start: 9, end: 12, reason: "manual" },
        { start: 4, end: 4, reason: "silence" },
      ],
      10,
    );
    expect(list.cuts.map((c) => [c.start, c.end])).toEqual([
      [0, 1],
      [9, 10],
    ]);
    expect(list.kept).toEqual([{ start: 1, end: 9 }]);
  });

  it("restored cuts stay listed but keep their time", () => {
    const spans = [
      { start: 1, end: 2, reason: "silence" as const },
      { start: 4, end: 6, reason: "idle" as const },
    ];
    const list = mergeCuts(spans, 10, [cutId(spans[1]!)]);
    expect(list.cuts.map((c) => c.active)).toEqual([true, false]);
    expect(list.kept).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 10 },
    ]);
    expect(list.finalSec).toBeCloseTo(9);
    expect(list.savedSec).toBeCloseTo(1);
  });

  it("produces deterministic ids in tenths", () => {
    expect(cutId({ reason: "silence", start: 1.234, end: 5.06 })).toBe("silence:12-51");
  });

  it("handles an empty or zero-length recording", () => {
    expect(mergeCuts([], 0)).toEqual({ cuts: [], kept: [], rawSec: 0, finalSec: 0, savedSec: 0 });
    expect(mergeCuts([], 5).kept).toEqual([{ start: 0, end: 5 }]);
  });
});

describe("keptSpans inversion", () => {
  const cut = (start: number, end: number, active = true): CutSpan => ({
    id: `${start}`,
    start,
    end,
    reason: "silence",
    active,
  });

  it("returns the gaps between active cuts", () => {
    expect(keptSpans([cut(0, 1), cut(3, 4), cut(8, 10)], 10)).toEqual([
      { start: 1, end: 3 },
      { start: 4, end: 8 },
    ]);
  });

  it("cutting everything keeps nothing", () => {
    expect(keptSpans([cut(0, 10)], 10)).toEqual([]);
  });

  it("ignores inactive cuts", () => {
    expect(keptSpans([cut(2, 3, false)], 5)).toEqual([{ start: 0, end: 5 }]);
  });

  it("kept + cut durations sum to the raw duration", () => {
    const cuts = [cut(0.5, 1.25), cut(2, 2.75), cut(6, 7.5)];
    const kept = keptSpans(cuts, 9);
    const keptSec = kept.reduce((t, s) => t + s.end - s.start, 0);
    const cutSec = cuts.reduce((t, s) => t + s.end - s.start, 0);
    expect(keptSec + cutSec).toBeCloseTo(9);
  });
});
