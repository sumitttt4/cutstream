import type { EdgeSide } from "@/lib/timeline/edges";
import { nearestFrameIndex, type Filmstrip } from "@/lib/timeline/filmstrip";
import { levelQuantiles, peakRange, type PeakPyramid } from "@/lib/timeline/peaks";
import { formatRulerTime, pxPerSec, rulerStep, type View } from "@/lib/timeline/viewport";
import type { CutReason, CutSpan, KeptSpan } from "@/lib/types";

/**
 * Multitrack timeline: a time ruler, then three lanes: Cuts (one clip per
 * cut), Take (kept segments as clips, removed media as hatched ghosts) and
 * Audio (the waveform inside matching clips). Draws only the visible `view`.
 * All sizes are CSS pixels; the renderer scales by devicePixelRatio.
 */
export const RULER_HEIGHT = 24;
const LANE_GAP = 6;
const PAD_Y = 6;

export type TimelineLane = "cuts" | "take" | "audio";

export interface LaneBox {
  id: TimelineLane;
  top: number;
  height: number;
}

export const LANES: readonly LaneBox[] = (() => {
  const heights: Array<[TimelineLane, number]> = [
    ["cuts", 26],
    ["take", 48],
    ["audio", 46],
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

export const MINIMAP_HEIGHT = 28;

const CLIP_RADIUS = 4;
const CLIP_GAP = 1;
const BAR_STEP = 2; // one 1px bar per 2px: an NLE-style comb

/**
 * Two-tone palette: kept media in a deep calm blue, warm amber for time and
 * loudness peaks; cuts tinted by reason (silence amber, idle lavender, retake
 * blue, manual solid amber).
 */
/**
 * Each lane owns a hue family and colour carries meaning:
 * Cuts are warm (silence amber, idle lavender, retake blue, manual pink),
 * Take is blue→violet, Audio is a teal→sky→lavender→amber level meter.
 */
export const TIMELINE_COLORS = {
  amber: "255, 196, 61",
  blue: "79, 107, 255",
  lavender: "167, 139, 250",
  teal: "45, 212, 191",
  sky: "96, 165, 250",
  pink: "244, 114, 182",
  ink: "237, 237, 237",
  takeTop: "rgb(46, 66, 190)",
  takeBottom: "rgb(76, 46, 160)",
  takeStroke: "rgba(129, 150, 255, 0.85)",
  audioFill: "rgba(45, 212, 191, 0.09)",
  audioStroke: "rgba(45, 212, 191, 0.4)",
  waveCut: "rgba(255, 255, 255, 0.12)",
} as const;

const { amber: AMBER, blue: BLUE, lavender: LAVENDER, teal: TEAL, sky: SKY, pink: PINK, ink: INK } =
  TIMELINE_COLORS;

/** Faint per-lane tint behind the clips. */
const LANE_TINT: Record<TimelineLane, string> = {
  cuts: `rgba(${AMBER}, 0.035)`,
  take: `rgba(${BLUE}, 0.05)`,
  audio: `rgba(${TEAL}, 0.04)`,
};

const CUT_FILL: Record<CutReason, string> = {
  silence: `rgba(${AMBER}, 0.26)`,
  idle: `rgba(${LAVENDER}, 0.3)`,
  retake: `rgba(${BLUE}, 0.78)`,
  manual: `rgba(${PINK}, 0.88)`,
  paused: `rgba(${PINK}, 0.88)`,
};

const CUT_STROKE: Record<CutReason, string | null> = {
  silence: `rgba(${AMBER}, 0.6)`,
  idle: `rgba(${LAVENDER}, 0.65)`,
  retake: "rgba(140, 160, 255, 0.9)",
  manual: null,
  paused: null,
};

const CUT_TEXT: Record<CutReason, string> = {
  silence: "rgba(255, 230, 170, 1)",
  idle: "rgba(230, 222, 255, 1)",
  retake: "rgba(255, 255, 255, 1)",
  manual: "rgba(48, 6, 28, 0.95)",
  paused: "rgba(48, 6, 28, 0.95)",
};

/** Minimap ticks per reason, matching the Cuts lane. */
const CUT_TICK: Record<CutReason, string> = {
  silence: `rgba(${AMBER}, 0.75)`,
  idle: `rgba(${LAVENDER}, 0.8)`,
  retake: `rgba(${BLUE}, 0.9)`,
  manual: `rgba(${PINK}, 0.9)`,
  paused: `rgba(${PINK}, 0.9)`,
};

/**
 * Level-meter colours for waveform bars, quiet → loud. Bands are set at the
 * take's own 45th / 75th / 92nd level percentiles, so the meter spreads the same
 * for any voice or mic and amber marks only the loudest ~8% of moments.
 */
const WAVE_COLORS = [
  `rgba(${TEAL}, 0.9)`,
  `rgba(${SKY}, 0.95)`,
  `rgba(${LAVENDER}, 0.95)`,
  `rgba(${AMBER}, 0.95)`,
] as const;
const WAVE_QUANTILES = [0.45, 0.75, 0.92] as const;
const thresholdCache = new WeakMap<PeakPyramid, number[]>();

function waveThresholds(peaks: PeakPyramid): number[] {
  let thresholds = thresholdCache.get(peaks);
  if (!thresholds) {
    thresholds = levelQuantiles(peaks, WAVE_QUANTILES);
    thresholdCache.set(peaks, thresholds);
  }
  return thresholds;
}

function waveBucket(level: number, thresholds: readonly number[]): number {
  for (let index = 0; index < thresholds.length; index += 1) {
    if (level < thresholds[index]!) return index;
  }
  return thresholds.length;
}

const CUT_LABEL: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Cut",
  paused: "Paused",
};

/** Everything the static layer needs. It changes on edits, zoom/pan and hover. */
export interface TimelineScene {
  width: number;
  height: number;
  dpr: number;
  view: View;
  peaks: PeakPyramid;
  hopSec: number;
  rawSec: number;
  cuts: readonly CutSpan[];
  kept: readonly KeptSpan[];
  hoverCutId: string | null;
  sansFont: string;
  numFont: string;
  /** Thumbnails for the Take lane; null until (or unless) they decode. */
  filmstrip: Filmstrip | null;
  /** The cut edge under the pointer or being dragged. */
  activeEdge: EdgeTarget | null;
}

export type { EdgeSide };

export interface EdgeTarget {
  id: string;
  side: EdgeSide;
  dragging: boolean;
  /** Selected for keyboard nudging (shown even when the pointer is elsewhere). */
  selected?: boolean;
}

/** Pointer distance (px) at which a cut edge becomes grabbable. */
export const EDGE_GRAB_PX = 5;

/** The per-frame overlay: playhead, pending mark range and the hover line. */
export interface TimelineOverlay {
  width: number;
  height: number;
  dpr: number;
  view: View;
  playhead: number;
  markIn: number | null;
  hoverX: number | null;
  numFont: string;
}

let hatch: CanvasPattern | null = null;

/** Static layer: ruler, lanes, clips and waveform for the visible range. */
export function drawTimelineStatic(ctx: CanvasRenderingContext2D, scene: TimelineScene): void {
  const { width, height, dpr, view } = scene;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = pxPerSec(view, width);
  if (width <= 0 || height <= 0 || scale <= 0) return;
  const toX = (t: number) => (t - view.start) * scale;
  const visible = (a: number, b: number) => b >= view.start && a <= view.end;

  drawRuler(ctx, scene, scale, toX);

  for (const lane of LANES) {
    ctx.fillStyle = LANE_TINT[lane.id];
    roundRect(ctx, 0, lane.top, width, lane.height, CLIP_RADIUS);
    ctx.fill();
  }

  const [cutsLane, takeLane, audioLane] = LANES as [LaneBox, LaneBox, LaneBox];
  const removed = scene.cuts.filter((cut) => cut.active);

  // Take lane: filmstrip inside kept clips; dimmed filmstrip under removed media.
  for (const cut of removed) {
    if (!visible(cut.start, cut.end)) continue;
    const box = clipBox(toX(cut.start), toX(cut.end), width);
    if (box) drawFilmstrip(ctx, scene, scale, box, takeLane, 0.32);
    ghost(ctx, toX(cut.start), toX(cut.end), takeLane, width);
  }
  scene.kept.forEach((span, index) => {
    if (!visible(span.start, span.end)) return;
    const box = clipBox(toX(span.start), toX(span.end), width);
    if (!box) return;
    const fill = ctx.createLinearGradient(0, takeLane.top, 0, takeLane.top + takeLane.height);
    fill.addColorStop(0, TIMELINE_COLORS.takeTop);
    fill.addColorStop(1, TIMELINE_COLORS.takeBottom);
    clip(ctx, box.x, takeLane.top, box.w, takeLane.height, fill, null);
    drawFilmstrip(ctx, scene, scale, box, takeLane, scene.filmstrip ? 0.9 : 1);
    clipHeader(ctx, box, takeLane);
    stroke(ctx, box.x, takeLane.top, box.w, takeLane.height, TIMELINE_COLORS.takeStroke);
    label(
      ctx,
      box,
      takeLane,
      [`Clip ${index + 1}, ${(span.end - span.start).toFixed(1)}s`, `${index + 1}`],
      `rgba(${INK}, 0.95)`,
      scene.sansFont,
      scene.filmstrip ? "rgba(8, 12, 32, 0.72)" : null,
    );
  });

  // Audio lane.
  for (const cut of removed) {
    if (visible(cut.start, cut.end)) ghost(ctx, toX(cut.start), toX(cut.end), audioLane, width);
  }
  for (const span of scene.kept) {
    if (!visible(span.start, span.end)) continue;
    const box = clipBox(toX(span.start), toX(span.end), width);
    if (box)
      clip(ctx, box.x, audioLane.top, box.w, audioLane.height, TIMELINE_COLORS.audioFill, TIMELINE_COLORS.audioStroke);
  }
  drawWaveform(ctx, scene, scale, audioLane, removed);

  // Cuts lane.
  for (const cut of scene.cuts) {
    if (!visible(cut.start, cut.end)) continue;
    const box = clipBox(toX(cut.start), toX(cut.end), width, 3);
    if (!box) continue;
    const hovered = cut.id === scene.hoverCutId;
    if (cut.active) {
      clip(
        ctx,
        box.x,
        cutsLane.top,
        box.w,
        cutsLane.height,
        CUT_FILL[cut.reason],
        hovered ? "rgba(255, 255, 255, 0.8)" : CUT_STROKE[cut.reason],
      );
    } else {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = hovered ? "rgba(255, 255, 255, 0.75)" : "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      roundRect(ctx, box.x + 0.5, cutsLane.top + 0.5, box.w - 1, cutsLane.height - 1, CLIP_RADIUS);
      ctx.stroke();
      ctx.restore();
    }
    label(
      ctx,
      box,
      cutsLane,
      [`${CUT_LABEL[cut.reason]} ${(cut.end - cut.start).toFixed(1)}s`, CUT_LABEL[cut.reason]],
      cut.active ? CUT_TEXT[cut.reason] : "rgba(255, 255, 255, 0.45)",
      scene.sansFont,
    );
    // Trimmed cuts carry a thin amber edge so edited bounds are recognisable.
    if (cut.trimmed && box.w > 4) {
      ctx.fillStyle = `rgba(${AMBER}, 0.9)`;
      ctx.fillRect(box.x + 1, cutsLane.top + 4, 2, cutsLane.height - 8);
      ctx.fillRect(box.x + box.w - 3, cutsLane.top + 4, 2, cutsLane.height - 8);
    }
  }

  drawEdgeAffordance(ctx, scene, toX, cutsLane, height);
}

/** Grip on the hovered edge; while dragging, an amber guide through every lane. */
function drawEdgeAffordance(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  toX: (t: number) => number,
  cutsLane: LaneBox,
  height: number,
) {
  const edge = scene.activeEdge;
  if (!edge) return;
  const cut = scene.cuts.find((c) => c.id === edge.id);
  if (!cut) return;
  const x = Math.round(toX(edge.side === "start" ? cut.start : cut.end));
  if (x < -4 || x > scene.width + 4) return;
  if (edge.dragging || edge.selected) {
    ctx.fillStyle = `rgba(${AMBER}, ${edge.dragging ? 0.85 : 0.45})`;
    ctx.fillRect(x - 0.5, RULER_HEIGHT, 1, height - RULER_HEIGHT);
  }
  ctx.fillStyle = edge.dragging || edge.selected ? `rgb(${AMBER})` : "rgba(255, 255, 255, 0.95)";
  roundRect(ctx, x - 2, cutsLane.top + 3, 4, cutsLane.height - 6, 2);
  ctx.fill();
}

/** Overlay layer: hover line, mark range and playhead, cheap enough for every frame. */
export function drawTimelineOverlay(ctx: CanvasRenderingContext2D, overlay: TimelineOverlay): void {
  const { width, height, dpr, view } = overlay;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const scale = pxPerSec(view, width);
  if (width <= 0 || height <= 0 || scale <= 0) return;
  const toX = (t: number) => (t - view.start) * scale;

  if (overlay.hoverX !== null) {
    const x = Math.round(overlay.hoverX) + 0.5;
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(x - 0.5, RULER_HEIGHT, 1, height - RULER_HEIGHT);
  }

  if (overlay.markIn !== null) {
    const a = toX(Math.min(overlay.markIn, overlay.playhead));
    const b = toX(Math.max(overlay.markIn, overlay.playhead));
    ctx.fillStyle = `rgba(${AMBER}, 0.14)`;
    ctx.fillRect(a, RULER_HEIGHT, Math.max(1, b - a), height - RULER_HEIGHT);
    ctx.fillStyle = `rgba(${AMBER}, 0.9)`;
    ctx.fillRect(Math.round(toX(overlay.markIn)), RULER_HEIGHT, 1, height - RULER_HEIGHT);
  }

  const px = toX(overlay.playhead);
  if (px >= -8 && px <= width + 8) drawPlayhead(ctx, px, height);

  // Hover time chip on the ruler (drawn last so it sits above the playhead).
  if (overlay.hoverX !== null) {
    const t = view.start + overlay.hoverX / scale;
    const text = formatRulerTime(t, rulerStep(scale) / 5);
    ctx.font = `600 10px ${overlay.numFont}`;
    const w = ctx.measureText(text).width + 10;
    const x = Math.min(width - w, Math.max(0, overlay.hoverX - w / 2));
    ctx.fillStyle = "rgb(36, 36, 38)";
    roundRect(ctx, x, 3, w, 16, 4);
    ctx.fill();
    ctx.fillStyle = `rgba(${INK}, 0.95)`;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 5, 11.5);
  }
}

/** Minimap: the whole take at fit scale (clips + cuts), for the overview strip. */
export function drawMinimap(
  ctx: CanvasRenderingContext2D,
  options: {
    width: number;
    height: number;
    dpr: number;
    rawSec: number;
    peaks: PeakPyramid;
    hopSec: number;
    cuts: readonly CutSpan[];
    kept: readonly KeptSpan[];
  },
): void {
  const { width, height, dpr, rawSec } = options;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (width <= 0 || rawSec <= 0) return;
  const toX = (t: number) => (t / rawSec) * width;
  const mid = height / 2;

  ctx.fillStyle = "rgba(255, 255, 255, 0.03)";
  roundRect(ctx, 0, 0, width, height, 6);
  ctx.fill();

  for (const span of options.kept) {
    ctx.fillStyle = `rgba(${BLUE}, 0.2)`;
    roundRect(ctx, toX(span.start), 3, Math.max(1, toX(span.end) - toX(span.start)), height - 6, 3);
    ctx.fill();
  }

  const hopsPerPx = rawSec / options.hopSec / width;
  const paths = WAVE_COLORS.map(() => new Path2D());
  const thresholds = waveThresholds(options.peaks);
  for (let x = 0; x < width; x += BAR_STEP) {
    const level = peakRange(options.peaks, x * hopsPerPx, (x + BAR_STEP) * hopsPerPx);
    const half = Math.max(0.5, level * (height / 2 - 5));
    paths[waveBucket(level, thresholds)]!.rect(x, mid - half, 1, half * 2);
  }
  ctx.globalAlpha = 0.75;
  paths.forEach((path, index) => {
    ctx.fillStyle = WAVE_COLORS[index]!;
    ctx.fill(path);
  });
  ctx.globalAlpha = 1;

  for (const cut of options.cuts) {
    if (!cut.active) continue;
    ctx.fillStyle = CUT_TICK[cut.reason];
    ctx.fillRect(toX(cut.start), height - 3, Math.max(1, toX(cut.end) - toX(cut.start)), 2);
  }
}

function drawRuler(ctx: CanvasRenderingContext2D, scene: TimelineScene, scale: number, toX: (t: number) => number) {
  const { width, view } = scene;
  const major = rulerStep(scale);
  const minor = major / 5;

  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  for (let t = Math.ceil(view.start / minor) * minor; t <= view.end + 1e-6; t += minor) {
    ctx.fillRect(Math.round(toX(t)), RULER_HEIGHT - 5, 1, 5);
  }

  ctx.font = `500 10px ${scene.numFont}`;
  ctx.textBaseline = "middle";
  // Start one step early so a label partly off the left edge still shows.
  for (let t = Math.floor(view.start / major) * major; t <= view.end + 1e-6; t += major) {
    const x = Math.round(toX(t));
    if (x >= 0) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
      ctx.fillRect(x, RULER_HEIGHT - 9, 1, 9);
    }
    const text = formatRulerTime(t, major);
    const textWidth = ctx.measureText(text).width;
    if (x + 4 + textWidth > width || x + 4 + textWidth < 0) continue;
    ctx.fillStyle = `rgba(${INK}, 0.42)`;
    ctx.fillText(text, x + 4, 9);
  }

  ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
  ctx.fillRect(0, RULER_HEIGHT - 0.5, width, 1);
}

