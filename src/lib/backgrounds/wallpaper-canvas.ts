/**
 * Browser glue for export wallpapers: paints a BackgroundChoice onto a canvas
 * at export size (nearest-neighbour, so the dither stays crisp), dithers
 * uploads, and composites one recording frame onto the wallpaper.
 */

import { ditherColors } from "@/lib/backgrounds/dither";
import { renderScene } from "@/lib/backgrounds/scenes";
import { renderGeneratedArt, renderShaderScene } from "@/lib/backgrounds/shader-render";
import type { BackgroundChoice } from "@/lib/backgrounds/types";
import { cornerRadius, wallpaperRenderSize, type FrameStyle, type Rect } from "@/lib/export/frame-layout";

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type AnyContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Longest side an upload is kept at after dithering (it is upscaled, pixelated, at export). */
const UPLOAD_MAX_SIDE = 480;

export function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function context2d(canvas: AnyCanvas): AnyContext {
  const ctx = canvas.getContext("2d", { alpha: false }) as AnyContext | null;
  if (!ctx) throw new Error("Could not create a 2D canvas.");
  return ctx;
}

/** The wallpaper at output size, or null for no background. */
export async function paintWallpaper(
  choice: BackgroundChoice,
  width: number,
  height: number,
): Promise<AnyCanvas | null> {
  if (choice.kind === "none") return null;
  const out = makeCanvas(width, height);
  const ctx = context2d(out);
  ctx.imageSmoothingEnabled = false;

  if (choice.kind === "scene") {
    const size = wallpaperRenderSize(width, height);
    const small = makeCanvas(size.width, size.height);
    const pixels = renderScene(choice.scene, size.width, size.height, choice.seed);
    context2d(small).putImageData(new ImageData(pixels, size.width, size.height), 0, 0);
    ctx.drawImage(small, 0, 0, size.width * size.scale, size.height * size.scale);
    return out;
  }

  if (choice.kind === "generated") {
    ctx.drawImage(await renderGeneratedArt(choice.seed, width, height), 0, 0, width, height);
    return out;
  }

  if (choice.kind === "shader") {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(await renderShaderScene(choice.shader, choice.seed, width, height), 0, 0, width, height);
    return out;
  }

  const image = await loadBitmap(choice.dataUrl);
  try {
    drawCover(ctx, image, width, height);
  } finally {
    image.close();
  }
  return out;
}

/** Bakes the drop shadow under the recording into the wallpaper, so frames only clip and draw. */
export function bakeShadow(wallpaper: AnyCanvas, rect: Rect, style: FrameStyle): void {
  if (!style.shadow) return;
  const ctx = context2d(wallpaper);
  const radius = cornerRadius(rect, style.radius);
  const size = Math.min(rect.width, rect.height);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = Math.round(size * 0.06);
  ctx.shadowOffsetY = Math.round(size * 0.02);
  ctx.fillStyle = "#000";
  roundedPath(ctx, rect, radius);
  ctx.fill();
  ctx.restore();
}

/** Draws one frame: wallpaper (or black), then the recording clipped to rounded corners. */
export function composeFrame(
  ctx: AnyContext,
  wallpaper: AnyCanvas | null,
  rect: Rect,
  style: FrameStyle,
  drawRecording: (ctx: AnyContext, rect: Rect) => void,
): void {
  if (wallpaper) ctx.drawImage(wallpaper, 0, 0);
  else {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  ctx.save();
  roundedPath(ctx, rect, cornerRadius(rect, style.radius));
  ctx.clip();
  drawRecording(ctx, rect);
  ctx.restore();
}

/** Downscales and dithers an uploaded image in its own colours; returns a PNG data URL. */
export async function ditherUpload(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, UPLOAD_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("Could not read the image.");
    ctx.drawImage(bitmap, 0, 0, width, height);
    const source = ctx.getImageData(0, 0, width, height);
    ctx.putImageData(new ImageData(ditherColors(source.data, width, height, 4), width, height), 0, 0);
    return canvas.toDataURL("image/png");
  } finally {
    bitmap.close();
  }
}

/** Small scene preview as a data URL (swatches and the review preview). */
export function sceneDataUrl(
  choice: Extract<BackgroundChoice, { kind: "scene" }>,
  width: number,
  height: number,
): string {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";
  ctx.putImageData(new ImageData(renderScene(choice.scene, width, height, choice.seed), width, height), 0, 0);
  return canvas.toDataURL("image/png");
}

async function loadBitmap(dataUrl: string): Promise<ImageBitmap> {
  const blob = await (await fetch(dataUrl)).blob();
  return createImageBitmap(blob);
}

function drawCover(ctx: AnyContext, image: ImageBitmap, width: number, height: number): void {
  const scale = Math.max(width / image.width, height / image.height);
  const w = image.width * scale;
  const h = image.height * scale;
  ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
}

function roundedPath(ctx: AnyContext, rect: Rect, radius: number): void {
  ctx.beginPath();
  if ("roundRect" in ctx) ctx.roundRect(rect.x, rect.y, rect.width, rect.height, radius);
  else (ctx as CanvasRenderingContext2D).rect(rect.x, rect.y, rect.width, rect.height);
}
