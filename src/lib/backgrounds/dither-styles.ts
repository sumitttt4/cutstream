/**
 * Dither looks for library images (pure, no DOM). Each image gets a look from
 * its id, so the grid never repeats one style, and Shuffle re-rolls it with a
 * seed: full colour at three grain sizes, duotone and tritone from the
 * image's own colours, and a tinted ink ramp.
 */

import { ditherColors, ditherTones, type Rgb } from "@/lib/backgrounds/dither";

export type DitherStyleId = "colour" | "fine" | "chunky" | "duotone" | "tritone" | "ink";

export interface DitherStyle {
  id: DitherStyleId;
  label: string;
  /** Longest side the image is dithered at (smaller = bigger pixels once upscaled). */
  maxSide: number;
}

export const DITHER_STYLES: readonly DitherStyle[] = [
  { id: "colour", label: "Colour", maxSide: 480 },
  { id: "fine", label: "Fine", maxSide: 720 },
  { id: "chunky", label: "Chunky", maxSide: 220 },
  { id: "duotone", label: "Duotone", maxSide: 400 },
  { id: "tritone", label: "Tritone", maxSide: 360 },
  { id: "ink", label: "Ink", maxSide: 320 },
];

/** Ink ramps: near-black → hue → near-white, in the studio's hues. */
const INKS: readonly (readonly Rgb[])[] = [
  [
    [11, 11, 12],
    [79, 107, 255],
    [236, 240, 255],
  ],
  [
    [11, 11, 12],
    [255, 196, 61],
    [255, 246, 222],
  ],
  [
    [11, 11, 12],
    [45, 212, 191],
    [226, 255, 250],
  ],
  [
    [11, 11, 12],
    [244, 114, 182],
    [255, 232, 244],
  ],
  [
    [11, 11, 12],
    [167, 139, 250],
    [242, 238, 255],
  ],
];

/** Small stable hash of a string (FNV-1a). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** The look for an image: from its id alone, or re-rolled by a shuffle seed. */
export function ditherLook(id: string, seed?: number): { style: DitherStyle; ink: number } {
  const h = hashString(seed === undefined ? id : `${id}:${seed}`);
  return { style: DITHER_STYLES[h % DITHER_STYLES.length]!, ink: Math.floor(h / DITHER_STYLES.length) % INKS.length };
}

/** Cache key for a look (style plus ink, which only the ink style uses). */
export function lookKey(look: { style: DitherStyle; ink: number }): string {
  return look.style.id === "ink" ? `ink-${look.ink}` : look.style.id;
}

/** Size to dither at for a look, keeping the source's aspect. */
export function ditherSize(width: number, height: number, maxSide: number): { width: number; height: number } {
  const scale = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

function luminance(rgba: Uint8ClampedArray, width: number, height: number): Float32Array {
  const tone = new Float32Array(width * height);
  for (let i = 0; i < tone.length; i += 1) {
    tone[i] = (0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2]) / 255;
  }
  return tone;
}

/** Average colour of the darkest and brightest quarters of the image. */
function shadowAndLight(rgba: Uint8ClampedArray, tone: Float32Array): { shadow: Rgb; mid: Rgb; light: Rgb } {
  const sorted = Array.from(tone).sort((a, b) => a - b);
  const low = sorted[Math.floor(sorted.length * 0.25)] ?? 0.25;
  const high = sorted[Math.floor(sorted.length * 0.75)] ?? 0.75;
  const sums = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  for (let i = 0; i < tone.length; i += 1) {
    const bucket = tone[i]! <= low ? 0 : tone[i]! >= high ? 2 : 1;
    const sum = sums[bucket]!;
    sum[0] += rgba[i * 4]!;
    sum[1] += rgba[i * 4 + 1]!;
    sum[2] += rgba[i * 4 + 2]!;
    sum[3] += 1;
  }
  const mean = (sum: number[], fallback: number): Rgb =>
    sum[3]! > 0 ? [sum[0]! / sum[3]!, sum[1]! / sum[3]!, sum[2]! / sum[3]!] : [fallback, fallback, fallback];
  return { shadow: mean(sums[0]!, 20), mid: mean(sums[1]!, 128), light: mean(sums[2]!, 235) };
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/** Dithers already-downscaled RGBA pixels in the given look. */
export function renderDitherLook(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  look: { style: DitherStyle; ink: number },
): Uint8ClampedArray<ArrayBuffer> {
  switch (look.style.id) {
    case "colour":
      return ditherColors(rgba, width, height, 4);
    case "fine":
      return ditherColors(rgba, width, height, 6);
    case "chunky":
      return ditherColors(rgba, width, height, 3);
    case "ink":
      return ditherTones(luminance(rgba, width, height), width, height, INKS[look.ink % INKS.length]!);
    case "duotone":
    case "tritone": {
      const tone = luminance(rgba, width, height);
      const { shadow, mid, light } = shadowAndLight(rgba, tone);
      const dark = mix(shadow, [6, 6, 10], 0.55);
      const bright = mix(light, [255, 252, 245], 0.35);
      const palette = look.style.id === "duotone" ? [dark, bright] : [dark, mix(mid, [255, 255, 255], 0.08), bright];
      return ditherTones(tone, width, height, palette);
    }
  }
}