function drawWaveform(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  scale: number,
  lane: LaneBox,
  removed: readonly CutSpan[],
) {
  const { width, view, hopSec, peaks } = scene;
  if ((peaks.levels[0]?.length ?? 0) === 0) return;
  const mid = lane.top + lane.height / 2;
  const maxHalf = lane.height / 2 - 5;
  const hopsPerPx = 1 / (scale * hopSec);
  const startHop = view.start / hopSec;

  // One pass builds a path per colour bucket (plus one for cut audio), then one
  // fill per path: five fills per frame however many bars there are.
  const paths = WAVE_COLORS.map(() => new Path2D());
  const cutPath = new Path2D();
  const thresholds = waveThresholds(peaks);
  let cutIndex = 0;
  for (let x = 0; x < width; x += BAR_STEP) {
    const tMid = view.start + (x + BAR_STEP / 2) / scale;
    while (cutIndex < removed.length && (removed[cutIndex]?.end ?? 0) <= tMid) cutIndex += 1;
    const cut = removed[cutIndex];
    const isCut = cut !== undefined && cut.start <= tMid;
    const from = startHop + x * hopsPerPx;
    const level = peakRange(peaks, from, from + BAR_STEP * hopsPerPx);
    const half = Math.max(0.5, level * maxHalf);
    (isCut ? cutPath : paths[waveBucket(level, thresholds)]!).rect(x, mid - half, 1, half * 2);
  }
  ctx.fillStyle = TIMELINE_COLORS.waveCut;
  ctx.fill(cutPath);
  paths.forEach((path, index) => {
    ctx.fillStyle = WAVE_COLORS[index]!;
    ctx.fill(path);
  });
}

