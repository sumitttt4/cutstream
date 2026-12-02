/**
 * Renders a Paper shader background to a still canvas of any size. It mounts
 * Paper's own ShaderMount on a hidden element at that size, waits for the first
 * frame, copies it, and disposes the WebGL context again.
 */

import {
  ShaderMount,
  defaultObjectSizing,
  ditheringFragmentShader,
  getShaderColorFromString,
  getShaderNoiseTexture,
  godRaysFragmentShader,
  grainGradientFragmentShader,
  meshGradientFragmentShader,
  neuroNoiseFragmentShader,
  ShaderFitOptions,
  staticRadialGradientFragmentShader,
  swirlFragmentShader,
  warpFragmentShader,
  wavesFragmentShader,
} from "@paper-design/shaders";
import { ditherTones, hexToRgb } from "@/lib/backgrounds/dither";
import { generateArt } from "@/lib/backgrounds/generative";
import {
  seedFrame,
  seedVariation,
  shaderSceneSpec,
  type ShaderParamValue,
  type ShaderProgram,
  type ShaderSceneKind,
} from "@/lib/backgrounds/shader-scenes";

const FRAGMENT: Record<ShaderProgram, string> = {
  meshGradient: meshGradientFragmentShader,
  grainGradient: grainGradientFragmentShader,
  warp: warpFragmentShader,
  swirl: swirlFragmentShader,
  dithering: ditheringFragmentShader,
  godRays: godRaysFragmentShader,
  neuroNoise: neuroNoiseFragmentShader,
  waves: wavesFragmentShader,
  staticRadialGradient: staticRadialGradientFragmentShader,
};

let noiseTexture: Promise<HTMLImageElement> | null = null;
function loadNoise(): Promise<HTMLImageElement> {
  noiseTexture ??= (async () => {
    const image = getShaderNoiseTexture();
    if (!image) throw new Error("Shader textures need a browser.");
    await image.decode();
    return image;
  })();
  return noiseTexture;
}

