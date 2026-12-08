/**
 * Auto-zoom: turns clicks and typing from the pointer track into zoom segments,
 * and answers "how zoomed in, and where, at time t". Pure and deterministic, so
 * the review preview and both export paths render the exact same camera.
 */

import { POINTER_KIND, type PointerSample } from "@/lib/zoom/pointer-track";

export interface ZoomKeyframe {
  t: number;
  x: number;
  y: number;
}

export interface ZoomSegment {
  id: string;
  start: number;
  end: number;
  /** Focus points the camera pans between while zoomed in. */
  focus: ZoomKeyframe[];
}

export interface ZoomSettings {
  enabled: boolean;
  /** Magnification while zoomed in. */
  scale: number;
  /** Draw a smoothed cursor and click ripples over the recording. */
  cursor: boolean;
  /** Segments the user removed. */
  disabledIds: string[];
  /** Show keyboard shortcuts (combos only) over the recording. Absent = on. */
  keystrokes?: boolean;
}

export const DEFAULT_ZOOM: ZoomSettings = {
  enabled: true,
  scale: 1.8,
  cursor: true,
  disabledIds: [],
  keystrokes: true,
};
export const ZOOM_SCALE_LIMITS = [1.2, 3] as const;

/** Activity closer together than this stays in one zoom. */
const MERGE_GAP_SEC = 2.5;
/** Zoom starts this long before the first click … */
const LEAD_SEC = 0.5;
/** … and holds this long after the last one. */
const HOLD_SEC = 1.6;
const MIN_SEGMENT_SEC = 1.4;
/** Time to ease in and out of a zoom. */
export const RAMP_SEC = 0.55;
/** Time the camera takes to pan to the next focus point. */
const PAN_SEC = 0.6;

export interface CameraState {
  /** 1 = full frame. */
  scale: number;
  /** Focus centre, 0 … 1 of the frame. */
  cx: number;
  cy: number;
}

const FULL: CameraState = { scale: 1, cx: 0.5, cy: 0.5 };

export function planZooms(samples: readonly PointerSample[], durationSec: number): ZoomSegment[] {
  const activity = samples.filter((s) => s.kind === POINTER_KIND.down || s.kind === POINTER_KIND.key);
  const clusters: PointerSample[][] = [];
  for (const sample of activity) {
    const current = clusters[clusters.length - 1];
    const last = current?.[current.length - 1];
    if (current && last && sample.t - last.t <= MERGE_GAP_SEC) current.push(sample);
    else clusters.push([sample]);
  }

  const segments: ZoomSegment[] = [];
  for (const cluster of clusters) {
    const first = cluster[0];
    const last = cluster[cluster.length - 1];
    let start = Math.max(0, first.t - LEAD_SEC);
    let end = Math.min(durationSec, last.t + HOLD_SEC);
    if (end - start < MIN_SEGMENT_SEC) {
      // Too short to read: grow around the activity, pushing off the take's edges.
      const mid = (start + end) / 2;
      start = Math.max(0, Math.min(mid - MIN_SEGMENT_SEC / 2, durationSec - MIN_SEGMENT_SEC));
      end = Math.min(durationSec, start + MIN_SEGMENT_SEC);
    }
    if (end - start < RAMP_SEC * 2) continue;
    const focus = dedupeFocus(cluster.map((s) => ({ t: s.t, x: s.x, y: s.y })));
    const previous = segments[segments.length - 1];
    if (previous && start <= previous.end) {
      previous.end = Math.max(previous.end, end);
      previous.focus.push(...focus);
    } else {
      segments.push({ id: "", start, end, focus });
    }
  }
  return segments.map((segment) => ({ ...segment, id: `zoom:${Math.round(segment.start * 10)}` }));
}

/** Typing produces many nearby points: keep one per spot so the camera doesn't jitter. */
function dedupeFocus(points: ZoomKeyframe[]): ZoomKeyframe[] {
  const out: ZoomKeyframe[] = [];
  for (const point of points) {
    const last = out[out.length - 1];
    if (last && Math.hypot(point.x - last.x, point.y - last.y) < 0.06) continue;
    out.push(point);
  }
  return out;
}

export function activeSegments(segments: readonly ZoomSegment[], settings: ZoomSettings): ZoomSegment[] {
  if (!settings.enabled) return [];
  const disabled = new Set(settings.disabledIds);
  return segments.filter((segment) => !disabled.has(segment.id));
}

/** Camera at raw time t. */
export function cameraAt(segments: readonly ZoomSegment[], t: number, scale: number): CameraState {
  const segment = segments.find((s) => t >= s.start && t <= s.end);
  if (!segment) return FULL;
  const ramp = Math.min(RAMP_SEC, (segment.end - segment.start) / 2);
  const inProgress = ease((t - segment.start) / ramp);
  const outProgress = ease((segment.end - t) / ramp);
  const amount = Math.min(inProgress, outProgress);
  const focus = focusAt(segment.focus, t);
  // Pan from the frame centre toward the focus as the zoom comes in.
  return {
    scale: 1 + (clampScale(scale) - 1) * amount,
    cx: 0.5 + (focus.x - 0.5) * amount,
    cy: 0.5 + (focus.y - 0.5) * amount,
  };
}

function focusAt(focus: readonly ZoomKeyframe[], t: number): { x: number; y: number } {
  if (focus.length === 0) return { x: 0.5, y: 0.5 };
  let current = focus[0];
  for (let i = 1; i < focus.length; i += 1) {
    const next = focus[i];
    const panStart = next.t - PAN_SEC;
    if (t < panStart) break;
    if (t < next.t) {
      const k = ease((t - panStart) / PAN_SEC);
      return { x: current.x + (next.x - current.x) * k, y: current.y + (next.y - current.y) * k };
    }
    current = next;
  }
  return { x: current.x, y: current.y };
}

/**
 * Source rectangle (in frame pixels) to draw for a camera state: the zoomed
 * window, kept inside the frame so edges never show blank space.
 */
export function viewRect(
  camera: CameraState,
  width: number,
  height: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(1, camera.scale);
  const sw = width / scale;
  const sh = height / scale;
  const sx = clamp(camera.cx * width - sw / 2, 0, width - sw);
  const sy = clamp(camera.cy * height - sh / 2, 0, height - sh);
  return { sx, sy, sw, sh };
}

export function clampScale(scale: number): number {
  return clamp(Number.isFinite(scale) ? scale : DEFAULT_ZOOM.scale, ZOOM_SCALE_LIMITS[0], ZOOM_SCALE_LIMITS[1]);
}

/** Strong ease-in-out (cubic), clamped to 0 … 1. */
function ease(x: number): number {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
}

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
