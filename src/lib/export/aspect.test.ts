import { describe, expect, it } from "vitest";
import { FULL_VIEW, aspectRatio, fillWindow, outputSize } from "@/lib/export/aspect";

describe("outputSize", () => {
  it("keeps the source size for Original", () => {
    expect(outputSize(1920, 1080, "source", null)).toEqual({ width: 1920, height: 1080 });
  });

  it("makes vertical, square and 4:5 with a 1080 short side", () => {
    expect(outputSize(1920, 1080, "9:16", null)).toEqual({ width: 1080, height: 1920 });
    expect(outputSize(1920, 1080, "1:1", null)).toEqual({ width: 1080, height: 1080 });
    expect(outputSize(1920, 1080, "4:5", null)).toEqual({ width: 1080, height: 1350 });
    expect(outputSize(1280, 720, "9:16", null)).toEqual({ width: 720, height: 1280 });
  });

  it("respects a height cap", () => {
    expect(outputSize(1920, 1080, "9:16", 720)).toEqual({ width: 406, height: 720 });
  });
});

describe("fillWindow", () => {
  const ratio = aspectRatio("9:16", 1920, 1080);

  it("crops a tall window from a wide frame around the focus", () => {
    const window = fillWindow(FULL_VIEW, 1920, 1080, ratio, { x: 0.5, y: 0.5 });
    expect(window.h).toBe(1);
    expect((window.w * 1920) / (window.h * 1080)).toBeCloseTo(9 / 16, 5);
    expect(window.x + window.w / 2).toBeCloseTo(0.5, 5);
  });

  it("stays inside the frame when the focus is at an edge", () => {
    const window = fillWindow(FULL_VIEW, 1920, 1080, ratio, { x: 0.99, y: 0.5 });
    expect(window.x + window.w).toBeCloseTo(1, 5);
  });

  it("stays inside an auto-zoom view", () => {
    const view = { x: 0.5, y: 0.25, w: 0.5, h: 0.5 };
    const window = fillWindow(view, 1920, 1080, ratio, { x: 0.1, y: 0.5 });
    expect(window.x).toBeCloseTo(0.5, 5);
    expect(window.y).toBe(0.25);
  });

  it("crops a wide window from a tall frame", () => {
    const window = fillWindow(FULL_VIEW, 1080, 1920, 16 / 9, { x: 0.5, y: 0.2 });
    expect(window.w).toBe(1);
    expect(window.y).toBeGreaterThanOrEqual(0);
  });
});
