/**
 * Generated art for export backgrounds: every seed picks a Paper shader, a
 * colour palette built from colour-harmony rules, the shader's settings and a
 * finish (smooth, dithered to the palette, or two-tone). Pure and deterministic:
 * the same seed always makes the same image, a new seed a new one.
 */

import { SHADER_SCENES, type ShaderParamValue, type ShaderProgram } from "@/lib/backgrounds/shader-scenes";

export type ArtFinish = "smooth" | "dither" | "duotone";

export interface GeneratedArt {
  seed: number;
  program: ShaderProgram;
  noise: boolean;
  params: Record<string, ShaderParamValue>;
  /** Dark → light, 4 colours. */
  palette: string[];
  finish: ArtFinish;
  /** Pixel size for dithered finishes, relative to a 270 px-tall render. */
  pixel: number;
}

/** Small, fast, well-distributed PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = (Math.floor(seed) >>> 0) + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Scheme = "analogous" | "complementary" | "triadic" | "split";

/** A 4-colour palette, dark to light, from a seeded colour-harmony scheme. */
export function generatePalette(random: () => number): string[] {
  const base = random() * 360;
  const schemes: Scheme[] = ["analogous", "complementary", "triadic", "split"];
  const scheme = schemes[Math.floor(random() * schemes.length)];
  const offsets: Record<Scheme, [number, number, number]> = {
    analogous: [0, 30, 60],
    complementary: [0, 180, 20],
    triadic: [0, 120, 240],
    split: [0, 150, 210],
  };
  const [a, b, c] = offsets[scheme];
  const saturation = 0.55 + random() * 0.35;
  return [
    hsl(base + a, 0.45, 0.06 + random() * 0.05),
    hsl(base + b, saturation, 0.32 + random() * 0.12),
    hsl(base + c, saturation, 0.52 + random() * 0.12),
    hsl(base + a + 15, Math.min(1, saturation + 0.1), 0.78 + random() * 0.12),
  ];
}

export function generateArt(seed: number): GeneratedArt {
  const random = rng(seed);
  const palette = generatePalette(random);
  const spec = SHADER_SCENES[Math.floor(random() * SHADER_SCENES.length)];
  const roll = random();
  const finish: ArtFinish = roll < 0.45 ? "dither" : roll < 0.65 ? "duotone" : "smooth";
  const params = recolour(spec.params(random()), palette);
  return {
    seed,
    program: spec.program,
    noise: spec.noise,
    params,
    palette,
    finish,
    pixel: 1 + Math.floor(random() * 3),
  };
}

/** Swaps a scene's colours for the palette by role: back = darkest, front = lightest. */
function recolour(params: Record<string, ShaderParamValue>, palette: string[]): Record<string, ShaderParamValue> {
  const out: Record<string, ShaderParamValue> = {};
  for (const [name, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      out[name] = value.map((_, i) => palette[1 + (i % 3)]);
    } else if (typeof value === "string") {
      const lower = name.toLowerCase();
      out[name] = lower.includes("back")
        ? palette[0]
        : lower.includes("front")
          ? palette[3]
          : lower.includes("mid")
            ? palette[2]
            : palette[1];
    } else {
      out[name] = value;
    }
  }
  return out;
}

function hsl(hue: number, saturation: number, lightness: number): string {
  const h = (((hue % 360) + 360) % 360) / 360;
  const s = Math.min(1, Math.max(0, saturation));
  const l = Math.min(1, Math.max(0, lightness));
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const channel = (t: number) => {
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    const v = x < 1 / 6 ? p + (q - p) * 6 * x : x < 1 / 2 ? q : x < 2 / 3 ? p + (q - p) * (2 / 3 - x) * 6 : p;
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(h + 1 / 3)}${channel(h)}${channel(h - 1 / 3)}`;
}
