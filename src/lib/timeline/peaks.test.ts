import { describe, expect, it } from "vitest";
import { buildPeakPyramid, levelQuantiles, peakRange } from "@/lib/timeline/peaks";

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

describe("levelQuantiles", () => {
  it("places thresholds by the take's own distribution, ignoring silence", () => {
    const env = [...Array(50).fill(-120), ...Array.from({ length: 100 }, (_, i) => -60 + (i + 1) * 0.6)];
    const [q50, q90] = levelQuantiles(buildPeakPyramid(env), [0.5, 0.9]);
    expect(q50).toBeCloseTo(0.51, 1);
    expect(q90).toBeCloseTo(0.91, 1);
  });

  it("returns 1 (everything in the lowest band) for silent or empty takes", () => {
    expect(levelQuantiles(buildPeakPyramid([]), [0.5])).toEqual([1]);
    expect(levelQuantiles(buildPeakPyramid([-120, -120]), [0.5])).toEqual([1]);
  });
});
