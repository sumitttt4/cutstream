import { describe, expect, it } from "vitest";
import { cornerRadius, framedRect, wallpaperRenderSize } from "@/lib/export/frame-layout";

describe("framedRect", () => {
  it("insets a same-aspect source by the padding on every side", () => {
    const rect = framedRect(1280, 720, 1920, 1080, 0.1);
    expect(rect.y).toBe(72);
    expect(rect.height).toBe(576);
    expect(rect.width).toBe(1024);
    expect(rect.x).toBe(128);
  });

  it("contains a taller source and centres it", () => {
    const rect = framedRect(1280, 720, 1080, 1920, 0.05);
    expect(rect.height).toBe(720 - 2 * 36);
    expect(Math.abs(rect.x + rect.width / 2 - 640)).toBeLessThanOrEqual(1);
    expect(rect.width / rect.height).toBeCloseTo(1080 / 1920, 2);
  });

  it("clamps padding and handles no padding", () => {
    expect(framedRect(1280, 720, 1280, 720, 0)).toEqual({ x: 0, y: 0, width: 1280, height: 720 });
    expect(framedRect(1280, 720, 1280, 720, 5).height).toBe(720 - 2 * 144);
  });
});

describe("cornerRadius", () => {
  it("scales with the shorter side and clamps", () => {
    expect(cornerRadius({ x: 0, y: 0, width: 1000, height: 500 }, 0.04)).toBe(20);
    expect(cornerRadius({ x: 0, y: 0, width: 1000, height: 500 }, 1)).toBe(50);
  });
});

describe("wallpaperRenderSize", () => {
  it("keeps the dither chunky at any export size", () => {
    expect(wallpaperRenderSize(1280, 720)).toEqual({ width: 427, height: 240, scale: 3 });
    expect(wallpaperRenderSize(1920, 1080)).toEqual({ width: 480, height: 270, scale: 4 });
    expect(wallpaperRenderSize(320, 180).scale).toBe(1);
  });
});
