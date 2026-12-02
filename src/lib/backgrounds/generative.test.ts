import { describe, expect, it } from "vitest";
import { hexToRgb } from "@/lib/backgrounds/dither";
import { generateArt, generatePalette, rng } from "@/lib/backgrounds/generative";

const luminance = (hex: string) => {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe("generative art", () => {
  it("is deterministic per seed and varies across seeds", () => {
    expect(generateArt(7)).toEqual(generateArt(7));
    const programs = new Set(Array.from({ length: 60 }, (_, i) => generateArt(i + 1).program));
    const finishes = new Set(Array.from({ length: 60 }, (_, i) => generateArt(i + 1).finish));
    expect(programs.size).toBeGreaterThan(4);
    expect(finishes).toEqual(new Set(["smooth", "dither", "duotone"]));
  });

  it("builds dark-to-light palettes of valid hex colours", () => {
    for (let seed = 1; seed < 40; seed += 1) {
      const palette = generatePalette(rng(seed));
      expect(palette).toHaveLength(4);
      for (const color of palette) expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(luminance(palette[0])).toBeLessThan(luminance(palette[3]));
    }
  });

  it("only uses palette colours in the shader params", () => {
    const art = generateArt(123);
    for (const value of Object.values(art.params)) {
      if (typeof value === "number") continue;
      for (const color of [value].flat()) expect(art.palette).toContain(color);
    }
  });

  it("rng stays in [0, 1)", () => {
    const random = rng(99);
    for (let i = 0; i < 1000; i += 1) {
      const x = random();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
