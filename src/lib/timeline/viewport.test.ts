import { describe, expect, it } from "vitest";
import {
  MAX_PX_PER_SEC,
  centerOn,
  clampView,
  fitView,
  followTarget,
  formatRulerTime,
  frameRange,
  panBy,
  pxPerSec,
  rulerStep,
  spanForFraction,
  stepView,
  timeToX,
  xToTime,
  zoomAt,
  zoomFraction,
} from "@/lib/timeline/viewport";

const W = 1000;
const RAW = 100;

describe("timeline viewport", () => {
  it("maps time <-> x", () => {
    const view = { start: 10, end: 20 };
    expect(pxPerSec(view, W)).toBe(100);
    expect(timeToX(view, W, 15)).toBe(500);
    expect(xToTime(view, W, 250)).toBe(12.5);
  });

  it("zooms around the anchor without moving it", () => {
    const view = fitView(RAW);
    const anchorX = 300;
    const before = xToTime(view, W, anchorX);
    const zoomed = zoomAt(view, 4, anchorX, RAW, W);
    expect(zoomed.end - zoomed.start).toBeCloseTo(25);
    expect(xToTime(zoomed, W, anchorX)).toBeCloseTo(before);
  });

  it("clamps zoom between fit and the deepest zoom", () => {
    const out = zoomAt(fitView(RAW), 0.1, 500, RAW, W);
    expect(out).toEqual({ start: 0, end: RAW });
    const deep = zoomAt(fitView(RAW), 1e6, 500, RAW, W);
    expect(pxPerSec(deep, W)).toBeCloseTo(MAX_PX_PER_SEC);
  });

  it("keeps pans inside the take", () => {
    const view = { start: 0, end: 10 };
    expect(panBy(view, -500, RAW, W)).toEqual({ start: 0, end: 10 });
    expect(panBy(view, 500, RAW, W)).toEqual({ start: 5, end: 15 });
    expect(panBy({ start: 85, end: 95 }, 2000, RAW, W)).toEqual({ start: 90, end: 100 });
    expect(clampView({ start: -5, end: 3 }, RAW, W)).toEqual({ start: 0, end: 8 });
  });

  it("centres and frames ranges", () => {
    expect(centerOn({ start: 0, end: 10 }, 50, RAW, W)).toEqual({ start: 45, end: 55 });
    const framed = frameRange(40, 50, RAW, W);
    expect(framed.start).toBeLessThan(40);
    expect(framed.end).toBeGreaterThan(50);
  });

  it("follows the playhead only when it leaves the comfort zone", () => {
    const view = { start: 0, end: 10 };
    expect(followTarget(view, 5, RAW, W)).toBeNull();
    const paged = followTarget(view, 9.5, RAW, W)!;
    expect(paged.start).toBeCloseTo(8);
    expect(followTarget(fitView(RAW), 99, RAW, W)).toBeNull();
  });

  it("animates toward the target, keeping the anchor fixed, and settles", () => {
    const from = fitView(RAW);
    const to = zoomAt(from, 8, 200, RAW, W);
    const anchor = xToTime(from, W, 200);
    let view = from;
    let done = false;
    for (let frame = 0; frame < 120 && !done; frame += 1) {
      ({ view, done } = stepView(view, to, 16, W));
      expect(xToTime(view, W, 200)).toBeCloseTo(anchor, 6);
    }
    expect(done).toBe(true);
    expect(view).toEqual(to);
  });

  it("round-trips the log zoom slider", () => {
    const view = { start: 0, end: spanForFraction(0.5, RAW, W) };
    expect(zoomFraction(view, RAW, W)).toBeCloseTo(0.5);
    expect(zoomFraction(fitView(RAW), RAW, W)).toBe(0);
  });

  it("picks readable ruler steps and labels", () => {
    expect(rulerStep(10)).toBe(10);
    expect(rulerStep(600)).toBe(0.25);
    expect(formatRulerTime(65, 5)).toBe("01:05");
    expect(formatRulerTime(3.5, 0.5)).toBe("00:03.5");
    expect(formatRulerTime(3.25, 0.05)).toBe("00:03.25");
  });
});
