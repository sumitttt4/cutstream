/**
 * Procedural nature scenes for export wallpapers. Pure: each scene is a tone
 * field (0 dark … 1 light) computed from seeded value noise, then dithered onto
 * the scene's palette. Same kind + seed + size always gives the same pixels.
 */

import { clamp01, ditherTones, hexToRgb, type Rgb } from "@/lib/backgrounds/dither";

export type SceneKind = "dunes" | "mountains" | "ocean" | "forest" | "sunrise";

export interface SceneSpec {
  kind: SceneKind;
  label: string;
  /** Dark → light. */
  palette: readonly string[];
}

export const SCENES: readonly SceneSpec[] = [
  { kind: "dunes", label: "Dunes", palette: ["#140f1f", "#4a2131", "#a8492f", "#e2934d", "#f6d79b"] },
  { kind: "mountains", label: "Mountains", palette: ["#070b16", "#18253f", "#3f5d82", "#93acc8", "#eaf0f6"] },
  { kind: "ocean", label: "Ocean", palette: ["#03101b", "#0a3452", "#1b7186", "#79cbbf", "#e6faf4"] },
  { kind: "forest", label: "Forest", palette: ["#050f0a", "#0f3520", "#2a6537", "#8bb168", "#e5edc4"] },
  { kind: "sunrise", label: "Sunrise", palette: ["#0b1630", "#284472", "#c8664f", "#efb27a", "#fbe6c4"] },
];

export function sceneSpec(kind: SceneKind): SceneSpec {
  const spec = SCENES.find((scene) => scene.kind === kind);
  if (!spec) throw new Error(`Unknown scene: ${kind}`);
  return spec;
}

/** RGBA pixels for a scene, dithered onto its palette. */
export function renderScene(kind: SceneKind, width: number, height: number, seed = 1): Uint8ClampedArray<ArrayBuffer> {
  const palette: Rgb[] = sceneSpec(kind).palette.map(hexToRgb);
  return ditherTones(sceneTone(kind, width, height, seed), width, height, palette);
}

/** The scene's tone field, row-major, one value per pixel in [0, 1]. */
export function sceneTone(kind: SceneKind, width: number, height: number, seed = 1): Float32Array {
  const noise = makeNoise(seed);
  const tone = new Float32Array(width * height);
  const shade = SHADERS[kind];
  const aspect = width / Math.max(1, height);
  for (let y = 0; y < height; y += 1) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x += 1) {
      const u = (x + 0.5) / width;
      tone[y * width + x] = clamp01(shade(u, v, noise, aspect));
    }
  }
  return tone;
}

type Shader = (u: number, v: number, noise: Noise, aspect: number) => number;

const SHADERS: Record<SceneKind, Shader> = {
  dunes(u, v, n, aspect) {
    let tone = sky(v, 0.5, 0.18, 0.7) + glow(u, v, 0.72, 0.38, 0.12, aspect) * 0.45;
    // Back to front: each nearer dune hides the ones behind it.
    for (let layer = 0; layer < 4; layer += 1) {
      const ridgeAt = (x: number) => duneRidge(x, layer, n);
      const ridge = ridgeAt(u);
      if (v < ridge) continue;
      // Light from the right: faces whose crest rises to the right are lit.
      const slope = (ridgeAt(u + 0.004) - ridge) / 0.004;
      const lit = 0.5 + 0.5 * Math.tanh(-slope * 2.5);
      const depth = Math.min(1, (v - ridge) * 5);
      const ripples = layer >= 2 ? 0.04 * Math.sin(v * (110 + layer * 40) + Math.sin(u * 9 + layer) * 3) : 0;
      tone = 0.6 - layer * 0.11 + lit * 0.24 - depth * 0.12 + ripples;
    }
    return tone;
  },

  mountains(u, v, n, aspect) {
    let tone = sky(v, 0.55, 0.32, 0.92) + glow(u, v, 0.3, 0.3, 0.18, aspect) * 0.15;
    for (let layer = 0; layer < 4; layer += 1) {
      const base = 0.52 + layer * 0.12;
      const peaks = n.ridged(u * (1.6 + layer * 0.9) + layer * 11.1, 5);
      const ridge = base - (0.24 - layer * 0.045) * peaks;
      if (v < ridge) continue;
      const below = v - ridge;
      const snow = layer === 0 && peaks > 0.6 && below < (peaks - 0.6) * 0.3 ? 0.26 : 0;
      const face = 0.06 * n.noise2(u * 30, v * 30);
      tone = 0.6 - layer * 0.16 + snow + face - below * 0.3;
    }
    return tone;
  },

  ocean(u, v, n, aspect) {
    const horizon = 0.56;
    if (v < horizon) {
      const clouds = 0.12 * Math.max(0, n.fbm2(u * 3, v * 9, 4) - 0.45);
      return sky(v, horizon, 0.25, 0.85) + glow(u, v, 0.5, 0.47, 0.12, aspect) * 0.5 + clouds;
    }
    const d = (v - horizon) / (1 - horizon);
    const bands = Math.sin(34 / (d + 0.07) + n.noise1(u * (6 / (d + 0.12))) * 4);
    let tone = 0.55 - d * 0.42 + bands * 0.07;
    const width = 0.025 + 0.2 * d;
    const offset = Math.abs(u - 0.5);
    if (offset < width) tone += (1 - offset / width) * (bands > 0 ? 0.42 : 0.12);
    return tone;
  },

  forest(u, v, n, aspect) {
    let tone = sky(v, 0.55, 0.3, 0.92) + glow(u, v, 0.62, 0.36, 0.14, aspect) * 0.3;
    const hill = 0.5 - 0.07 * n.fbm1(u * 1.8 + 3, 4);
    if (v >= hill) tone = 0.62 - (v - hill) * 0.5;
    // Three rows of conifers, back to front: darker and taller as they come closer,
    // with a band of mist at the foot of each row.
    for (let layer = 0; layer < 3; layer += 1) {
      const count = 16 + layer * 7;
      const base = 0.62 + layer * 0.13;
      const column = u * count + layer * 0.37;
      const index = Math.floor(column);
      const t = column - index;
      const tall = 0.1 + 0.1 * n.hash(index * 3.1 + layer * 101) + layer * 0.06;
      const spread = 0.5 + 0.35 * n.hash(index * 7.7 + layer * 13);
      const top = base - tall * Math.max(0, 1 - Math.abs(t - 0.5) / (spread * 0.5));
      const ground = base - 0.015 - 0.01 * n.noise1(u * 6 + layer * 5);
      if (v < top && v < ground) {
        tone += Math.max(0, 0.06 - (ground - v)) * 2;
        continue;
      }
      tone = 0.4 - layer * 0.15 - (v - base) * 0.2;
    }
    return tone;
  },

  sunrise(u, v, n, aspect) {
    const horizon = 0.68;
    const sunX = 0.5;
    const sunY = 0.6;
    const dx = (u - sunX) * aspect;
    const dy = v - sunY;
    const r = Math.hypot(dx, dy);
    let tone = sky(v, horizon, 0.12, 0.8);
    tone += Math.exp(-(r * r) / 0.05) * 0.35;
    if (r < 0.11) tone = 0.98;
    // Thin lit cloud bands, brighter toward the horizon.
    const streak = Math.max(0, n.fbm2(u * 2.5, v * 20, 4) - 0.52);
    if (v < horizon) tone += streak * 0.9 * (v / horizon);
    const hills = horizon - 0.04 * n.fbm1(u * 2.5 + 9, 4);
    if (v >= hills) {
      const d = (v - hills) / (1 - hills);
      const offset = Math.abs(u - sunX);
      const width = 0.04 + 0.18 * d;
      tone = 0.2 - d * 0.12 + (offset < width ? (1 - offset / width) * 0.45 * (0.6 + 0.4 * Math.sin(d * 80)) : 0);
    }
    return tone;
  },
};

