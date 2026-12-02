import { describe, expect, it } from "vitest";
import { estimateGifBytes, gifSize, planGifFrames } from "@/lib/export/gif-plan";

describe("planGifFrames", () => {
  it("keeps the total length exact despite centisecond delays", () => {
    const plan = planGifFrames([{ start: 0, end: 2 }], 15);
    expect(plan.frames).toHaveLength(30);
    expect(plan.frames.reduce((sum, frame) => sum + frame.delayMs, 0)).toBe(2000);
    for (const frame of plan.frames) expect(frame.delayMs % 10).toBe(0);
  });

  it("samples only kept media, skipping cuts", () => {
    const kept = [
      { start: 0, end: 1 },
      { start: 5, end: 6 },
    ];
    const plan = planGifFrames(kept, 10);
    expect(plan.frames).toHaveLength(20);
    for (const { raw } of plan.frames) {
      expect((raw >= 0 && raw < 1) || (raw >= 5 && raw < 6)).toBe(true);
    }
    expect(plan.frames[10]?.raw).toBeCloseTo(5.05);
  });

  it("clips long edits and shortens the last frame", () => {
    const plan = planGifFrames([{ start: 0, end: 100 }], 10, 3.05);
    expect(plan.clipped).toBe(true);
    expect(plan.durationSec).toBeCloseTo(3.05);
    expect(plan.frames).toHaveLength(31);
    expect(plan.frames.at(-1)?.delayMs).toBe(50);
    expect(plan.frames.at(-1)!.raw).toBeLessThan(3.05);
  });

  it("follows speed sections: fewer frames, sampled further apart", () => {
    const plan = planGifFrames([{ start: 0, end: 4, speed: 2 }], 10);
    expect(plan.durationSec).toBeCloseTo(2);
    expect(plan.frames).toHaveLength(20);
    expect(plan.frames[1]!.raw - plan.frames[0]!.raw).toBeCloseTo(0.2);
  });

  it("returns nothing for an empty edit", () => {
    expect(planGifFrames([], 15).frames).toEqual([]);
  });
});

describe("gifSize", () => {
  it("caps the long side, keeps the shape and never upscales", () => {
    expect(gifSize(1920, 1080, 640)).toEqual({ width: 640, height: 360 });
    expect(gifSize(1080, 1920, 640)).toEqual({ width: 360, height: 640 });
    expect(gifSize(400, 300, 640)).toEqual({ width: 400, height: 300 });
  });
});

describe("estimateGifBytes", () => {
  it("grows with pixels and frames", () => {
    expect(estimateGifBytes(640, 360, 300)).toBeGreaterThan(estimateGifBytes(480, 270, 300));
  });
});