function toUniforms(params: Record<string, ShaderParamValue>): Record<string, unknown> {
  const uniforms: Record<string, unknown> = {
    u_fit: ShaderFitOptions.cover,
    u_scale: defaultObjectSizing.scale,
    u_rotation: defaultObjectSizing.rotation,
    u_originX: defaultObjectSizing.originX,
    u_originY: defaultObjectSizing.originY,
    u_offsetX: defaultObjectSizing.offsetX,
    u_offsetY: defaultObjectSizing.offsetY,
    u_worldWidth: defaultObjectSizing.worldWidth,
    u_worldHeight: defaultObjectSizing.worldHeight,
  };
  for (const [name, value] of Object.entries(params)) {
    if (Array.isArray(value)) {
      uniforms[`u_${name}`] = value.map((color) => getShaderColorFromString(color));
      uniforms[`u_${name}Count`] = value.length;
    } else if (typeof value === "string") {
      uniforms[`u_${name}`] = getShaderColorFromString(value);
    } else {
      uniforms[`u_${name}`] = value;
    }
  }
  return uniforms;
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Renders one still of a shader scene at exactly width × height pixels. */
export async function renderShaderScene(
  kind: ShaderSceneKind,
  seed: number,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  const spec = shaderSceneSpec(kind);
  return renderShaderProgram(
    spec.program,
    spec.noise,
    spec.params(seedVariation(seed)),
    seedFrame(seed),
    width,
    height,
  );
}

/** Renders any supported Paper shader with explicit params, frozen at `frameMs`. */
export async function renderShaderProgram(
  program: ShaderProgram,
  noise: boolean,
  params: Record<string, ShaderParamValue>,
  frameMs: number,
  width: number,
  height: number,
): Promise<HTMLCanvasElement> {
  const uniforms = toUniforms(params);
  if (noise) uniforms.u_noiseTexture = await loadNoise();

  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  Object.assign(host.style, {
    position: "fixed",
    left: "-100000px",
    top: "0",
    width: `${width / dpr}px`,
    height: `${height / dpr}px`,
    pointerEvents: "none",
  });
  document.body.appendChild(host);

  let mount: ShaderMount | null = null;
  try {
    mount = new ShaderMount(
      host,
      FRAGMENT[program],
      uniforms as ConstructorParameters<typeof ShaderMount>[2],
      { preserveDrawingBuffer: true, alpha: false, antialias: false },
      0,
      frameMs,
      1,
      width * height,
    );
    // Paper draws after its resize observer reports the size; wait for that first
    // real render (its timestamp), not just a sized canvas, or the copy is blank.
    const rendered = mount as unknown as { lastRenderTime: number };
    for (let i = 0; i < 60 && !(mount.canvasElement.width > 0 && rendered.lastRenderTime > 0); i += 1) {
      await nextFrame();
    }
    const out = document.createElement("canvas");
    out.width = width;
    out.height = height;
    const ctx = out.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Could not create a 2D canvas.");
    ctx.drawImage(mount.canvasElement, 0, 0, width, height);
    return out;
  } finally {
    mount?.dispose();
    host.remove();
  }
}

/** Small preview as a data URL (swatches and the review player). */
export async function shaderSceneDataUrl(
  kind: ShaderSceneKind,
  seed: number,
  width: number,
  height: number,
): Promise<string> {
  return (await renderShaderScene(kind, seed, width, height)).toDataURL("image/png");
}

/**
 * Generated art: the seed's shader and palette, then its finish. Dithered and
 * two-tone finishes render small and are dithered onto the palette with the
 * Bayer matrix, then scaled up with hard pixels.
 */
export async function renderGeneratedArt(seed: number, width: number, height: number): Promise<HTMLCanvasElement> {
  const art = generateArt(seed);
  const frame = seedFrame(seed);
  if (art.finish === "smooth") {
    const smooth = await renderShaderProgram(art.program, art.noise, art.params, frame, width, height);
    if (toneRange(smooth) >= 0.12) return smooth;
    // Nearly flat: dither it instead, which stretches the tones across the palette.
  }

  const scale = Math.max(1, Math.round((height / 270) * art.pixel));
  const smallW = Math.max(1, Math.ceil(width / scale));
  const smallH = Math.max(1, Math.ceil(height / scale));
  const source = await renderShaderProgram(art.program, art.noise, art.params, frame, smallW, smallH);
  const ctx = source.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Could not read the generated image.");
  const pixels = ctx.getImageData(0, 0, smallW, smallH).data;
  const tone = new Float32Array(smallW * smallH);
  let min = 1;
  let max = 0;
  for (let i = 0; i < tone.length; i += 1) {
    const value = (0.2126 * pixels[i * 4] + 0.7152 * pixels[i * 4 + 1] + 0.0722 * pixels[i * 4 + 2]) / 255;
    tone[i] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  // Stretch the tones so every image uses the whole palette.
  const span = Math.max(0.05, max - min);
  for (let i = 0; i < tone.length; i += 1) tone[i] = (tone[i] - min) / span;
  const palette = (art.finish === "duotone" ? [art.palette[0], art.palette[3]] : art.palette).map(hexToRgb);
  ctx.putImageData(new ImageData(ditherTones(tone, smallW, smallH, palette), smallW, smallH), 0, 0);

  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const outCtx = out.getContext("2d", { alpha: false });
  if (!outCtx) throw new Error("Could not create a 2D canvas.");
  outCtx.imageSmoothingEnabled = false;
  outCtx.drawImage(source, 0, 0, smallW * scale, smallH * scale);
  return out;
}

export async function generatedArtDataUrl(seed: number, width: number, height: number): Promise<string> {
  return (await renderGeneratedArt(seed, width, height)).toDataURL("image/png");
}

/** Luminance range (0 … 1) of a canvas, sampled small. */
function toneRange(canvas: HTMLCanvasElement): number {
  const probe = document.createElement("canvas");
  probe.width = 32;
  probe.height = 18;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return 1;
  ctx.drawImage(canvas, 0, 0, 32, 18);
  const data = ctx.getImageData(0, 0, 32, 18).data;
  let min = 1;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const value = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return max - min;
}
