import { describe, expect, it } from "vitest";
import { exposureBoost, filmstripTimes, nearestFrameIndex } from "@/lib/timeline/filmstrip";

describe("exposureBoost", () => {
  it("lifts dark frames, caps the lift, and leaves normal frames alone", () => {
    expect(exposureBoost(0.5)).toBe(1);
    expect(exposureBoost(0.16)).toBeCloseTo(2);
    expect(exposureBoost(0.01)).toBe(2.6);
    expect(exposureBoost(0)).toBe(2.6);
  });
});

describe("filmstrip timing", () => {
  it("samples mid-interval, with a floor of 0.5 s between frames", () => {
    expect(filmstripTimes(2)).toEqual({ interval: 0.5, times: [0.25, 0.75, 1.25, 1.75] });
  });

  it("caps long takes at the frame budget", () => {
    const { interval, times } = filmstripTimes(3600, 180);
    expect(interval).toBe(20);
    expect(times).toHaveLength(180);
    expect(times[times.length - 1]).toBeLessThan(3600);
  });

  it("is empty for an empty take", () => {
    expect(filmstripTimes(0).times).toEqual([]);
  });

  it("finds the nearest loaded frame while thumbnails are still arriving", () => {
    const loaded = [null, null, true, null, true];
    expect(nearestFrameIndex(loaded, 1, 2.4)).toBe(2);
    expect(nearestFrameIndex(loaded, 1, 0.1)).toBe(2);
    expect(nearestFrameIndex(loaded, 1, 3.6)).toBe(2);
    expect(nearestFrameIndex(loaded, 1, 99)).toBe(4);
    expect(nearestFrameIndex([null, null], 1, 1)).toBe(-1);
  });
});
