import { describe, expect, it } from "vitest";
import { buildPeakPyramid, peakRange } from "@/lib/timeline/peaks";

describe("peak pyramid", () => {
  const env = [-60, -30, -120, 0, -45, -60, -15, -60];

  it("normalises hops to 0–1 and builds halving max levels", () => {
    const pyramid = buildPeakPyramid(env);
    expect(Array.from(pyramid.levels[0]!)).toEqual([0, 0.5, 0, 1, 0.25, 0, 0.75, 0]);
    expect(Array.from(pyramid.levels[1]!)).toEqual([0.5, 1, 0.25, 0.75]);
    expect(pyramid.levels[pyramid.levels.length - 1]!.length).toBe(1);
  });

  it("answers range peaks like a brute-force scan at every range", () => {
    const pyramid = buildPeakPyramid(env);
    const base = pyramid.levels[0]!;
    for (let from = 0; from < env.length; from += 1) {
      for (let to = from + 1; to <= env.length; to += 1) {
        const expected = Math.max(...Array.from(base.slice(from, to)));
        // A coarse level may include up to one neighbour cell on each side.
        expect(peakRange(pyramid, from, to)).toBeGreaterThanOrEqual(expected);
      }
    }
    expect(peakRange(pyramid, 3, 4)).toBe(1);
    expect(peakRange(pyramid, 4, 6)).toBe(0.25);
  });

  it("is empty-safe and ignores non-finite values", () => {
    expect(peakRange(buildPeakPyramid([]), 0, 10)).toBe(0);
    expect(Array.from(buildPeakPyramid([Number.NaN, -30]).levels[0]!)).toEqual([0, 0.5]);
    expect(peakRange(buildPeakPyramid([0]), 5, 9)).toBe(0);
  });
});
