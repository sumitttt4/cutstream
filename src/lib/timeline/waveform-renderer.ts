import { computePeaks } from "@/lib/timeline/peaks";
import type { CutReason, CutSpan, KeptSpan } from "@/lib/types";

/**
 * Multitrack timeline in the style of a desktop NLE: a time ruler, then three
 * lanes — Cuts (one clip per cut), Take (kept segments as clips, removed media
 * as hatched ghosts) and Audio (the waveform inside matching clips).
 * All sizes are CSS pixels; the renderer scales by devicePixelRatio.
 */
export const RULER_HEIGHT = 24;
const LANE_GAP = 6;
const PAD_Y = 6;

export interface LaneBox {
  id: TimelineLane;
  top: number;
  height: number;
}

export type TimelineLane = "cuts" | "take" | "audio";

export const LANES: readonly LaneBox[] = (() => {
  const heights: Array<[TimelineLane, number]> = [
    ["cuts", 26],
    ["take", 34],
    ["audio", 44],
  ];
  let top = RULER_HEIGHT + PAD_Y;
  return heights.map(([id, height]) => {
    const box = { id, top, height };
    top += height + LANE_GAP;
    return box;
  });
})();

export const TIMELINE_HEIGHT = (() => {
  const last = LANES[LANES.length - 1]!;
  return last.top + last.height + PAD_Y + 2;
})();

const FLOOR_DB = -60;
const CLIP_RADIUS = 4;
const CLIP_GAP = 1;

const ACCENT = "79, 107, 255";
const INK = "237, 237, 237";

/** Detector cuts are neutral; your own cuts (retake/manual) carry the accent. */
const CUT_FILL: Record<CutReason, string> = {
  silence: "rgba(255, 255, 255, 0.13)",
  idle: "rgba(255, 255, 255, 0.22)",
  retake: `rgba(${ACCENT}, 0.55)`,
  manual: `rgba(${ACCENT}, 0.85)`,
};

const CUT_LABEL: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Cut",
};

/** Everything the static layer needs. It never changes during playback. */
export interface TimelineScene {
  width: number;
  height: number;
  dpr: number;
  audioEnvelope: ArrayLike<number>;
  hopSec: number;
  rawSec: number;
  cuts: readonly CutSpan[];
  kept: readonly KeptSpan[];
  hoverCutId: string | null;
  sansFont: string;
  monoFont: string;
}

/** The per-frame overlay: only the playhead and the pending mark range. */
export interface TimelineOverlay {
  width: number;
  height: number;
  dpr: number;
  rawSec: number;
  playhead: number;
  markIn: number | null;
}

export type TimelineHit = { kind: "cut"; cut: CutSpan } | { kind: "scrub"; time: number };

let hatch: CanvasPattern | null = null;

/**
 * Static layer: ruler, lanes, clips and waveform. Redrawn only when the cut list,
 * size or hover changes, never per playback frame.
 */
export function drawTimelineStatic(ctx: CanvasRenderingContext2D, scene: TimelineScene): void {
  const { width, height, dpr, rawSec } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (width <= 0 || height <= 0 || rawSec <= 0) return;

  const toX = (t: number) => (t / rawSec) * width;

  drawRuler(ctx, scene, toX);

  // Lane bands.
  for (const lane of LANES) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.022)";
    roundRect(ctx, 0, lane.top, width, lane.height, CLIP_RADIUS);
    ctx.fill();
  }

  const [cutsLane, takeLane, audioLane] = LANES as [LaneBox, LaneBox, LaneBox];
  const removed = scene.cuts.filter((cut) => cut.active);

  // Take lane: removed media as hatched ghosts, kept segments as clips.
  for (const cut of removed) ghost(ctx, toX(cut.start), toX(cut.end), takeLane);
  scene.kept.forEach((span, index) => {
    const x = toX(span.start) + CLIP_GAP;
    const w = toX(span.end) - toX(span.start) - CLIP_GAP * 2;
    if (w <= 0.5) return;
    clip(ctx, x, takeLane.top, w, takeLane.height, `rgb(44, 60, 150)`, `rgba(${ACCENT}, 0.9)`);
    label(
      ctx,
      x,
      takeLane,
      w,
      [`Clip ${index + 1} · ${(span.end - span.start).toFixed(1)}s`, `${index + 1}`],
      "rgba(255, 255, 255, 0.92)",
      scene.sansFont,
    );
  });

  // Audio lane: the same segmentation, with the waveform drawn inside.
  for (const cut of removed) ghost(ctx, toX(cut.start), toX(cut.end), audioLane);
  for (const span of scene.kept) {
    const x = toX(span.start) + CLIP_GAP;
    const w = toX(span.end) - toX(span.start) - CLIP_GAP * 2;
    if (w <= 0.5) continue;
    clip(ctx, x, audioLane.top, w, audioLane.height, `rgba(${ACCENT}, 0.16)`, `rgba(${ACCENT}, 0.35)`);
  }
  drawWaveform(ctx, scene, audioLane, removed);

  // Cuts lane: one clip per cut, labelled; restored cuts are dashed outlines.
  for (const cut of scene.cuts) {
    const x = toX(cut.start) + CLIP_GAP;
    const w = Math.max(3, toX(cut.end) - toX(cut.start) - CLIP_GAP * 2);
    const hovered = cut.id === scene.hoverCutId;
    if (cut.active) {
      clip(ctx, x, cutsLane.top, w, cutsLane.height, CUT_FILL[cut.reason], hovered ? "rgba(255, 255, 255, 0.7)" : null);
      if (hovered) {
        ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
        roundRect(ctx, x, cutsLane.top, w, cutsLane.height, CLIP_RADIUS);
        ctx.fill();
      }
    } else {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = hovered ? "rgba(255, 255, 255, 0.75)" : "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      roundRect(ctx, x + 0.5, cutsLane.top + 0.5, w - 1, cutsLane.height - 1, CLIP_RADIUS);
      ctx.stroke();
      ctx.restore();
    }
    label(
      ctx,
      x,
      cutsLane,
      w,
      [`${CUT_LABEL[cut.reason]} ${(cut.end - cut.start).toFixed(1)}s`, CUT_LABEL[cut.reason]],
      cut.active ? "rgba(255, 255, 255, 0.88)" : "rgba(255, 255, 255, 0.45)",
      scene.sansFont,
    );
  }

}

