import { describe, expect, it } from "vitest";
import { DITHER_STYLES, ditherLook, ditherSize, hashString, lookKey, renderDitherLook } from "./dither-styles";
import { LIBRARY_IMAGES } from "./image-library";

function gradient(width: number, height: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      rgba[i] = (x / width) * 255;
      rgba[i + 1] = (y / height) * 255;
      rgba[i + 2] = 180;
      rgba[i + 3] = 255;
    }
  }
  return rgba;
}

function colours(rgba: Uint8ClampedArray): number {
  const seen = new Set<number>();
  for (let i = 0; i < rgba.length; i += 4) seen.add((rgba[i]! << 16) | (rgba[i + 1]! << 8) | rgba[i + 2]!);
  return seen.size;
}

describe("dither looks", () => {
  it("hashes strings stably", () => {
    expect(hashString("galaxy")).toBe(hashString("galaxy"));
    expect(hashString("galaxy")).not.toBe(hashString("earth"));
  });

  it("gives the library a mix of looks, not one for all", () => {
    const styles = new Set(LIBRARY_IMAGES.map((image) => ditherLook(image.id).style.id));
    expect(styles.size).toBeGreaterThanOrEqual(4);
  });

  it("is stable per image and re-rolls with a seed", () => {
    expect(ditherLook("galaxy")).toEqual(ditherLook("galaxy"));
    const looks = new Set(Array.from({ length: 40 }, (_, seed) => lookKey(ditherLook("galaxy", seed))));
    expect(looks.size).toBeGreaterThan(3);
  });

  it("limits each look's palette", () => {
    const rgba = gradient(64, 36);
    for (const style of DITHER_STYLES) {
      const out = renderDitherLook(rgba, 64, 36, { style, ink: 0 });
      expect(out).toHaveLength(rgba.length);
      const count = colours(out);
      if (style.id === "duotone") expect(count).toBeLessThanOrEqual(2);
      else if (style.id === "tritone" || style.id === "ink") expect(count).toBeLessThanOrEqual(3);
      else expect(count).toBeGreaterThan(3);
    }
  });

  it("sizes keep the aspect and never upscale", () => {
    expect(ditherSize(1920, 1080, 480)).toEqual({ width: 480, height: 270 });
    expect(ditherSize(300, 200, 480)).toEqual({ width: 300, height: 200 });
  });
});
