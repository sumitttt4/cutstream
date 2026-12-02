/**
 * The smoothed on-screen cursor drawn over tab recordings: raw pointer moves
 * are resampled at 60 Hz and followed by a critically damped spring, which
 * removes jitter without lag you can see. Clicks become short ripples.
 */

import { POINTER_KIND, type PointerSample } from "@/lib/zoom/pointer-track";

const RATE = 60;
/** Spring stiffness: higher follows faster. */
const OMEGA = 22;
export const CLICK_RIPPLE_SEC = 0.45;

export interface CursorPath {
  rate: number;
  /** [x, y, visible] per tick. */
  points: Float32Array;
  clicks: Array<{ t: number; x: number; y: number }>;
}

export function buildCursorPath(samples: readonly PointerSample[], durationSec: number): CursorPath {
  const ticks = Math.max(1, Math.ceil(durationSec * RATE) + 1);
  const points = new Float32Array(ticks * 3);
  const positional = samples.filter((s) => s.kind !== POINTER_KIND.scroll);
  let index = 0;
  let target: PointerSample | null = null;
  let x = 0.5;
  let y = 0.5;
  let vx = 0;
  let vy = 0;
  let started = false;
  const dt = 1 / RATE;
  for (let tick = 0; tick < ticks; tick += 1) {
    const t = tick / RATE;
    while (index < positional.length && positional[index].t <= t) {
      target = positional[index];
      index += 1;
    }
    const visible = target !== null && target.kind !== POINTER_KIND.hide;
    if (target && visible) {
      if (!started) {
        x = target.x;
        y = target.y;
        started = true;
      }
      // Critically damped spring toward the latest raw position.
      const ax = OMEGA * OMEGA * (target.x - x) - 2 * OMEGA * vx;
      const ay = OMEGA * OMEGA * (target.y - y) - 2 * OMEGA * vy;
      vx += ax * dt;
      vy += ay * dt;
      x += vx * dt;
      y += vy * dt;
    }
    points[tick * 3] = x;
    points[tick * 3 + 1] = y;
    points[tick * 3 + 2] = visible ? 1 : 0;
  }
  const clicks = samples.filter((s) => s.kind === POINTER_KIND.down).map((s) => ({ t: s.t, x: s.x, y: s.y }));
  return { rate: RATE, points, clicks };
}

export function cursorAt(path: CursorPath, t: number): { x: number; y: number } | null {
  const tick = Math.round(t * path.rate);
  if (tick < 0 || tick * 3 + 2 >= path.points.length) return null;
  if (path.points[tick * 3 + 2] === 0) return null;
  return { x: path.points[tick * 3], y: path.points[tick * 3 + 1] };
}

/** Click ripples showing at t, with 0 … 1 progress. */
export function ripplesAt(path: CursorPath, t: number): Array<{ x: number; y: number; progress: number }> {
  const out: Array<{ x: number; y: number; progress: number }> = [];
  for (const click of path.clicks) {
    if (click.t > t) break;
    const progress = (t - click.t) / CLICK_RIPPLE_SEC;
    if (progress <= 1) out.push({ x: click.x, y: click.y, progress });
  }
  return out;
}