/** Overlay layer: a cheap per-frame clear + playhead (+ mark range). */
export function drawTimelineOverlay(ctx: CanvasRenderingContext2D, overlay: TimelineOverlay): void {
  const { width, height, dpr, rawSec } = overlay;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (width <= 0 || height <= 0 || rawSec <= 0) return;
  const toX = (t: number) => (t / rawSec) * width;

  if (overlay.markIn !== null) {
    const a = toX(Math.min(overlay.markIn, overlay.playhead));
    const b = toX(Math.max(overlay.markIn, overlay.playhead));
    ctx.fillStyle = `rgba(${ACCENT}, 0.16)`;
    ctx.fillRect(a, RULER_HEIGHT, Math.max(1, b - a), height - RULER_HEIGHT);
    ctx.fillStyle = `rgba(${ACCENT}, 0.9)`;
    ctx.fillRect(Math.round(toX(overlay.markIn)), RULER_HEIGHT, 1, height - RULER_HEIGHT);
  }

  drawPlayhead(ctx, toX(overlay.playhead), height);
}

function drawRuler(ctx: CanvasRenderingContext2D, scene: TimelineScene, toX: (t: number) => number) {
  const { width, rawSec } = scene;
  const pxPerSec = width / rawSec;
  const steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800];
  const major = steps.find((step) => step * pxPerSec >= 64) ?? 3600;
  const minor = major / 5;

  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  for (let t = 0; t <= rawSec + 1e-6; t += minor) {
    ctx.fillRect(Math.round(toX(t)), RULER_HEIGHT - 5, 1, 5);
  }

  ctx.font = `500 10px ${scene.monoFont}`;
  ctx.textBaseline = "middle";
  for (let t = 0; t <= rawSec + 1e-6; t += major) {
    const x = Math.round(toX(t));
    ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
    ctx.fillRect(x, RULER_HEIGHT - 9, 1, 9);
    const text = rulerLabel(t, major);
    const textWidth = ctx.measureText(text).width;
    if (x + 4 + textWidth > width) continue;
    ctx.fillStyle = `rgba(${INK}, 0.42)`;
    ctx.fillText(text, x + 4, 9);
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(0, RULER_HEIGHT - 0.5, width, 1);
}

const BAR_STEP = 2; // one 1px bar per 2px: an NLE-style comb
const peakCache = new WeakMap<object, { key: string; peaks: Float32Array }>();

/** Peaks per bar, recomputed only when the envelope, duration or width changes. */
function cachedPeaks(scene: TimelineScene, columns: number): Float32Array {
  const envelope = scene.audioEnvelope as unknown as object;
  const key = `${columns}:${scene.rawSec}:${scene.hopSec}:${scene.audioEnvelope.length}`;
  const hit = peakCache.get(envelope);
  if (hit && hit.key === key) return hit.peaks;
  const peaks = computePeaks(scene.audioEnvelope, scene.hopSec, scene.rawSec, columns, FLOOR_DB);
  peakCache.set(envelope, { key, peaks });
  return peaks;
}