function duneRidge(x: number, layer: number, n: Noise): number {
  const base = 0.5 + layer * 0.12;
  const freq = 4 + layer * 2.2;
  const wobble = 0.8 * n.fbm1(x * 1.5 + layer * 9.7, 3);
  const crest = 0.5 + 0.5 * Math.sin(x * freq + layer * 2.1 + wobble * 3);
  return base - (0.07 - layer * 0.008) * crest * crest;
}

/** Dark at the top, light toward the horizon. */
function sky(v: number, horizon: number, top: number, bottom: number): number {
  const t = clamp01(v / horizon);
  return top + (bottom - top) * t * t;
}

/** A soft round glow (the sun) at (cx, cy); aspect keeps it circular. */
function glow(u: number, v: number, cx: number, cy: number, size: number, aspect: number): number {
  const dx = (u - cx) * aspect;
  const dy = v - cy;
  return Math.exp(-(dx * dx + dy * dy) / (size * size));
}

interface Noise {
  hash: (n: number) => number;
  noise1: (x: number) => number;
  noise2: (x: number, y: number) => number;
  fbm1: (x: number, octaves: number) => number;
  fbm2: (x: number, y: number, octaves: number) => number;
  /** Sharp-crested noise for mountain ridges, 0 … 1. */
  ridged: (x: number, octaves: number) => number;
}

function makeNoise(seed: number): Noise {
  const s = (seed * 9301 + 49297) % 233280;
  const hash = (n: number) => {
    const value = Math.sin(n * 127.1 + s * 311.7) * 43758.5453;
    return value - Math.floor(value);
  };
  const hash2 = (x: number, y: number) => hash(x * 157.31 + y * 113.97);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const noise1 = (x: number) => {
    const i = Math.floor(x);
    const f = smooth(x - i);
    return hash(i) * (1 - f) + hash(i + 1) * f;
  };
  const noise2 = (x: number, y: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = hash2(ix, iy);
    const b = hash2(ix + 1, iy);
    const c = hash2(ix, iy + 1);
    const d = hash2(ix + 1, iy + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  const fbm1 = (x: number, octaves: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let o = 0; o < octaves; o += 1) {
      sum += amp * noise1(x * 2 ** o + o * 17.7);
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
  const fbm2 = (x: number, y: number, octaves: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let o = 0; o < octaves; o += 1) {
      sum += amp * noise2(x * 2 ** o + o * 17.7, y * 2 ** o - o * 9.1);
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
  const ridged = (x: number, octaves: number) => {
    let sum = 0;
    let amp = 0.5;
    let norm = 0;
    for (let o = 0; o < octaves; o += 1) {
      const n = 1 - Math.abs(noise1(x * 2 ** o + o * 31.3) * 2 - 1);
      sum += amp * n * n;
      norm += amp;
      amp *= 0.5;
    }
    return sum / norm;
  };
  return { hash, noise1, noise2, fbm1, fbm2, ridged };
}