/** A bright blue→violet strip along the top of a kept clip, like an NLE clip header. */
function clipHeader(ctx: CanvasRenderingContext2D, box: ClipBox, lane: LaneBox) {
  if (box.w < 4) return;
  ctx.save();
  roundRect(ctx, box.x, lane.top, box.w, lane.height, CLIP_RADIUS);
  ctx.clip();
  const strip = ctx.createLinearGradient(box.x, 0, box.x + Math.max(box.w, 60), 0);
  strip.addColorStop(0, "rgb(96, 128, 255)");
  strip.addColorStop(1, "rgb(167, 110, 255)");
  ctx.fillStyle = strip;
  ctx.fillRect(box.x, lane.top, box.w, 3);
  ctx.restore();
}

function drawPlayhead(ctx: CanvasRenderingContext2D, x: number, height: number) {
  const px = Math.round(x) + 0.5;
  ctx.fillStyle = `rgb(${AMBER})`;
  ctx.fillRect(px - 0.75, 12, 1.5, height - 12);
  roundRect(ctx, px - 5.5, 2, 11, 12, 3);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(px - 4, 13);
  ctx.lineTo(px + 4, 13);
  ctx.lineTo(px, 17);
  ctx.closePath();
  ctx.fill();
}

/**
 * Tiles 16:9 thumbnails across a clip. Tiles snap to a grid anchored at t = 0,
 * so they stay put while panning and only re-pick frames when zooming.
 */
