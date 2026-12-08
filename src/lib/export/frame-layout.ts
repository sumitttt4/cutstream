/**
 * Framing for exports with a background: where the recording sits on the
 * wallpaper. Pure geometry, shared by the export and the review preview.
 */

export interface FrameStyle {
  /** Gap around the recording, as a fraction of the output's shorter side (0 … 0.2). */
  padding: number;
  /** Corner radius, as a fraction of the recording's shorter side (0 … 0.1). */
  radius: number;
  /** Soft drop shadow under the recording. */
  shadow: boolean;
  /** A macOS-style window bar (three dots) above the recording. */
  chrome: boolean;
  /** Pro: perspective tilt toward the zoom target while auto-zoom is in. */
  tilt: boolean;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FRAME_LIMITS = { padding: [0, 0.2], radius: [0, 0.1] } as const;
export const DEFAULT_FRAME: FrameStyle = { padding: 0.08, radius: 0.025, shadow: true, chrome: false, tilt: false };

/**
 * Fits the source (contain, centred) inside the output minus padding on every
 * side. Whole pixels, never smaller than 2×2.
 */
export function framedRect(
  outWidth: number,
  outHeight: number,
  srcWidth: number,
  srcHeight: number,
  padding: number,
): Rect {
  const pad = Math.round(
    Math.min(outWidth, outHeight) * clamp(padding, FRAME_LIMITS.padding[0], FRAME_LIMITS.padding[1]),
  );
  const boxW = Math.max(2, outWidth - pad * 2);
  const boxH = Math.max(2, outHeight - pad * 2);
  const aspect = srcWidth > 0 && srcHeight > 0 ? srcWidth / srcHeight : boxW / boxH;
  let width = boxW;
  let height = width / aspect;
  if (height > boxH) {
    height = boxH;
    width = height * aspect;
  }
  width = Math.max(2, Math.round(width));
  height = Math.max(2, Math.round(height));
  return { x: Math.round((outWidth - width) / 2), y: Math.round((outHeight - height) / 2), width, height };
}

/** Corner radius in pixels for a framed rect. */
export function cornerRadius(rect: Rect, radius: number): number {
  return Math.round(Math.min(rect.width, rect.height) * clamp(radius, FRAME_LIMITS.radius[0], FRAME_LIMITS.radius[1]));
}

/**
 * Size to render the wallpaper at before nearest-neighbour upscaling, so the
 * dither pattern stays visible (chunky pixels) at any export size.
 */
export function wallpaperRenderSize(
  outWidth: number,
  outHeight: number,
  targetHeight = 270,
): { width: number; height: number; scale: number } {
  const scale = Math.max(1, Math.round(outHeight / targetHeight));
  return { width: Math.max(1, Math.ceil(outWidth / scale)), height: Math.max(1, Math.ceil(outHeight / scale)), scale };
}

/** Window bar height as a fraction of the card's width. */
export const CHROME_BAR_RATIO = 0.032;

export interface Card {
  /** The whole card: window bar (if any) plus the recording, rounded together. */
  card: Rect;
  /** Where the recording goes inside the card (absolute coordinates). */
  content: Rect;
  /** The window bar, or null without chrome. */
  bar: Rect | null;
}

/**
 * The framed card: like framedRect, but a window bar sits on top of the
 * recording, so the card is that much taller and the recording keeps its shape.
 */
export function framedCard(
  outWidth: number,
  outHeight: number,
  srcWidth: number,
  srcHeight: number,
  padding: number,
  chrome: boolean,
): Card {
  if (!chrome) {
    const card = framedRect(outWidth, outHeight, srcWidth, srcHeight, padding);
    return { card, content: card, bar: null };
  }
  const aspect = srcWidth > 0 && srcHeight > 0 ? srcWidth / srcHeight : 16 / 9;
  // Card height per unit width: the recording's (1 / aspect) plus the bar's.
  const card = framedRect(outWidth, outHeight, 1000, 1000 * (1 / aspect + CHROME_BAR_RATIO), padding);
  const barHeight = Math.max(1, Math.min(card.height - 2, Math.round(card.width * CHROME_BAR_RATIO)));
  return {
    card,
    bar: { x: card.x, y: card.y, width: card.width, height: barHeight },
    content: { x: card.x, y: card.y + barHeight, width: card.width, height: card.height - barHeight },
  };
}

/** The three window dots: centres and radius, left-aligned in the bar. */
export function chromeDots(bar: Rect): Array<{ x: number; y: number; r: number }> {
  const r = Math.max(1, bar.height * 0.18);
  const gap = r * 3.2;
  const left = bar.x + bar.height * 0.6;
  return [0, 1, 2].map((i) => ({ x: left + i * gap, y: bar.y + bar.height / 2, r }));
}

export const CHROME_DOT_COLORS = ["#FF5F57", "#FEBC2E", "#28C840"] as const;
export const CHROME_BAR_COLOR = "#1A1A1A";

export interface Tilt {
  /** Degrees, CSS rotateX convention: positive brings the bottom edge toward the viewer. */
  rx: number;
  /** Degrees, CSS rotateY convention: positive sends the right edge away from the viewer. */
  ry: number;
}

/** Largest tilt in degrees at full zoom with the target at an edge. */
export const MAX_TILT_DEG = 8;
/** Zoom scale at which the tilt reaches full strength. */
const FULL_TILT_SCALE = 1.6;
/** Perspective distance as a multiple of the card's width. */
export const TILT_PERSPECTIVE = 2.4;

/**
 * Tilt for a zoom camera (scale, and focus cx, cy in 0…1): none when not
 * zoomed, growing with the zoom, the side holding the target turned toward
 * the viewer.
 */
export function tiltAngles(camera: { scale: number; cx: number; cy: number } | null): Tilt {
  if (!camera || !(camera.scale > 1.0005)) return { rx: 0, ry: 0 };
  const strength = clamp((camera.scale - 1) / (FULL_TILT_SCALE - 1), 0, 1);
  const dx = clamp((camera.cx - 0.5) * 2, -1, 1);
  const dy = clamp((camera.cy - 0.5) * 2, -1, 1);
  return { rx: round2(MAX_TILT_DEG * strength * dy), ry: round2(-MAX_TILT_DEG * strength * dx) };
}

export function tiltIsFlat(tilt: Tilt): boolean {
  return Math.abs(tilt.rx) < 0.01 && Math.abs(tilt.ry) < 0.01;
}

/**
 * Where a point of the card lands after `perspective(d) rotateX(rx) rotateY(ry)`
 * about the card's centre, as CSS does it (so the preview and the export agree).
 */
export function projectTilt(card: Rect, tilt: Tilt, x: number, y: number): { x: number; y: number } {
  const cx = card.x + card.width / 2;
  const cy = card.y + card.height / 2;
  const d = card.width * TILT_PERSPECTIVE;
  const a = (tilt.rx * Math.PI) / 180;
  const b = (tilt.ry * Math.PI) / 180;
  const X = x - cx;
  const Y = y - cy;
  // rotateY, then rotateX (CSS applies the right-most transform first).
  const x1 = X * Math.cos(b);
  const z1 = -X * Math.sin(b);
  const y2 = Y * Math.cos(a) - z1 * Math.sin(a);
  const z2 = Y * Math.sin(a) + z1 * Math.cos(a);
  const s = d / Math.max(1e-6, d - z2);
  return { x: cx + x1 * s, y: cy + y2 * s };
}

/**
 * Vertical strips that approximate the tilted card with affine draws: each
 * maps source columns [sx, sx + sw) of the card to the parallelogram given by
 * its projected top-left, top-right and bottom-left corners.
 */
export function tiltStrips(
  card: Rect,
  tilt: Tilt,
  count = 48,
): Array<{
  sx: number;
  sw: number;
  tl: { x: number; y: number };
  tr: { x: number; y: number };
  bl: { x: number; y: number };
}> {
  const strips = [];
  const n = Math.max(1, Math.round(count));
  for (let i = 0; i < n; i++) {
    const x0 = card.x + (card.width * i) / n;
    const x1 = card.x + (card.width * (i + 1)) / n;
    strips.push({
      sx: x0 - card.x,
      sw: x1 - x0,
      tl: projectTilt(card, tilt, x0, card.y),
      tr: projectTilt(card, tilt, x1, card.y),
      bl: projectTilt(card, tilt, x0, card.y + card.height),
    });
  }
  return strips;
}

/** The free plan's "Made with CutStream" pill: bottom-right, sized to the output. */
export const WATERMARK_TEXT = "Made with CutStream";

export function watermarkLayout(
  outWidth: number,
  outHeight: number,
): {
  height: number;
  margin: number;
  fontSize: number;
  padX: number;
} {
  const short = Math.max(2, Math.min(outWidth, outHeight));
  const height = Math.max(14, Math.round(short * 0.042));
  return {
    height,
    margin: Math.max(6, Math.round(short * 0.03)),
    fontSize: Math.max(8, Math.round(height * 0.5)),
    padX: Math.round(height * 0.55),
  };
}

function round2(value: number): number {
  return Math.round(value * 100) / 100 || 0;
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
