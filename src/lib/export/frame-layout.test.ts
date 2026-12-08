import { describe, expect, it } from "vitest";
import {
  MAX_TILT_DEG,
  chromeDots,
  cornerRadius,
  framedCard,
  framedRect,
  projectTilt,
  tiltAngles,
  tiltIsFlat,
  tiltStrips,
  wallpaperRenderSize,
  watermarkLayout,
} from "@/lib/export/frame-layout";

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

describe("framedCard", () => {
  it("matches framedRect without chrome", () => {
    const { card, content, bar } = framedCard(1920, 1080, 1920, 1080, 0.08, false);
    expect(bar).toBeNull();
    expect(content).toEqual(card);
    expect(card).toEqual(framedRect(1920, 1080, 1920, 1080, 0.08));
  });

  it("adds a bar on top and keeps the recording's shape", () => {
    const { card, content, bar } = framedCard(1920, 1080, 1920, 1080, 0.08, true);
    expect(bar).not.toBeNull();
    expect(bar!.y).toBe(card.y);
    expect(content.y).toBe(card.y + bar!.height);
    expect(content.y + content.height).toBe(card.y + card.height);
    expect(Math.abs(content.width / content.height - 16 / 9)).toBeLessThan(0.02);
    expect(card.y).toBeGreaterThanOrEqual(Math.round(1080 * 0.08) - 1);
  });

  it("places three dots inside the bar", () => {
    const bar = { x: 100, y: 50, width: 1000, height: 32 };
    const dots = chromeDots(bar);
    expect(dots).toHaveLength(3);
    for (const dot of dots) {
      expect(dot.y).toBe(66);
      expect(dot.x - dot.r).toBeGreaterThan(bar.x);
    }
  });
});

describe("tilt", () => {
  const card = { x: 0, y: 0, width: 1000, height: 600 };

  it("is flat when not zoomed", () => {
    expect(tiltIsFlat(tiltAngles(null))).toBe(true);
    expect(tiltIsFlat(tiltAngles({ scale: 1, cx: 0.9, cy: 0.9 }))).toBe(true);
    expect(tiltIsFlat(tiltAngles({ scale: 2, cx: 0.5, cy: 0.5 }))).toBe(true);
  });

  it("turns the target's side toward the viewer, up to the maximum", () => {
    const right = tiltAngles({ scale: 2, cx: 1, cy: 0.5 });
    expect(right.ry).toBe(-MAX_TILT_DEG);
    const bottom = tiltAngles({ scale: 2, cx: 0.5, cy: 1 });
    expect(bottom.rx).toBe(MAX_TILT_DEG);
    const half = tiltAngles({ scale: 1.3, cx: 1, cy: 0.5 });
    expect(half.ry).toBeCloseTo(-MAX_TILT_DEG / 2, 1);
  });

  it("projects the centre onto itself and leaves a flat card alone", () => {
    expect(projectTilt(card, { rx: 5, ry: -7 }, 500, 300)).toEqual({ x: 500, y: 300 });
    const p = projectTilt(card, { rx: 0, ry: 0 }, 120, 40);
    expect(p.x).toBeCloseTo(120);
    expect(p.y).toBeCloseTo(40);
  });

  it("makes the nearer edge taller than the far one", () => {
    // ry < 0: the right edge comes toward the viewer.
    const tilt = { rx: 0, ry: -8 };
    const leftH = projectTilt(card, tilt, 0, 600).y - projectTilt(card, tilt, 0, 0).y;
    const rightH = projectTilt(card, tilt, 1000, 600).y - projectTilt(card, tilt, 1000, 0).y;
    expect(rightH).toBeGreaterThan(600);
    expect(leftH).toBeLessThan(600);
  });

  it("covers the card's width with contiguous strips", () => {
    const strips = tiltStrips(card, { rx: 3, ry: -6 }, 10);
    expect(strips).toHaveLength(10);
    expect(strips[0].sx).toBe(0);
    const last = strips[9];
    expect(last.sx + last.sw).toBeCloseTo(1000);
    for (let i = 1; i < strips.length; i++) expect(strips[i].tl.x).toBeCloseTo(strips[i - 1].tr.x);
  });
});

describe("watermarkLayout", () => {
  it("scales with the output and never gets tiny", () => {
    const hd = watermarkLayout(1280, 720);
    expect(hd.height).toBe(30);
    expect(hd.fontSize).toBe(15);
    const small = watermarkLayout(200, 120);
    expect(small.height).toBe(14);
    expect(small.fontSize).toBeGreaterThanOrEqual(8);
  });
});
