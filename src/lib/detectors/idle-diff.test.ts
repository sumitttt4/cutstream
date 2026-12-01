import { describe, expect, it } from "vitest";
import { frameDiffPct } from "@/lib/detectors/idle-diff";

describe("frameDiffPct", () => {
  it("is 0 for identical frames and 100 for black vs white", () => {
    const black = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
    const white = new Uint8ClampedArray([255, 255, 255, 255, 255, 255, 255, 255]);
    expect(frameDiffPct(black, black)).toBe(0);
    expect(frameDiffPct(black, white)).toBe(100);
  });

  it("ignores the alpha channel", () => {
    const a = new Uint8ClampedArray([10, 10, 10, 0]);
    const b = new Uint8ClampedArray([10, 10, 10, 255]);
    expect(frameDiffPct(a, b)).toBe(0);
  });

  it("averages over all pixels", () => {
    const a = new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 255]);
    const b = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255]);
    expect(frameDiffPct(a, b)).toBe(50);
  });
});