function drawFilmstrip(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  scale: number,
  box: ClipBox,
  lane: LaneBox,
  alpha: number,
) {
  const strip = scene.filmstrip;
  if (!strip || strip.frames.length === 0) return;
  const inset = 2;
  const thumbH = lane.height - inset * 2;
  const thumbW = (thumbH * 16) / 9;
  const originX = -scene.view.start * scale; // x of t = 0
  const left = Math.max(box.x, 0);
  const right = Math.min(box.x + box.w, scene.width);
  if (right <= left) return;

  ctx.save();
  roundRect(ctx, box.x + 1, lane.top + 1, box.w - 2, lane.height - 2, CLIP_RADIUS - 1);
  ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingQuality = "medium";
  const first = Math.floor((left - originX) / thumbW);
  for (let k = first; originX + k * thumbW < right; k += 1) {
    const x = originX + k * thumbW;
    const t = scene.view.start + (x + thumbW / 2) / scale;
    const index = nearestFrameIndex(strip.frames, strip.interval, t);
    const frame = index >= 0 ? strip.frames[index] : null;
    if (frame) ctx.drawImage(frame, x, lane.top + inset, thumbW, thumbH);
  }
  // Frame edges, so the lane reads as a filmstrip at a glance.
  ctx.fillStyle = `rgba(255, 255, 255, ${0.16 * alpha})`;
  for (let k = first; originX + k * thumbW < right; k += 1) {
    const x = Math.round(originX + k * thumbW);
    if (x > left) ctx.fillRect(x, lane.top + inset, 1, thumbH);
  }
  ctx.globalAlpha = 1;
  // A soft top shade keeps labels readable over bright video.
  const shade = ctx.createLinearGradient(0, lane.top, 0, lane.top + lane.height);
  shade.addColorStop(0, `rgba(8, 12, 32, ${0.22 * alpha})`);
  shade.addColorStop(0.4, "rgba(8, 12, 32, 0)");
  ctx.fillStyle = shade;
  ctx.fillRect(left, lane.top, right - left, lane.height);
  ctx.restore();
}

