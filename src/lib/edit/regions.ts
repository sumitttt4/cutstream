/**
 * Frame edits that live on the take, not the timeline: a crop of the screen and
 * blurred areas (for emails, keys, faces). Pure geometry, shared by the review
 * preview, the region editor and both export paths. Rects are normalised 0 … 1
 * in the raw source frame; times are raw take seconds.
 */

import type { NormRect } from "@/lib/export/aspect";
import type { Rect } from "@/lib/export/frame-layout";
import type { SpeedSection } from "@/lib/edit/speed";

export interface BlurRegion {
  id: string;
  rect: NormRect;
  /** Raw seconds; null start/end = from the beginning / to the end of the take. */
  start: number | null;
  end: number | null;
}

export interface FrameEdits {
  /** Null = the whole screen. */
  crop: NormRect | null;
  blurs: BlurRegion[];
  /** Stretches that play faster in the export (see speed.ts). */
  speeds: SpeedSection[];
}

export const DEFAULT_FRAME_EDITS: FrameEdits = { crop: null, blurs: [], speeds: [] };

/** Smallest crop or blur side, as a fraction of the frame. */
export const MIN_REGION = 0.04;

export type Handle = "move" | "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

const clamp = (value: number, min: number, max: number) => (value < min ? min : value > max ? max : value);

/** Keeps a rect inside the frame and at least `min` on each side. */
export function clampRect(rect: NormRect, min = MIN_REGION): NormRect {
  const w = clamp(rect.w, min, 1);
  const h = clamp(rect.h, min, 1);
  return { x: clamp(rect.x, 0, 1 - w), y: clamp(rect.y, 0, 1 - h), w, h };
}

/**
 * Applies a drag (dx, dy, normalised) from a handle. Moving keeps the size;
 * an edge or corner moves only its own sides and never inverts the rect.
 */
export function dragRect(start: NormRect, handle: Handle, dx: number, dy: number, min = MIN_REGION): NormRect {
  if (handle === "move") {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
  }
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (handle.includes("w")) left = clamp(left + dx, 0, right - min);
  if (handle.includes("e")) right = clamp(right + dx, left + min, 1);
  if (handle.includes("n")) top = clamp(top + dy, 0, bottom - min);
  if (handle.includes("s")) bottom = clamp(bottom + dy, top + min, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/** True when the crop leaves the frame as it is. */
export function isFullFrame(rect: NormRect | null): boolean {
  return !rect || (rect.x < 0.001 && rect.y < 0.001 && rect.w > 0.999 && rect.h > 0.999);
}

/** Pixel size of the cropped source (what the export treats as the recording's shape). */
export function croppedSize(width: number, height: number, crop: NormRect | null): { width: number; height: number } {
  if (isFullFrame(crop) || !crop) return { width, height };
  return { width: width * crop.w, height: height * crop.h };
}

/**
 * The auto-zoom view placed inside the crop: the same zoom factor relative to
 * the cropped frame, centred on the same point as far as the crop allows.
 */
export function zoomInCrop(view: NormRect, crop: NormRect): NormRect {
  const w = view.w * crop.w;
  const h = view.h * crop.h;
  const cx = view.x + view.w / 2;
  const cy = view.y + view.h / 2;
  return {
    x: clamp(cx - w / 2, crop.x, crop.x + crop.w - w),
    y: clamp(cy - h / 2, crop.y, crop.y + crop.h - h),
    w,
    h,
  };
}

/** Whether a blur applies at raw time t. */
export function blurActive(region: BlurRegion, t: number): boolean {
  return (region.start === null || t >= region.start) && (region.end === null || t < region.end);
}

/**
 * Where a source-space region lands in the output: mapped through the view
 * shown in `rect`, clipped to it. Null when it is out of view.
 */
export function regionToOutput(region: NormRect, view: NormRect, rect: Rect): Rect | null {
  const sx = rect.width / view.w;
  const sy = rect.height / view.h;
  const left = Math.max(rect.x, rect.x + (region.x - view.x) * sx);
  const top = Math.max(rect.y, rect.y + (region.y - view.y) * sy);
  const right = Math.min(rect.x + rect.width, rect.x + (region.x + region.w - view.x) * sx);
  const bottom = Math.min(rect.y + rect.height, rect.y + (region.y + region.h - view.y) * sy);
  if (right - left < 0.5 || bottom - top < 0.5) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

export function newBlurRegion(id: string): BlurRegion {
  return { id, rect: { x: 0.35, y: 0.35, w: 0.3, h: 0.18 }, start: null, end: null };
}
