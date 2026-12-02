import { describe, expect, it } from "vitest";
import { BAYER_8, ditherColors, ditherTones, hexToRgb } from "@/lib/backgrounds/dither";

describe("BAYER_8", () => {
  it("holds 64 distinct thresholds strictly inside (0, 1)", () => {
    expect(BAYER_8).toHaveLength(64);
    expect(new Set(BAYER_8).size).toBe(64);
    for (const t of BAYER_8) {
      expect(t).toBeGreaterThan(0);
      expect(t).toBeLessThan(1);
    }
  });
});

describe("hexToRgb", () => {
  it("parses long and short hex", () => {
    expect(hexToRgb("#4f6bff")).toEqual([79, 107, 255]);
    expect(hexToRgb("fff")).toEqual([255, 255, 255]);
  });
});

describe("ditherTones", () => {
  const palette = [hexToRgb("#000000"), hexToRgb("#ffffff")];

  it("maps pure tones to the palette ends", () => {
    const dark = ditherTones(new Float32Array(64).fill(0), 8, 8, palette);
    const light = ditherTones(new Float32Array(64).fill(1), 8, 8, palette);
    expect([...dark].filter((_, i) => i % 4 !== 3).every((c) => c === 0)).toBe(true);
    expect([...light].filter((_, i) => i % 4 !== 3).every((c) => c === 255)).toBe(true);
  });

  it("dithers a mid tone to about half light pixels, in a pattern", () => {
    const out = ditherTones(new Float32Array(64).fill(0.5), 8, 8, palette);
    const lit = [...out].filter((_, i) => i % 4 === 0 && out[i] === 255).length;
    expect(lit).toBe(32);
    expect(out[0]).not.toBe(out[4]); // neighbours differ: a pattern, not a flat fill
  });

  it("is opaque and only uses palette colours", () => {
    const tone = new Float32Array(100).map((_, i) => i / 99);
    const out = ditherTones(tone, 10, 10, [hexToRgb("#102030"), hexToRgb("#405060"), hexToRgb("#a0b0c0")]);
    const colours = new Set<string>();
    for (let i = 0; i < out.length; i += 4) {
      expect(out[i + 3]).toBe(255);
      colours.add(`${out[i]},${out[i + 1]},${out[i + 2]}`);
    }
    expect([...colours].every((c) => ["16,32,48", "64,80,96", "160,176,192"].includes(c))).toBe(true);
  });
});

describe("ditherColors", () => {
  it("posterises each channel onto the given number of levels", () => {
    const rgba = new Uint8ClampedArray(16 * 4);
    for (let i = 0; i < 16; i += 1) rgba.set([i * 16, 128, 250, 255], i * 4);
    const out = ditherColors(rgba, 4, 4, 4);
    const allowed = new Set([0, 85, 170, 255]);
    for (let i = 0; i < out.length; i += 4) {
      expect(allowed.has(out[i])).toBe(true);
      expect(allowed.has(out[i + 1])).toBe(true);
      expect(out[i + 3]).toBe(255);
    }
  });
});