function stroke(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.min(CLIP_RADIUS, w / 2));
  ctx.stroke();
}

interface ClipBox {
  x: number;
  w: number;
  /** Where a label should start: sticks to the left edge when the clip is scrolled. */
  labelX: number;
}

function clipBox(x0: number, x1: number, width: number, minW = 0.5): ClipBox | null {
  // Clamp far-off-screen edges so huge zooms never produce giant paths.
  const x = Math.max(-8, x0) + CLIP_GAP;
  const right = Math.min(width + 8, x1) - CLIP_GAP;
  const w = Math.max(minW, right - x);
  if (right - x < 0.5 && minW <= 0.5) return null;
  return { x, w, labelX: Math.max(x, 0) };
}

function clip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | CanvasGradient,
  stroke: string | null,
) {
  ctx.fillStyle = fill;
  roundRect(ctx, x, y, w, h, Math.min(CLIP_RADIUS, w / 2));
  ctx.fill();
  if (w > 6) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.07)";
    ctx.fillRect(x + 2, y + 0.5, w - 4, 1);
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, Math.min(CLIP_RADIUS, w / 2));
    ctx.stroke();
  }
}

function ghost(ctx: CanvasRenderingContext2D, x0: number, x1: number, lane: LaneBox, width: number) {
  const a = Math.max(-8, x0);
  const b = Math.min(width + 8, x1);
  if (b - a <= 0.5) return;
  ctx.save();
  roundRect(ctx, a + CLIP_GAP, lane.top, Math.max(1, b - a - CLIP_GAP * 2), lane.height, CLIP_RADIUS);
  ctx.clip();
  ctx.fillStyle = "rgba(255, 255, 255, 0.022)";
  ctx.fillRect(a, lane.top, b - a, lane.height);
  const pattern = hatchPattern(ctx);
  if (pattern) {
    ctx.fillStyle = pattern;
    ctx.fillRect(a, lane.top, b - a, lane.height);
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
  t.strokeStyle = "rgba(255, 255, 255, 0.065)";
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

/** Draws the first candidate label that fits inside the visible part of the clip. */
function label(
  ctx: CanvasRenderingContext2D,
  box: ClipBox,
  lane: LaneBox,
  candidates: string[],
  color: string,
  font: string,
  background: string | null = null,
) {
  const room = box.x + box.w - box.labelX;
  ctx.font = `600 10.5px ${font}`;
  ctx.textBaseline = "middle";
  const y = lane.top + Math.min(lane.height / 2, 13);
  for (const text of candidates) {
    const textWidth = ctx.measureText(text).width;
    if (textWidth + 12 <= room) {
      if (background) {
        ctx.fillStyle = background;
        roundRect(ctx, box.labelX + 3, y - 8, textWidth + 7, 16, 4);
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.fillText(text, box.labelX + 6.5, y);
      return;
    }
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.max(0, Math.min(r, w / 2, h / 2)));
}

/**
 * The cut edge within EDGE_GRAB_PX of the pointer. Any cut's edges are
 * grabbable in the Cuts lane; in the Take and Audio lanes only active cuts'
 * edges (the boundaries of kept clips) are.
 */
export function hitEdge(
  x: number,
  y: number,
  width: number,
  view: View,
  cuts: readonly CutSpan[],
): { cut: CutSpan; side: EdgeSide } | null {
  const scale = pxPerSec(view, width);
  if (scale <= 0) return null;
  const lane = LANES.find((box) => y >= box.top && y <= box.top + box.height);
  if (!lane) return null;
  let best: { cut: CutSpan; side: EdgeSide; distance: number } | null = null;
  for (const cut of cuts) {
    if (lane.id !== "cuts" && !cut.active) continue;
    for (const side of ["start", "end"] as const) {
      const edgeX = ((side === "start" ? cut.start : cut.end) - view.start) * scale;
      const distance = Math.abs(edgeX - x);
      if (distance <= EDGE_GRAB_PX && (!best || distance < best.distance)) best = { cut, side, distance };
    }
  }
  return best ? { cut: best.cut, side: best.side } : null;
}

/** Maps a pointer position to a cut clip in the Cuts lane, or a scrub time. */
export function hitTest(x: number, y: number, width: number, view: View, cuts: readonly CutSpan[]): TimelineHit {
  const scale = pxPerSec(view, width);
  const time = scale > 0 ? Math.max(view.start, Math.min(view.end, view.start + x / scale)) : view.start;
  const lane = LANES[0]!;
  if (y >= lane.top && y <= lane.top + lane.height && scale > 0) {
    const slop = 3 / scale;
    const cut = cuts.find((c) => time >= c.start - slop && time <= c.end + slop);
    if (cut) return { kind: "cut", cut };
  }
  return { kind: "scrub", time };
}

export type TimelineHit = { kind: "cut"; cut: CutSpan } | { kind: "scrub"; time: number };
