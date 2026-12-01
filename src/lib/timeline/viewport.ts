/**
 * Pure timeline viewport math. A view is the visible time range [start, end];
 * pixels-per-second follows from the drawing width. Interpolating both ends
 * linearly keeps any zoom anchor fixed during an animated zoom.
 */
export interface View {
  start: number;
  end: number;
}

/** Deepest zoom: 600 px per second (30 px per 50 ms hop). */
export const MAX_PX_PER_SEC = 600;
/** Exponential approach time constant for animated view changes. */
export const VIEW_TAU_MS = 70;

export function fitView(rawSec: number): View {
  return { start: 0, end: Math.max(0, rawSec) };
}

export function pxPerSec(view: View, width: number): number {
  const span = view.end - view.start;
  return span > 0 ? width / span : 0;
}

export function timeToX(view: View, width: number, t: number): number {
  return (t - view.start) * pxPerSec(view, width);
}

export function xToTime(view: View, width: number, x: number): number {
  const scale = pxPerSec(view, width);
  return scale > 0 ? view.start + x / scale : view.start;
}

/** Smallest visible span the zoom limit allows. */
export function minSpan(width: number): number {
  return Math.max(1e-3, width / MAX_PX_PER_SEC);
}

/** Keeps the span within [minSpan, rawSec] and the range within the take. */
export function clampView(view: View, rawSec: number, width: number): View {
  if (!(rawSec > 0)) return { start: 0, end: 0 };
  const span = Math.min(rawSec, Math.max(minSpan(width), view.end - view.start));
  const start = Math.min(Math.max(0, view.start), rawSec - span);
  return { start, end: start + span };
}

/** Zooms by `factor` (>1 = in) keeping the time under `anchorX` fixed. */
export function zoomAt(view: View, factor: number, anchorX: number, rawSec: number, width: number): View {
  if (!(factor > 0) || width <= 0) return clampView(view, rawSec, width);
  const anchor = xToTime(view, width, anchorX);
  const fraction = Math.min(1, Math.max(0, anchorX / width));
  const span = Math.min(rawSec, Math.max(minSpan(width), (view.end - view.start) / factor));
  return clampView({ start: anchor - fraction * span, end: anchor + (1 - fraction) * span }, rawSec, width);
}

/** Pans by `dx` pixels (positive = later). */
export function panBy(view: View, dx: number, rawSec: number, width: number): View {
  const scale = pxPerSec(view, width);
  if (scale <= 0) return view;
  const dt = dx / scale;
  return clampView({ start: view.start + dt, end: view.end + dt }, rawSec, width);
}

/** Centres the current span on `t`. */
export function centerOn(view: View, t: number, rawSec: number, width: number): View {
  const span = view.end - view.start;
  return clampView({ start: t - span / 2, end: t + span / 2 }, rawSec, width);
}

/** A view framing [from, to] with a margin on each side. */
export function frameRange(from: number, to: number, rawSec: number, width: number, margin = 0.15): View {
  const length = Math.max(0, to - from);
  const pad = Math.max(length * margin, 0.25);
  return clampView({ start: from - pad, end: to + pad }, rawSec, width);
}

/**
 * Playhead follow: when `t` leaves the right 15% (or goes off the left),
 * page so it sits 15% from the left. Null when no move is needed.
 */
export function followTarget(view: View, t: number, rawSec: number, width: number): View | null {
  const span = view.end - view.start;
  if (span <= 0 || span >= rawSec - 1e-6) return null;
  if (t >= view.start && t <= view.end - span * 0.15) return null;
  return clampView({ start: t - span * 0.15, end: t + span * 0.85 }, rawSec, width);
}

/** Frame-rate-independent step toward `target`. Returns `done` when within half a pixel. */
export function stepView(current: View, target: View, dtMs: number, width: number): { view: View; done: boolean } {
  const k = 1 - Math.exp(-Math.max(0, dtMs) / VIEW_TAU_MS);
  const view = {
    start: current.start + (target.start - current.start) * k,
    end: current.end + (target.end - current.end) * k,
  };
  const scale = Math.max(pxPerSec(target, width), 1e-9);
  const done =
    Math.abs(view.start - target.start) * scale < 0.5 && Math.abs(view.end - target.end) * scale < 0.5;
  return { view: done ? { ...target } : view, done };
}

/** Zoom position as 0–1 on a log scale between fit and the deepest zoom (for a slider). */
export function zoomFraction(view: View, rawSec: number, width: number): number {
  const fitScale = width / Math.max(rawSec, 1e-9);
  const maxScale = Math.max(fitScale, MAX_PX_PER_SEC);
  if (maxScale <= fitScale) return 0;
  const scale = pxPerSec(view, width);
  return Math.min(1, Math.max(0, Math.log(scale / fitScale) / Math.log(maxScale / fitScale)));
}

/** Inverse of zoomFraction: the span for a slider position. */
export function spanForFraction(fraction: number, rawSec: number, width: number): number {
  const fitScale = width / Math.max(rawSec, 1e-9);
  const maxScale = Math.max(fitScale, MAX_PX_PER_SEC);
  const scale = fitScale * Math.pow(maxScale / fitScale, Math.min(1, Math.max(0, fraction)));
  return width / scale;
}

const RULER_STEPS = [0.05, 0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];

/** Major tick step so labels are at least `minPx` apart. */
export function rulerStep(scale: number, minPx = 64): number {
  return RULER_STEPS.find((step) => step * scale >= minPx) ?? 7200;
}

/** mm:ss, with tenths or hundredths when the step needs them. */
export function formatRulerTime(t: number, step: number): string {
  const safe = Math.max(0, t + 1e-6);
  const minutes = Math.floor(safe / 60);
  const seconds = safe - minutes * 60;
  const digits = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const whole = Math.floor(seconds);
  const ss = String(whole).padStart(2, "0");
  const fraction = digits > 0 ? `.${String(Math.floor((seconds - whole) * 10 ** digits)).padStart(digits, "0")}` : "";
  return `${String(minutes).padStart(2, "0")}:${ss}${fraction}`;
}
