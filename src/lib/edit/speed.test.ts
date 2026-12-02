import { describe, expect, it } from "vitest";
import { applySpeed, normaliseSections, outputLength, speedAt } from "@/lib/edit/speed";
import { finalToRaw, rawToFinal } from "@/lib/timeline/skip";

const section = (start: number, end: number, speed: number, id = `${start}`) => ({ id, start, end, speed });

describe("applySpeed", () => {
  it("leaves spans alone without sections", () => {
    expect(applySpeed([{ start: 0, end: 4 }], [])).toEqual([{ start: 0, end: 4 }]);
  });

  it("splits kept spans at section edges and tags the speed", () => {
    const spans = applySpeed(
      [
        { start: 0, end: 10 },
        { start: 20, end: 30 },
      ],
      [section(5, 25, 4)],
    );
    expect(spans).toEqual([
      { start: 0, end: 5 },
      { start: 5, end: 10, speed: 4 },
      { start: 20, end: 25, speed: 4 },
      { start: 25, end: 30 },
    ]);
    // 5 + 5/4 + 5/4 + 5
    expect(outputLength(spans)).toBeCloseTo(12.5);
  });

  it("maps raw and final time through sped-up spans", () => {
    const spans = applySpeed([{ start: 0, end: 10 }], [section(2, 6, 2)]);
    expect(rawToFinal(spans, 2)).toBeCloseTo(2);
    expect(rawToFinal(spans, 6)).toBeCloseTo(4);
    expect(rawToFinal(spans, 10)).toBeCloseTo(8);
    expect(finalToRaw(spans, 3)).toBeCloseTo(4);
    expect(finalToRaw(spans, 5)).toBeCloseTo(7);
  });
});

describe("normaliseSections", () => {
  it("sorts, clips overlaps and drops slivers", () => {
    expect(normaliseSections([section(4, 8, 2, "b"), section(0, 5, 4, "a"), section(5, 5.05, 2, "c")])).toEqual([
      section(0, 5, 4, "a"),
      { ...section(4, 8, 2, "b"), start: 5 },
    ]);
  });
});

describe("speedAt", () => {
  it("reads the section under t", () => {
    const sections = [section(2, 4, 8)];
    expect(speedAt(sections, 3)).toBe(8);
    expect(speedAt(sections, 4)).toBe(1);
  });
});
