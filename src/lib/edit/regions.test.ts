import { describe, expect, it } from "vitest";
import {
  blurActive,
  clampRect,
  croppedSize,
  dragRect,
  isFullFrame,
  regionToOutput,
  zoomInCrop,
} from "@/lib/edit/regions";

describe("dragRect", () => {
  const start = { x: 0.2, y: 0.2, w: 0.4, h: 0.4 };

  it("moves without resizing and stays in the frame", () => {
    expect(round(dragRect(start, "move", 0.1, -0.05))).toEqual({ x: 0.3, y: 0.15, w: 0.4, h: 0.4 });
    expect(dragRect(start, "move", 1, 1)).toEqual({ x: 0.6, y: 0.6, w: 0.4, h: 0.4 });
  });

  it("resizes from a corner and never inverts", () => {
    const grown = dragRect(start, "se", 0.1, 0.1);
    expect(grown.w).toBeCloseTo(0.5);
    expect(grown.h).toBeCloseTo(0.5);
    const shrunk = dragRect(start, "nw", 1, 1, 0.05);
    expect(shrunk.w).toBeCloseTo(0.05);
    expect(shrunk.x + shrunk.w).toBeCloseTo(0.6);
  });

  it("moves only the dragged edge", () => {
    const right = dragRect(start, "e", 0.1, 0.3);
    expect(round(right)).toEqual({ x: 0.2, y: 0.2, w: 0.5, h: 0.4 });
  });
});

describe("clampRect", () => {
  it("pulls rects back inside with a minimum size", () => {
    expect(clampRect({ x: 0.9, y: -0.1, w: 0.3, h: 0.01 }, 0.05)).toEqual({ x: 0.7, y: 0, w: 0.3, h: 0.05 });
  });
});

describe("crop", () => {
  it("treats a missing or whole crop as the full frame", () => {
    expect(isFullFrame(null)).toBe(true);
    expect(isFullFrame({ x: 0, y: 0, w: 1, h: 1 })).toBe(true);
    expect(croppedSize(1920, 1080, { x: 0.25, y: 0, w: 0.5, h: 1 })).toEqual({ width: 960, height: 1080 });
  });

  it("keeps the zoom factor relative to the crop and clamps inside it", () => {
    const crop = { x: 0.5, y: 0, w: 0.5, h: 1 };
    const unzoomed = zoomInCrop({ x: 0, y: 0, w: 1, h: 1 }, crop);
    expect(unzoomed).toEqual(crop);
    const zoomed = zoomInCrop({ x: 0, y: 0, w: 0.5, h: 0.5 }, crop);
    expect(zoomed.w).toBeCloseTo(0.25);
    expect(zoomed.h).toBeCloseTo(0.5);
    // Focus (0.25, 0.25) is left of the crop: the view sits at the crop's left edge.
    expect(zoomed.x).toBeCloseTo(0.5);
    expect(zoomed.y).toBeCloseTo(0);
  });
});

describe("regionToOutput", () => {
  const rect = { x: 100, y: 50, width: 800, height: 450 };

  it("maps through the full view", () => {
    expect(regionToOutput({ x: 0.5, y: 0.5, w: 0.25, h: 0.5 }, { x: 0, y: 0, w: 1, h: 1 }, rect)).toEqual({
      x: 500,
      y: 275,
      width: 200,
      height: 225,
    });
  });

  it("follows a zoomed view and clips to the output", () => {
    const out = regionToOutput({ x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, rect);
    expect(out && round(out)).toEqual({ x: 100, y: 50, width: 160, height: 90 });
    expect(regionToOutput({ x: 0, y: 0, w: 0.1, h: 0.1 }, { x: 0.5, y: 0.5, w: 0.5, h: 0.5 }, rect)).toBeNull();
  });
});

describe("blurActive", () => {
  it("respects optional start and end", () => {
    const region = { id: "a", rect: { x: 0, y: 0, w: 1, h: 1 }, start: 2, end: 5 };
    expect(blurActive(region, 1)).toBe(false);
    expect(blurActive(region, 2)).toBe(true);
    expect(blurActive(region, 5)).toBe(false);
    expect(blurActive({ ...region, start: null, end: null }, 99)).toBe(true);
  });
});

function round<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, Math.round((v as number) * 1e6) / 1e6])) as T;
}
