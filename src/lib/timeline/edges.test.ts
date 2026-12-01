import { describe, expect, it } from "vitest";
import { applyTrims, mergeCuts, MIN_CUT_SEC } from "@/lib/detectors/cut-merger";
import { NUDGE_FRAME_SEC, edgeTime, nearestEdge, nudgeTrim } from "@/lib/timeline/edges";
import type { CutSpan } from "@/lib/types";

const cut = (id: string, start: number, end: number): CutSpan => ({ id, start, end, reason: "silence", active: true });

describe("nearestEdge", () => {
  const cuts = [cut("a", 2, 4), cut("b", 6, 8)];

  it("picks the closest edge of any cut", () => {
    expect(nearestEdge(cuts, 3.9)).toEqual({ id: "a", side: "end" });
    expect(nearestEdge(cuts, 5.5)).toEqual({ id: "b", side: "start" });
    expect(nearestEdge(cuts, 0)).toEqual({ id: "a", side: "start" });
  });

  it("prefers the earlier edge on a tie and handles no cuts", () => {
    expect(nearestEdge(cuts, 5)).toEqual({ id: "a", side: "end" });
    expect(nearestEdge([], 1)).toBeNull();
  });
});

describe("nudgeTrim", () => {
  it("moves only the chosen edge", () => {
    expect(nudgeTrim({ start: 2, end: 4 }, "start", 0.5)).toEqual({ start: 2.5, end: 4 });
    expect(nudgeTrim({ start: 2, end: 4 }, "end", -NUDGE_FRAME_SEC).end).toBeCloseTo(4 - 1 / 30);
  });

  it("never collapses the cut below the minimum length", () => {
    expect(nudgeTrim({ start: 2, end: 2.1 }, "start", 1)).toEqual({ start: 2.1 - MIN_CUT_SEC, end: 2.1 });
    expect(nudgeTrim({ start: 2, end: 2.1 }, "end", -1)).toEqual({ start: 2, end: 2 + MIN_CUT_SEC });
  });

  it("stops at a touching neighbour once applied", () => {
    const list = mergeCuts(
      [
        { start: 2, end: 4, reason: "silence" },
        { start: 4, end: 6, reason: "idle" },
      ],
      10,
    );
    const first = list.cuts[0]!;
    const applied = applyTrims(list, { [first.id]: nudgeTrim(first, "end", 0.5) });
    expect(edgeTime(applied.cuts[0]!, "end")).toBe(4);
  });
});
