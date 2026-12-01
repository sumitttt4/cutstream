import type { CutReason, CutSpan } from "@/lib/types";

/** Height of the clickable cut band above the waveform, in CSS pixels. */
export const BAND_HEIGHT = 16;
const FLOOR_DB = -60;

const ACCENT = "79, 107, 255";
const INK = "237, 237, 237";

/** Single accent; reasons differ by alpha. */
const REASON_ALPHA: Record<CutReason, number> = {
  silence: 0.35,
  idle: 0.6,
  retake: 0.85,
  manual: 1,
};

export interface TimelineScene {
  width: number;
  height: number;
  dpr: number;
  audioEnvelope: ArrayLike<number>;
  hopSec: number;
  rawSec: number;
  cuts: readonly CutSpan[];
  playhead: number;
  hoverCutId: string | null;
  markIn: number | null;
}

export type TimelineHit = { kind: "cut"; cut: CutSpan } | { kind: "scrub"; time: number };

/** Draws the whole timeline into a HiDPI canvas: band, waveform, cut overlays, playhead. */
export function drawTimeline(ctx: CanvasRenderingContext2D, scene: TimelineScene): void {
  const { width, height, dpr, rawSec } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (width <= 0 || height <= 0) return;

  const waveTop = BAND_HEIGHT + 6;
  const waveHeight = height - waveTop;
  const mid = waveTop + waveHeight / 2;
  const toX = (t: number) => (rawSec > 0 ? (t / rawSec) * width : 0);

  // Band background.
  ctx.fillStyle = "rgba(255, 255, 255, 0.035)";
  ctx.fillRect(0, 0, width, BAND_HEIGHT);

  // Cut regions behind the waveform.
  for (const cut of scene.cuts) {
    const x = Math.floor(toX(cut.start));
    const w = Math.max(1, Math.ceil(toX(cut.end)) - x);
    if (cut.active) {
      ctx.fillStyle = `rgba(${ACCENT}, ${REASON_ALPHA[cut.reason] * 0.16})`;
      ctx.fillRect(x, waveTop, w, waveHeight);
    }
  }

  // Waveform: one bar per pixel column, peak dB over the hops it covers.
  const envelope = scene.audioEnvelope;
  const hops = envelope.length;
  const columns = Math.max(1, Math.floor(width));
  let cutIndex = 0;
  for (let column = 0; column < columns; column += 1) {
    const t0 = (column / columns) * rawSec;
    const t1 = ((column + 1) / columns) * rawSec;
    const from = Math.floor(t0 / scene.hopSec);
    const to = Math.min(hops, Math.max(from + 1, Math.ceil(t1 / scene.hopSec)));
    let peak = FLOOR_DB;
    for (let hop = from; hop < to; hop += 1) {
      const value = envelope[hop];
      if (typeof value === "number" && value > peak) peak = value;
    }
    const level = Math.max(0, Math.min(1, (peak - FLOOR_DB) / -FLOOR_DB));
    const half = Math.max(0.5, level * (waveHeight / 2 - 2));

    const tMid = (t0 + t1) / 2;
    while (cutIndex < scene.cuts.length && (scene.cuts[cutIndex]?.end ?? 0) <= tMid) cutIndex += 1;
    const cut = scene.cuts[cutIndex];
    const inActiveCut = cut !== undefined && cut.active && cut.start <= tMid;
    ctx.fillStyle = inActiveCut ? `rgba(${INK}, 0.14)` : `rgba(${INK}, 0.62)`;
    ctx.fillRect(column, mid - half, 1, half * 2);
  }

  // Center baseline.
  ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
  ctx.fillRect(0, Math.round(mid), width, 1);

  // Cut chips in the band: solid when active, dashed outline when restored.
  for (const cut of scene.cuts) {
    const x = toX(cut.start);
    const w = Math.max(2, toX(cut.end) - x);
    const hovered = cut.id === scene.hoverCutId;
    if (cut.active) {
      ctx.fillStyle = `rgba(${ACCENT}, ${hovered ? 1 : REASON_ALPHA[cut.reason]})`;
      ctx.fillRect(x, 2, w, BAND_HEIGHT - 4);
    } else {
      ctx.save();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = `rgba(${ACCENT}, ${hovered ? 0.95 : 0.6})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, 2.5, Math.max(1, w - 1), BAND_HEIGHT - 5);
      ctx.strokeRect(x + 0.5, waveTop + 0.5, Math.max(1, w - 1), waveHeight - 1);
      ctx.restore();
    }
  }

  // Pending "Cut here" mark.
  if (scene.markIn !== null) {
    const a = toX(Math.min(scene.markIn, scene.playhead));
    const b = toX(Math.max(scene.markIn, scene.playhead));
    ctx.fillStyle = `rgba(${ACCENT}, 0.18)`;
    ctx.fillRect(a, 0, Math.max(1, b - a), height);
    ctx.fillStyle = `rgba(${ACCENT}, 1)`;
    ctx.fillRect(Math.round(toX(scene.markIn)), 0, 1, height);
  }

  // Playhead.
  const px = Math.round(toX(scene.playhead));
  ctx.fillStyle = `rgba(${INK}, 1)`;
  ctx.fillRect(px, 0, 1, height);
  ctx.fillRect(px - 3, 0, 7, 3);
}

/** Maps a pointer position to a cut chip in the band, or a scrub time. */
export function hitTest(
  x: number,
  y: number,
  width: number,
  rawSec: number,
  cuts: readonly CutSpan[],
): TimelineHit {
  const time = width > 0 ? Math.max(0, Math.min(rawSec, (x / width) * rawSec)) : 0;
  if (y <= BAND_HEIGHT) {
    // Chips can be a pixel wide; allow a small slop.
    const slop = width > 0 ? (3 / width) * rawSec : 0;
    const cut = cuts.find((c) => time >= c.start - slop && time <= c.end + slop);
    if (cut) return { kind: "cut", cut };
  }
  return { kind: "scrub", time };
}
