/**
 * Shader backgrounds from Paper Shaders (paper.design, Apache-2.0): a curated
 * set of looks with CutStream's palette. Pure data — the uniforms each shader
 * takes, built from a seed so "Shuffle" gives a new, repeatable variation.
 * Rendering lives in shader-render.ts.
 */

export type ShaderSceneKind = "aurora" | "ember" | "silk" | "swirl" | "dither" | "rays" | "neuro" | "lines" | "glow";

export type ShaderProgram =
  | "meshGradient"
  | "grainGradient"
  | "warp"
  | "swirl"
  | "dithering"
  | "godRays"
  | "neuroNoise"
  | "waves"
  | "staticRadialGradient";

/** Uniform values before colour conversion: strings are colours, string[] colour lists. */
export type ShaderParamValue = number | string | string[];

export interface ShaderSceneSpec {
  kind: ShaderSceneKind;
  label: string;
  program: ShaderProgram;
  /** Needs Paper's noise texture bound as u_noiseTexture. */
  noise: boolean;
  /** Paper uniforms (without the u_ prefix), given a 0 … 1 variation from the seed. */
  params: (variation: number) => Record<string, ShaderParamValue>;
}

export const SHADER_SCENES: readonly ShaderSceneSpec[] = [
  {
    kind: "aurora",
    label: "Aurora",
    program: "meshGradient",
    noise: false,
    params: (v) => ({
      colors: ["#071234", "#4f6bff", "#2dd4bf", "#0b0b0c"],
      distortion: 0.7 + 0.25 * v,
      swirl: 0.1 + 0.3 * v,
      grainMixer: 0,
      grainOverlay: 0.12,
    }),
  },
  {
    kind: "ember",
    label: "Ember",
    program: "grainGradient",
    noise: true,
    params: (v) => ({
      colorBack: "#0d0705",
      colors: ["#ffc43d", "#ef6c3d", "#5a1d14"],
      softness: 0.7,
      intensity: 0.2,
      noise: 0.3,
      shape: v < 0.5 ? 1 : 7,
    }),
  },
  {
    kind: "silk",
    label: "Silk",
    program: "warp",
    noise: true,
    params: (v) => ({
      colors: ["#060b1c", "#2d45c8", "#8fa2ff", "#0b0b0c"],
      proportion: 0.45,
      softness: 1,
      shape: 0,
      shapeScale: 0.08 + 0.08 * v,
      distortion: 0.25,
      swirl: 0.8,
      swirlIterations: 10,
    }),
  },
  {
    kind: "swirl",
    label: "Swirl",
    program: "swirl",
    noise: false,
    params: (v) => ({
      colorBack: "#030405",
      colors: ["#2dd4bf", "#4f6bff", "#0a1a40"],
      bandCount: 3 + Math.round(v * 3),
      twist: 0.15 + 0.2 * v,
      center: 0.2,
      proportion: 0.5,
      softness: 0.4,
      noiseFrequency: 0.4,
      noise: 0.2,
    }),
  },
  {
    kind: "dither",
    label: "Dither",
    program: "dithering",
    noise: false,
    params: (v) => ({
      colorBack: "#0a1233",
      colorFront: "#6f86ff",
      shape: v < 0.34 ? 4 : v < 0.67 ? 5 : 7,
      type: 3,
      pxSize: 3,
    }),
  },
  {
    kind: "rays",
    label: "Rays",
    program: "godRays",
    noise: true,
    params: (v) => ({
      colorBack: "#000000",
      colorBloom: "#2b3f9e",
      colors: ["#8fa2ffaa", "#2dd4bf77", "#ffc43d55"],
      spotty: 0.3,
      midSize: 0.2,
      midIntensity: 0.4,
      density: 0.3 + 0.2 * v,
      intensity: 0.75,
      bloom: 0.4,
    }),
  },
  {
    kind: "neuro",
    label: "Neuro",
    program: "neuroNoise",
    noise: false,
    params: (v) => ({
      colorFront: "#dbe3ff",
      colorMid: "#4f6bff",
      colorBack: "#000000",
      brightness: 0.3 + 0.2 * v,
      contrast: 0.35,
    }),
  },
  {
    kind: "lines",
    label: "Lines",
    program: "waves",
    noise: false,
    params: (v) => ({
      colorFront: "#ffc43d",
      colorBack: "#0b0b0c",
      shape: 1 + v,
      frequency: 0.5,
      amplitude: 0.45,
      spacing: 1.1,
      proportion: 0.12,
      softness: 0,
    }),
  },
  {
    kind: "glow",
    label: "Glow",
    program: "staticRadialGradient",
    noise: false,
    params: (v) => ({
      colorBack: "#000000",
      colors: ["#4f6bff", "#2dd4bf", "#ffc43d"],
      radius: 0.8,
      focalDistance: 0.9,
      focalAngle: Math.round(v * 360),
      falloff: 0.25,
      mixing: 0.6,
      distortion: 0.1,
      distortionShift: 0,
      distortionFreq: 12,
      grainMixer: 0,
      grainOverlay: 0.1,
    }),
  },
];

export function shaderSceneSpec(kind: ShaderSceneKind): ShaderSceneSpec {
  const spec = SHADER_SCENES.find((scene) => scene.kind === kind);
  if (!spec) throw new Error(`Unknown shader scene: ${kind}`);
  return spec;
}

/** 0 … 1 variation from a seed (deterministic). */
export function seedVariation(seed: number): number {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Animation time to freeze the shader at, in ms, from a seed. */
export function seedFrame(seed: number): number {
  return Math.round(seedVariation(seed + 7) * 60_000);
}
