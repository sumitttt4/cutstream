import { describe, expect, it } from "vitest";
import { activeCutAt, finalToRaw, nextKeptTime, rawToFinal, skipTarget } from "@/lib/timeline/skip";
import type { CutSpan } from "@/lib/types";

const cut = (start: number, end: number, active = true, reason: CutSpan["reason"] = "silence"): CutSpan => ({
  id: `${reason}:${start}`,
  start,
  end,
  reason,
  active,
});

describe("skip-cut playback", () => {
  const cuts = [cut(1, 2), cut(2, 3, true, "idle"), cut(5, 6, false), cut(8, 9)];

  it("finds the active cut at a time", () => {
    expect(activeCutAt(cuts, 1.5)?.start).toBe(1);
    expect(activeCutAt(cuts, 5.5)).toBeNull();
    expect(activeCutAt(cuts, 4)).toBeNull();
  });

  it("jumps across chains of touching cuts", () => {
    expect(skipTarget(cuts, 1.2)).toEqual({ to: 3, cut: cuts[0] });
  });

  it("never skips restored cuts", () => {
    expect(skipTarget(cuts, 5.5)).toBeNull();
  });

  it("does not skip at the exact end of a cut", () => {
    expect(skipTarget(cuts, 3)).toBeNull();
  });
});

describe("raw <-> final mapping", () => {
  const kept = [
    { start: 0, end: 1 },
    { start: 3, end: 5 },
    { start: 6, end: 8 },
  ];

  it("maps raw time to final time", () => {
    expect(rawToFinal(kept, 0.5)).toBe(0.5);
    expect(rawToFinal(kept, 2)).toBe(1);
    expect(rawToFinal(kept, 4)).toBe(2);
    expect(rawToFinal(kept, 10)).toBe(5);
  });

  it("maps final time back to raw time", () => {
    expect(finalToRaw(kept, 0.5)).toBe(0.5);
    expect(finalToRaw(kept, 2)).toBe(4);
    expect(finalToRaw(kept, 4)).toBe(7);
    expect(finalToRaw(kept, 99)).toBe(8);
  });

  it("finds the next kept time", () => {
    expect(nextKeptTime(kept, 2)).toBe(3);
    expect(nextKeptTime(kept, 4)).toBe(4);
    expect(nextKeptTime(kept, 8)).toBeNull();
  });
});
