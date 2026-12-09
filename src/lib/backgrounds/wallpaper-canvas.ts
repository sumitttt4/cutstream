/**
 * Browser glue for export wallpapers: paints a BackgroundChoice onto a canvas
 * at export size (nearest-neighbour, so the dither stays crisp), dithers
 * uploads, and composites one recording frame onto the wallpaper.
 */

import { ditherColors } from "@/lib/backgrounds/dither";
import { ditherLook, ditherSize, lookKey, renderDitherLook } from "@/lib/backgrounds/dither-styles";
import { libraryImage, libraryImageSrc, libraryThumbSrc } from "@/lib/backgrounds/image-library";
import { renderScene } from "@/lib/backgrounds/scenes";
import { renderGeneratedArt, renderShaderScene } from "@/lib/backgrounds/shader-render";
import type { BackgroundChoice } from "@/lib/backgrounds/types";
import {
  CHROME_BAR_COLOR,
  CHROME_DOT_COLORS,
  WATERMARK_TEXT,
  chromeDots,
  cornerRadius,
  tiltIsFlat,
  tiltStrips,
  wallpaperRenderSize,
  watermarkLayout,
  type Card,
  type FrameStyle,
  type Rect,
  type Tilt,
} from "@/lib/export/frame-layout";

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

export function context2d(canvas: AnyCanvas, alpha = false): AnyContext {
  const ctx = canvas.getContext("2d", { alpha }) as AnyContext | null;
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

  if (choice.kind === "image") {
    if (!libraryImage(choice.image)) return null;
    ctx.imageSmoothingEnabled = choice.finish === "photo";
    ctx.imageSmoothingQuality = "high";
    const image = await loadBitmap(await libraryImageUrl(choice.image, choice.finish, choice.seed));
    try {
      drawCover(ctx, image, width, height);
    } finally {
      image.close();
    }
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

const ditheredLibrary = new Map<string, Promise<string>>();

/**
 * A library image's URL: the bundled JPEG for a photo, or a PNG data URL of
 * it in its dither look (from the id, or the shuffle seed), made once and cached.
 */
export function libraryImageUrl(id: string, finish: "dither" | "photo", seed?: number): Promise<string> {
  const src = libraryImageSrc(id);
  if (finish === "photo") return Promise.resolve(src);
  return ditheredUrl(src, id, seed, (maxSide) => maxSide);
}

/** A swatch-sized dithered thumbnail in the same look as the full image. */
export function libraryThumbUrl(id: string, seed?: number): Promise<string> {
  return ditheredUrl(libraryThumbSrc(id), id, seed, (maxSide) => Math.max(64, Math.round(maxSide / 4)));
}

function ditheredUrl(src: string, id: string, seed: number | undefined, side: (maxSide: number) => number) {
  const look = ditherLook(id, seed);
  const key = `${src}|${lookKey(look)}`;
  let pending = ditheredLibrary.get(key);
  if (!pending) {
    pending = (async () => {
      const response = await fetch(src);
      if (!response.ok) throw new Error(`Could not load ${src}`);
      const bitmap = await createImageBitmap(await response.blob());
      try {
        const size = ditherSize(bitmap.width, bitmap.height, side(look.style.maxSide));
        const canvas = document.createElement("canvas");
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) throw new Error("Could not read the image.");
        ctx.drawImage(bitmap, 0, 0, size.width, size.height);
        const source = ctx.getImageData(0, 0, size.width, size.height);
        const pixels = renderDitherLook(source.data, size.width, size.height, look);
        ctx.putImageData(new ImageData(pixels, size.width, size.height), 0, 0);
        return canvas.toDataURL("image/png");
      } finally {
        bitmap.close();
      }
    })();
    pending.catch(() => ditheredLibrary.delete(key));
    ditheredLibrary.set(key, pending);
  }
  return pending;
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

/** Everything composeFrame needs besides the recording itself. */
export interface FrameDraw {
  wallpaper: AnyCanvas | null;
  /** The card (bar + recording) and where the recording sits in it. */
  layout: Card;
  style: FrameStyle;
  /** Tilt for this frame; flat or null draws the card straight. */
  tilt: Tilt | null;
  /** Transparent canvas at the card's size, needed to draw a tilted card. */
  cardCanvas: AnyCanvas | null;
  /** Draw the free plan's corner pill. */
  watermark: boolean;
  /** Font family for the pill. */
  font: string;
}

/**
 * Draws one frame: wallpaper (or black), then the card (optional window bar
 * and the recording) clipped to rounded corners, tilted when asked, then the
 * watermark pill on top.
 */
export function composeFrame(
  ctx: AnyContext,
  frame: FrameDraw,
  drawRecording: (ctx: AnyContext, rect: Rect) => void,
): void {
  if (frame.wallpaper) ctx.drawImage(frame.wallpaper, 0, 0);
  else {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  const { card, content, bar } = frame.layout;
  const radius = cornerRadius(card, frame.style.radius);
  if (frame.tilt && frame.cardCanvas && !tiltIsFlat(frame.tilt)) {
    // Draw the card flat into its own canvas, then warp it onto the frame.
    const cardCtx = context2d(frame.cardCanvas, true);
    cardCtx.setTransform(1, 0, 0, 1, 0, 0);
    cardCtx.clearRect(0, 0, card.width, card.height);
    const local = (rect: Rect): Rect => ({ ...rect, x: rect.x - card.x, y: rect.y - card.y });
    drawCard(cardCtx, local(card), bar ? local(bar) : null, local(content), radius, drawRecording);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (const strip of tiltStrips(card, frame.tilt)) {
      const a = (strip.tr.x - strip.tl.x) / strip.sw;
      const b = (strip.tr.y - strip.tl.y) / strip.sw;
      const c = (strip.bl.x - strip.tl.x) / card.height;
      const d = (strip.bl.y - strip.tl.y) / card.height;
      ctx.setTransform(a, b, c, d, strip.tl.x - a * strip.sx, strip.tl.y - b * strip.sx);
      // Half a pixel of overlap hides seams between strips.
      const sw = Math.min(card.width - strip.sx, strip.sw + 0.5);
      ctx.drawImage(frame.cardCanvas, strip.sx, 0, sw, card.height, strip.sx, 0, sw, card.height);
    }
    ctx.restore();
  } else {
    drawCard(ctx, card, bar, content, radius, drawRecording);
  }
  if (frame.watermark) drawWatermark(ctx, frame.font);
}

function drawCard(
  ctx: AnyContext,
  card: Rect,
  bar: Rect | null,
  content: Rect,
  radius: number,
  drawRecording: (ctx: AnyContext, rect: Rect) => void,
): void {
  ctx.save();
  roundedPath(ctx, card, radius);
  ctx.clip();
  if (bar) {
    ctx.fillStyle = CHROME_BAR_COLOR;
    ctx.fillRect(bar.x, bar.y, bar.width, bar.height);
    chromeDots(bar).forEach((dot, i) => {
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
      ctx.fillStyle = CHROME_DOT_COLORS[i];
      ctx.fill();
    });
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(bar.x, bar.y + bar.height - 1, bar.width, 1);
  }
  drawRecording(ctx, content);
  ctx.restore();
}

/** The "Made with CutStream" pill in the bottom-right corner of the output. */
export function drawWatermark(ctx: AnyContext, font: string): void {
  const { width, height } = ctx.canvas;
  const pill = watermarkLayout(width, height);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = `600 ${pill.fontSize}px ${font}`;
  const textWidth = ctx.measureText(WATERMARK_TEXT).width;
  const pillWidth = Math.round(textWidth + pill.padX * 2);
  const x = width - pill.margin - pillWidth;
  const y = height - pill.margin - pill.height;
  ctx.beginPath();
  if ("roundRect" in ctx) ctx.roundRect(x, y, pillWidth, pill.height, pill.height / 2);
  else (ctx as CanvasRenderingContext2D).rect(x, y, pillWidth, pill.height);
  ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = Math.max(1, pill.height / 28);
  ctx.stroke();
  ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillText(WATERMARK_TEXT, x + pill.padX, y + pill.height / 2 + 0.5);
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
