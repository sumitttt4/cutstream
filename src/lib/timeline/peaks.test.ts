import { describe, expect, it } from "vitest";
import { computePeaks } from "@/lib/timeline/peaks";

describe("computePeaks", () => {
  it("keeps the loudest hop in each column, normalised to 0–1", () => {
    // 4 hops of 0.5 s over 2 s, drawn into 2 columns.
    const peaks = computePeaks([-60, -30, -120, 0], 0.5, 2, 2);
    expect(Array.from(peaks)).toEqual([0.5, 1]);
  });

  it("spreads one hop across several columns when there are more columns than hops", () => {
    const peaks = computePeaks([0, -60], 1, 2, 4);
    expect(Array.from(peaks)).toEqual([1, 1, 0, 0]);
  });

  it("is empty-safe and ignores non-finite values", () => {
    expect(computePeaks([], 0.05, 0, 10).length).toBe(10);
    expect(Array.from(computePeaks([Number.NaN, -30], 1, 2, 2))).toEqual([0, 0.5]);
    expect(computePeaks([0], 1, 1, 0).length).toBe(0);
  });
});
