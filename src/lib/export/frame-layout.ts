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
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export const FRAME_LIMITS = { padding: [0, 0.2], radius: [0, 0.1] } as const;
export const DEFAULT_FRAME: FrameStyle = { padding: 0.08, radius: 0.025, shadow: true };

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

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
