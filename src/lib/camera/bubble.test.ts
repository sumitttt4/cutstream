import { describe, expect, it } from "vitest";
import { DEFAULT_CAMERA_LAYOUT, bubbleRect, cameraTime, coverCrop } from "@/lib/camera/bubble";

const rect = { x: 100, y: 50, width: 1280, height: 720 };

describe("bubbleRect", () => {
  it("places a circle in the chosen corner with a margin", () => {
    const b = bubbleRect(rect, DEFAULT_CAMERA_LAYOUT);
    expect(b.width).toBe(b.height);
    expect(b.radius).toBe(b.width / 2);
    expect(b.x + b.width).toBeLessThan(rect.x + rect.width);
    expect(b.y + b.height).toBeLessThan(rect.y + rect.height);
    const tl = bubbleRect(rect, { ...DEFAULT_CAMERA_LAYOUT, corner: "top-left" });
    expect(tl.x).toBeGreaterThan(rect.x);
    expect(tl.y).toBeGreaterThan(rect.y);
  });

  it("makes rounded and square bubbles 4:3 and clamps the size", () => {
    const r = bubbleRect(rect, { ...DEFAULT_CAMERA_LAYOUT, shape: "rounded", size: 5 });
    expect(r.height).toBe(Math.round(720 * 0.45));
    expect(r.width).toBe(Math.round(r.height * (4 / 3)));
  });
});

describe("coverCrop", () => {
  it("crops a wide camera to a square bubble from the centre", () => {
    expect(coverCrop(1280, 720, 100, 100)).toEqual({ sx: 280, sy: 0, sw: 720, sh: 720 });
    expect(coverCrop(720, 1280, 400, 300)).toEqual({ sx: 0, sy: 370, sw: 720, sh: 540 });
  });
});

describe("cameraTime", () => {
  it("shifts by the camera's start offset and never goes negative", () => {
    expect(cameraTime(5, 0.2)).toBeCloseTo(4.8);
    expect(cameraTime(0.1, 0.2)).toBe(0);
  });
});
