/**
 * Everything needed to render auto-zoom for one take, derived from its
 * manifest, the user's zoom settings and whether the feature is allowed.
 * Used by the review preview and the exporter, so both agree.
 */

import { buildCursorPath, cursorAt, ripplesAt, type CursorPath } from "@/lib/zoom/cursor-path";
import { decodeSamples, decodeShortcuts, type PointerTrack } from "@/lib/zoom/pointer-track";
import type { ShortcutPress } from "@/lib/zoom/keystrokes";
import {
  activeSegments,
  cameraAt,
  clampScale,
  planZooms,
  type CameraState,
  type ZoomSegment,
  type ZoomSettings,
} from "@/lib/zoom/zoom-planner";

export interface CameraPlan {
  /** Every planned zoom (for listing, including removed ones). */
  segments: ZoomSegment[];
  /** Zooms that render. */
  active: ZoomSegment[];
  scale: number;
  cursor: CursorPath | null;
  /** Keyboard shortcuts to show; null when off, not allowed, or none were pressed. */
  shortcuts: ShortcutPress[] | null;
}

export function buildCameraPlan(
  pointer: PointerTrack | undefined,
  durationSec: number,
  settings: ZoomSettings,
  allowed: boolean,
): CameraPlan | null {
  const samples = decodeSamples(pointer);
  const presses = allowed && settings.keystrokes !== false ? decodeShortcuts(pointer) : [];
  if (samples.length === 0 && presses.length === 0) return null;
  const segments = samples.length ? planZooms(samples, durationSec) : [];
  return {
    segments,
    active: allowed ? activeSegments(segments, settings) : [],
    scale: clampScale(settings.scale),
    cursor: allowed && settings.cursor && samples.length ? buildCursorPath(samples, durationSec) : null,
    shortcuts: presses.length ? presses : null,
  };
}

/** True when the plan changes any frame (so export must compose frames). */
export function planRenders(plan: CameraPlan | null): plan is CameraPlan {
  return plan !== null && (plan.active.length > 0 || plan.cursor !== null || plan.shortcuts !== null);
}

export function cameraFor(plan: CameraPlan, t: number): CameraState {
  return cameraAt(plan.active, t, plan.scale);
}

/** Normalised source rect (0 … 1) the camera shows. */
export function normalisedView(camera: CameraState): { x: number; y: number; w: number; h: number } {
  const w = 1 / Math.max(1, camera.scale);
  const x = Math.min(Math.max(camera.cx - w / 2, 0), 1 - w);
  const y = Math.min(Math.max(camera.cy - w / 2, 0), 1 - w);
  return { x, y, w, h: w };
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/**
 * Draws the smoothed cursor and click ripples for raw time t, mapped through
 * the camera into `rect` (where the recording sits in the output).
 */
export function drawPointerOverlay(
  ctx: Ctx,
  plan: CameraPlan,
  t: number,
  view: { x: number; y: number; w: number; h: number },
  rect: { x: number; y: number; width: number; height: number },
): void {
  if (!plan.cursor) return;
  const map = (p: { x: number; y: number }) => ({
    x: rect.x + ((p.x - view.x) / view.w) * rect.width,
    y: rect.y + ((p.y - view.y) / view.h) * rect.height,
  });
  // Cursor size follows the recording's size and the zoom, like a real pointer would.
  const unit = (Math.min(rect.width, rect.height) / 720) * Math.max(1, 1 / view.h) * 0.85;

  for (const ripple of ripplesAt(plan.cursor, t)) {
    const at = map(ripple);
    const eased = 1 - (1 - ripple.progress) ** 3;
    ctx.save();
    ctx.globalAlpha = 0.55 * (1 - ripple.progress);
    ctx.strokeStyle = "#ffc43d";
    ctx.lineWidth = 3 * unit;
    ctx.beginPath();
    ctx.arc(at.x, at.y, (10 + 26 * eased) * unit, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  const position = cursorAt(plan.cursor, t);
  if (!position) return;
  const at = map(position);
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.scale(unit, unit);
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 2;
  ctx.beginPath();
  // Arrow pointer, tip at (0, 0).
  ctx.moveTo(0, 0);
  ctx.lineTo(0, 24);
  ctx.lineTo(6.5, 18.5);
  ctx.lineTo(11, 28);
  ctx.lineTo(15, 26.2);
  ctx.lineTo(10.6, 17);
  ctx.lineTo(18, 17);
  ctx.closePath();
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#0b0b0c";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/** Cursor position averaged over about a second, for calm "fill" framing that follows the action. */
export function followFocus(plan: CameraPlan | null, t: number): { x: number; y: number } | null {
  if (!plan?.cursor) return null;
  let x = 0;
  let y = 0;
  let n = 0;
  for (let dt = -0.6; dt <= 0.6001; dt += 0.1) {
    const point = cursorAt(plan.cursor, t + dt);
    if (!point) continue;
    x += point.x;
    y += point.y;
    n += 1;
  }
  return n ? { x: x / n, y: y / n } : null;
}
