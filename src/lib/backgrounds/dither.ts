/**
 * Ordered (Bayer) dithering. Pure: works on plain typed arrays, no DOM.
 *
 * Tones are 0 (darkest) … 1 (lightest) and map onto a palette ordered dark to
 * light; the 8×8 Bayer matrix decides, per pixel, whether a tone between two
 * palette steps rounds down or up. That pattern is the visible "dither".
 */

export type Rgb = readonly [number, number, number];

/** 8×8 Bayer thresholds, normalised to the open interval (0, 1). */
export const BAYER_8: readonly number[] = (() => {
  const base = [
    [0, 32, 8, 40, 2, 34, 10, 42],
    [48, 16, 56, 24, 50, 18, 58, 26],
    [12, 44, 4, 36, 14, 46, 6, 38],
    [60, 28, 52, 20, 62, 30, 54, 22],
    [3, 35, 11, 43, 1, 33, 9, 41],
    [51, 19, 59, 27, 49, 17, 57, 25],
    [15, 47, 7, 39, 13, 45, 5, 37],
    [63, 31, 55, 23, 61, 29, 53, 21],
  ];
  return base.flat().map((value) => (value + 0.5) / 64);
})();

export function bayerAt(x: number, y: number): number {
  return BAYER_8[(y & 7) * 8 + (x & 7)];
}

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? [...value].map((c) => c + c).join("") : value;
  const n = Number.parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Tone field → RGBA, choosing between neighbouring palette steps with the Bayer threshold. */
export function ditherTones(
  tone: Float32Array,
  width: number,
  height: number,
  palette: readonly Rgb[],
): Uint8ClampedArray<ArrayBuffer> {
  if (palette.length === 0) throw new Error("Palette is empty.");
  const out = new Uint8ClampedArray(width * height * 4);
  const steps = palette.length - 1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const t = clamp01(tone[i]) * steps;
      const low = Math.floor(t);
      const index = Math.min(steps, t - low > bayerAt(x, y) ? low + 1 : low);
      const [r, g, b] = palette[index];
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      out[i * 4 + 3] = 255;
    }
  }
  return out;
}

/**
 * Dithers a photo in its own colours: each channel is posterised to `levels`
 * steps with the Bayer threshold. Used for uploaded backgrounds.
 */
export function ditherColors(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  levels = 4,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(rgba.length);
  const steps = Math.max(1, levels - 1);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4;
      const threshold = bayerAt(x, y);
      for (let c = 0; c < 3; c += 1) {
        const t = (rgba[i + c] / 255) * steps;
        const low = Math.floor(t);
        const step = Math.min(steps, t - low > threshold ? low + 1 : low);
        out[i + c] = Math.round((step / steps) * 255);
      }
      out[i + 3] = 255;
    }
  }
  return out;
}

export function clamp01(value: number): number {
  return value <= 0 || Number.isNaN(value) ? 0 : value >= 1 ? 1 : value;
}