function drawWaveform(ctx: CanvasRenderingContext2D, scene: TimelineScene, lane: LaneBox, removed: readonly CutSpan[]) {
  const { width, rawSec } = scene;
  if (scene.audioEnvelope.length === 0) return;
  const mid = lane.top + lane.height / 2;
  const maxHalf = lane.height / 2 - 5;
  const columns = Math.max(1, Math.floor(width / BAR_STEP));
  const peaks = cachedPeaks(scene, columns);
  let cutIndex = 0;

  // Two passes (kept, then cut) so the fill style changes twice, not per bar.
  for (const pass of ["kept", "cut"] as const) {
    ctx.fillStyle = pass === "cut" ? "rgba(255, 255, 255, 0.13)" : "rgba(150, 168, 255, 0.9)";
    cutIndex = 0;
    ctx.beginPath();
    for (let column = 0; column < columns; column += 1) {
      const x = column * BAR_STEP;
      const tMid = ((column + 0.5) / columns) * rawSec;
      while (cutIndex < removed.length && (removed[cutIndex]?.end ?? 0) <= tMid) cutIndex += 1;
      const cut = removed[cutIndex];
      const isCut = cut !== undefined && cut.start <= tMid;
      if ((pass === "cut") !== isCut) continue;
      const half = Math.max(0.5, (peaks[column] ?? 0) * maxHalf);
      ctx.rect(x, mid - half, 1, half * 2);
    }
    ctx.fill();
  }
}

function drawPlayhead(ctx: CanvasRenderingContext2D, x: number, height: number) {
  const px = Math.round(x) + 0.5;
  ctx.fillStyle = `rgb(${ACCENT})`;
  ctx.fillRect(px - 0.75, 12, 1.5, height - 12);
  // Pin head on the ruler.
  roundRect(ctx, px - 5.5, 2, 11, 12, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px - 4, 13);
  ctx.lineTo(px + 4, 13);
  ctx.lineTo(px, 17);
  ctx.closePath();
  ctx.fill();
}

function clip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  stroke: string | null,
) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, Math.min(CLIP_RADIUS, w / 2));
  ctx.fill();
  // Top highlight, like a lit clip edge.
  if (w > 6) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
    ctx.fillRect(x + 2, y + 0.5, w - 4, 1);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.min(CLIP_RADIUS, w / 2));
    ctx.stroke();
  }
}

function ghost(ctx: CanvasRenderingContext2D, x0: number, x1: number, lane: LaneBox) {
  const w = x1 - x0;
  if (w <= 0.5) return;
  ctx.save();
  roundRect(ctx, x0 + CLIP_GAP, lane.top, Math.max(1, w - CLIP_GAP * 2), lane.height, CLIP_RADIUS);
  ctx.clip();
  ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
  ctx.fillRect(x0, lane.top, w, lane.height);
  const pattern = hatchPattern(ctx);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(x0, lane.top, w, lane.height);
  }
  ctx.restore();
}

function hatchPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (hatch) return hatch;
  if (typeof document === "undefined") return null;
  const tile = document.createElement("canvas");
  tile.width = 8;
  tile.height = 8;
  const t = tile.getContext("2d");
  if (!t) return null;
  t.strokeStyle = "rgba(255, 255, 255, 0.07)";
  t.lineWidth = 1;
  t.beginPath();
  t.moveTo(0, 8);
  t.lineTo(8, 0);
  t.moveTo(-2, 2);
  t.lineTo(2, -2);
  t.moveTo(6, 10);
  t.lineTo(10, 6);
  t.stroke();
  hatch = ctx.createPattern(tile, "repeat");
  return hatch;
}

/** Draws the first candidate label that fits inside the clip, or nothing. */
function label(
  ctx: CanvasRenderingContext2D,
  x: number,
  lane: LaneBox,
  w: number,
  candidates: string[],
  color: string,
  font: string,
) {
  ctx.font = `600 10.5px ${font}`;
  ctx.textBaseline = "middle";
  for (const text of candidates) {
    if (ctx.measureText(text).width + 12 <= w) {
      ctx.fillStyle = color;
      ctx.fillText(text, x + 6, lane.top + Math.min(lane.height / 2, 13));
      return;
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, r));
}

function rulerLabel(t: number, major: number): string {
  const minutes = Math.floor(t / 60);
  const seconds = t - minutes * 60;
  const ss = major < 1 ? seconds.toFixed(1).padStart(4, "0") : String(Math.round(seconds)).padStart(2, "0");
  return `${String(minutes).padStart(2, "0")}:${ss}`;
}

/** Maps a pointer position to a cut clip in the Cuts lane, or a scrub time. */
export function hitTest(
  x: number,
  y: number,
  width: number,
  rawSec: number,
  cuts: readonly CutSpan[],
): TimelineHit {
  const time = width > 0 ? Math.max(0, Math.min(rawSec, (x / width) * rawSec)) : 0;
  const lane = LANES[0]!;
  if (y >= lane.top && y <= lane.top + lane.height) {
    // Clips can be a few pixels wide; allow a small slop.
    const slop = width > 0 ? (3 / width) * rawSec : 0;
    const cut = cuts.find((c) => time >= c.start - slop && time <= c.end + slop);
    if (cut) return { kind: "cut", cut };
  }
  return { kind: "scrub", time };
}
