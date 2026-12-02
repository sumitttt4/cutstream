/**
 * The landing hero's "living waveform": audio ribbons flow across the screen;
 * every few seconds a quiet stretch flattens, amber snip marks flash at its
 * edges, and the wave pinches the gap closed, which is what CutStream does to a take.
 *
 * Pure: the snip schedule, render sizing and GLSL source. The WebGL plumbing
 * lives in `src/components/landing/waveform-shader.tsx`.
 */

/** Seconds per snip cycle. */
export const SNIP_PERIOD = 4.6;

export interface SnipState {
  /** Window centre, 0–1 across the canvas. */
  center: number;
  /** Full width of the silent window when it forms. */
  width: number;
  /** Current width of the flat gap (shrinks to 0 as the wave closes it). */
  gap: number;
  /** 0 = wave as normal, 1 = flat inside the gap. */
  quiet: number;
  /** 0–1 brightness of the amber snip marks. */
  flash: number;
  /** How far each side has been pulled toward the centre (relaxes back to 0). */
  pinch: number;
}

const ease = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};

/** Deterministic 0–1 per cycle, so every cycle snips in a different place. */
function cycleRandom(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Snip state at time `t` seconds. Continuous within and across cycles. */
export function snipAt(t: number): SnipState {
  const time = Math.max(0, t);
  const n = Math.floor(time / SNIP_PERIOD);
  const u = time - n * SNIP_PERIOD;
  const center = 0.3 + 0.4 * cycleRandom(n);
  const width = 0.12 + 0.06 * cycleRandom(n + 7);
  const state: SnipState = { center, width, gap: width, quiet: 0, flash: 0, pinch: 0 };

  if (u < 1.1) return state; // speaking
  if (u < 1.8) return { ...state, quiet: ease((u - 1.1) / 0.7) }; // a pause forms
  if (u < 2.2) return { ...state, quiet: 1, flash: 1 - (u - 1.8) / 0.4 }; // snip
  if (u < 3.1) {
    const gap = width * (1 - ease((u - 2.2) / 0.9)); // the wave closes the gap
    return { ...state, quiet: 1, gap, pinch: (width - gap) / 2 };
  }
  if (u < 3.6) return { ...state, quiet: 1, gap: 0, pinch: width / 2 }; // jump cut holds
  return { ...state, quiet: 1, gap: 0, pinch: (width / 2) * (1 - ease((u - 3.6) / 1.0)) }; // relax
}

/**
 * Backing-store scale: device pixels capped at `maxDpr`, and the whole canvas
 * capped at `maxPixels`, so a 4K screen never costs more than a laptop.
 */
export function renderScale(cssWidth: number, cssHeight: number, dpr: number, maxDpr = 1.5, maxPixels = 2_000_000): number {
  const area = Math.max(1, cssWidth * cssHeight);
  const scale = Math.min(Math.max(0.5, dpr || 1), maxDpr);
  return Math.max(0.25, Math.min(scale, Math.sqrt(maxPixels / area)));
}

export const VERTEX_SHADER = /* glsl */ `#version 300 es
// One oversized triangle covering the viewport; no vertex buffers needed.
const vec2 P[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() { gl_Position = vec4(P[gl_VertexID], 0.0, 1.0); }
`;

export const FRAGMENT_SHADER = /* glsl */ `#version 300 es
precision highp float;

uniform vec2 u_res;       // backing-store size in px
uniform float u_time;     // seconds
uniform vec4 u_snip;      // center, gap, quiet, flash
uniform float u_pinch;    // pull toward the cut
uniform float u_baseline; // 0-1 height of the wave's centre line
uniform float u_energy;   // 1 hero, lower for calm variants
out vec4 outColor;

const vec3 SKY = vec3(0.376, 0.647, 0.980);   // #60A5FA
const vec3 TEAL = vec3(0.176, 0.831, 0.749);  // #2DD4BF
const vec3 AMBER = vec3(1.0, 0.769, 0.239);   // #FFC43D

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// A speech-like signal: a carrier plus harmonics under a syllable envelope.
float voice(float s, float t, float k) {
  float carrier = sin(s * 9.0 * k + t * 1.6) * 0.55 + sin(s * 17.0 * k - t * 2.1) * 0.25 + sin(s * 4.0 + t * 0.7 + k) * 0.35;
  float syllables = 0.45 + 0.55 * pow(abs(sin(s * 3.3 - t * 0.35 + k * 0.6)), 1.4);
  return carrier * syllables;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float aspect = u_res.x / u_res.y;
  float x = uv.x;
  float y = (uv.y - u_baseline) * 2.2;

  float center = u_snip.x;
  float gap = u_snip.y;
  float quiet = u_snip.z;
  float flash = u_snip.w;
  float d = x - center;

  // The jump cut: content on both sides is pulled toward the centre, fading with distance.
  float pull = sign(d) * u_pinch * exp(-abs(d) / 0.22);
  float s = x + pull + u_time * 0.045;

  // Flat inside the snipped window.
  float inGap = 1.0 - smoothstep(gap * 0.5 - 0.004, gap * 0.5 + 0.004, abs(d));
  float env = 1.0 - quiet * inGap;
  // Fade the ribbons in from the left and out to the right edge.
  float edges = smoothstep(0.0, 0.08, x) * smoothstep(1.0, 0.92, x);

  vec3 color = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float k = 1.0 + fi * 0.21;
    float amp = (0.36 - fi * 0.05) * env * u_energy;
    float yi = amp * voice(s + fi * 0.07, u_time + fi * 0.4, k);
    float dist = abs(y - yi);
    float core = smoothstep(0.012 + fi * 0.002, 0.0, dist);
    float glow = exp(-dist * (26.0 - fi * 3.0)) * 0.55;
    vec3 ribbon = mix(SKY, TEAL, clamp(x * 1.1 - 0.05 + fi * 0.06, 0.0, 1.0));
    ribbon = mix(ribbon, AMBER, smoothstep(0.17, 0.3, abs(yi)));  // loud peaks turn amber
    color += ribbon * (core * 0.9 + glow) * (1.0 - fi * 0.13);
  }
  color *= edges;

  // Amber snip marks at the window's edges.
  float edgeDist = abs(abs(d) - gap * 0.5) * aspect;
  // Only through the waveband, never up into the headline.
  float marks = exp(-edgeDist * 900.0) * flash * smoothstep(0.5, 0.15, abs(y));
  color += AMBER * marks * 1.4;
  // A faint flat baseline through the silence.
  color += TEAL * 0.35 * inGap * quiet * exp(-abs(y) * 160.0) * edges;

  // Film grain, very light.
  color += (hash(gl_FragCoord.xy + fract(u_time) * 97.0) - 0.5) * 0.035;
  outColor = vec4(max(color, 0.0), 1.0);
}
`;
