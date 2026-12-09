import type { EdgeSide } from "@/lib/timeline/edges";
import { nearestFrameIndex, type Filmstrip } from "@/lib/timeline/filmstrip";
import { levelQuantiles, peakRange, type PeakPyramid } from "@/lib/timeline/peaks";
import { drawIcon, type TimelineIcon } from "@/lib/timeline/timeline-icons";
import { formatRulerTime, pxPerSec, rulerStep, type View } from "@/lib/timeline/viewport";
import type { CutReason, CutSpan, KeptSpan } from "@/lib/types";

/**
 * Multitrack timeline: a time ruler, then five recessed track troughs, each
 * with its own hue: Cuts (a gradient block per cut, tinted by reason), Take
 * (kept clips with a thumbnail and speed badges, removed media as tinted
 * hatching), Audio (the level-coloured waveform), Zoom (auto-zoom segments)
 * and Captions (cue chips). Draws only the visible `view`. All sizes are CSS
 * pixels; the renderer scales by devicePixelRatio.
 */
export const RULER_HEIGHT = 30;
const LANE_GAP = 5;
const PAD_Y = 4;

export type TimelineLane = "cuts" | "take" | "audio" | "zoom" | "captions";

export interface LaneBox {
  id: TimelineLane;
  top: number;
  height: number;
}

export const LANES: readonly LaneBox[] = (() => {
  const heights: Array<[TimelineLane, number]> = [
    ["cuts", 34],
    ["take", 56],
    ["audio", 46],
    ["zoom", 28],
    ["captions", 28],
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

/** Track troughs and the clips inside them. */
const TROUGH_RADIUS = 10;
const CLIP_RADIUS = 8;
/** Clips sit inside their trough with this vertical inset. */
const CLIP_INSET = 3;
const CLIP_GAP = 1;
const BAR_STEP = 2; // one 1px bar per 2px: an NLE-style comb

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
  zoom: "56, 189, 248",
  lime: "163, 230, 53",
  orange: "251, 146, 60",
  violet: "139, 92, 246",
  rose: "251, 113, 133",
  takeTop: "rgb(104, 130, 255)",
  takeBottom: "rgb(61, 90, 241)",
  takeStroke: "rgba(160, 178, 255, 0.55)",
  audioFill: "rgba(45, 212, 191, 0.08)",
  audioStroke: "rgba(45, 212, 191, 0.32)",
  waveCut: "rgba(255, 255, 255, 0.12)",
} as const;

const {
  amber: AMBER,
  blue: BLUE,
  lavender: LAVENDER,
  teal: TEAL,
  sky: SKY,
  pink: PINK,
  ink: INK,
  zoom: ZOOM,
  lime: LIME,
  orange: ORANGE,
  violet: VIOLET,
  rose: ROSE,
} = TIMELINE_COLORS;

/** Each lane's hue: tints its trough and its gutter badge. */
export const LANE_RGB: Record<TimelineLane, string> = {
  cuts: AMBER,
  take: BLUE,
  audio: TEAL,
  zoom: ZOOM,
  captions: INK,
};

/** Recessed track trough behind every lane, washed with the lane's hue from the left. */
const TROUGH_FILL = "rgba(255, 255, 255, 0.03)";
const TROUGH_STROKE = "rgba(255, 255, 255, 0.045)";

/** Each reason's hue (RGB triplet). */
const CUT_RGB: Record<CutReason, string> = {
  silence: AMBER,
  idle: LAVENDER,
  retake: BLUE,
  manual: PINK,
};

/** Two hues per reason, blended left → right across an active cut. */
const CUT_GRADIENT: Record<CutReason, [string, string]> = {
  silence: [AMBER, ORANGE],
  idle: [LAVENDER, VIOLET],
  retake: [SKY, BLUE],
  manual: [PINK, ROSE],
};

/** Ink on the vivid blocks: dark on the warm ones, white on blue/violet (all ≥ 4.5:1). */
const CUT_TEXT: Record<CutReason, string> = {
  silence: "rgb(54, 30, 0)",
  idle: "rgb(255, 255, 255)",
  retake: "rgb(255, 255, 255)",
  manual: "rgb(64, 4, 30)",
};

const CUT_ICON: Record<CutReason, TimelineIcon> = {
  silence: "mute",
  idle: "hourglass",
  retake: "retake",
  manual: "scissors",
};

/** Minimap ticks per reason, matching the Cuts lane. */
const CUT_TICK: Record<CutReason, string> = {
  silence: `rgba(${AMBER}, 0.75)`,
  idle: `rgba(${LAVENDER}, 0.8)`,
  retake: `rgba(${BLUE}, 0.9)`,
  manual: `rgba(${PINK}, 0.9)`,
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
  /** Auto-zoom segments (raw seconds); `enabled` false when removed. Empty without pointer data. */
  zooms: readonly TimelineZoom[];
  /** Magnification shown on zoom blocks. */
  zoomScale: number;
  hoverZoomId: string | null;
  /** Caption cues (raw seconds), or empty before transcription. */
  cues: readonly TimelineCue[];
  /** Speed sections (raw seconds). */
  speeds: readonly TimelineSpeed[];
  /** Whether the take could have zooms (pointer data recorded). */
  hasPointer: boolean;
}

export interface TimelineZoom {
  id: string;
  start: number;
  end: number;
  enabled: boolean;
}

export interface TimelineCue {
  id: string;
  start: number;
  end: number;
  text: string;
}

export interface TimelineSpeed {
  id: string;
  start: number;
  end: number;
  speed: number;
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
    ctx.fillStyle = TROUGH_FILL;
    roundRect(ctx, 0, lane.top, width, lane.height, TROUGH_RADIUS);
    ctx.fill();
    const wash = ctx.createLinearGradient(0, 0, Math.min(width, 420), 0);
    wash.addColorStop(0, `rgba(${LANE_RGB[lane.id]}, 0.07)`);
    wash.addColorStop(1, `rgba(${LANE_RGB[lane.id]}, 0)`);
    ctx.fillStyle = wash;
    ctx.fill();
    ctx.strokeStyle = TROUGH_STROKE;
    ctx.lineWidth = 1;
    roundRect(ctx, 0.5, lane.top + 0.5, width - 1, lane.height - 1, TROUGH_RADIUS);
    ctx.stroke();
  }

  const [cutsLane, takeLane, audioLane, zoomLane, captionsLane] = LANES.map(inset) as [
    LaneBox,
    LaneBox,
    LaneBox,
    LaneBox,
    LaneBox,
  ];
  const removed = scene.cuts.filter((cut) => cut.active);

  // Take lane: solid kept clips with a thumbnail and a title; hatched ghosts for removed media.
  for (const cut of removed) {
    if (visible(cut.start, cut.end)) ghost(ctx, toX(cut.start), toX(cut.end), takeLane, width, CUT_RGB[cut.reason]);
  }
  scene.kept.forEach((span, index) => {
    if (!visible(span.start, span.end)) return;
    const box = clipBox(toX(span.start), toX(span.end), width);
    if (!box) return;
    // Blue into indigo along the clip, so long clips read as one sweep of colour.
    const fill = ctx.createLinearGradient(box.x, takeLane.top, box.x + Math.max(box.w, 120), takeLane.top + takeLane.height);
    fill.addColorStop(0, "rgb(84, 118, 255)");
    fill.addColorStop(0.6, "rgb(79, 96, 250)");
    fill.addColorStop(1, "rgb(110, 84, 240)");
    clip(ctx, box.x, takeLane.top, box.w, takeLane.height, fill, TIMELINE_COLORS.takeStroke);
    sheen(ctx, box, takeLane);
    const textX = drawThumb(ctx, scene, scale, box, takeLane);
    clipTitle(ctx, box, textX, takeLane, `Clip ${index + 1}`, `${(span.end - span.start).toFixed(1)}s`, scene);
  });

  drawSpeeds(ctx, scene, toX, takeLane, visible);

  // Audio lane.
  for (const cut of removed) {
    if (visible(cut.start, cut.end)) ghost(ctx, toX(cut.start), toX(cut.end), audioLane, width, CUT_RGB[cut.reason]);
  }
  for (const span of scene.kept) {
    if (!visible(span.start, span.end)) continue;
    const box = clipBox(toX(span.start), toX(span.end), width);
    if (box)
      clip(ctx, box.x, audioLane.top, box.w, audioLane.height, TIMELINE_COLORS.audioFill, TIMELINE_COLORS.audioStroke);
  }
  drawWaveform(ctx, scene, scale, audioLane, removed);

  // Cuts lane: solid blocks for active cuts, dashed outlines for restored ones.
  for (const cut of scene.cuts) {
    if (!visible(cut.start, cut.end)) continue;
    const box = clipBox(toX(cut.start), toX(cut.end), width, 3);
    if (!box) continue;
    const hovered = cut.id === scene.hoverCutId;
    if (cut.active) {
      vividBlock(ctx, box, cutsLane, CUT_GRADIENT[cut.reason], hovered);
    } else {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = hovered ? "rgba(255, 255, 255, 0.75)" : "rgba(255, 255, 255, 0.3)";
      ctx.lineWidth = 1;
      roundRect(ctx, box.x + 0.5, cutsLane.top + 0.5, box.w - 1, cutsLane.height - 1, CLIP_RADIUS);
      ctx.stroke();
      ctx.restore();
    }
    iconLabel(
      ctx,
      box,
      cutsLane,
      CUT_ICON[cut.reason],
      [`${CUT_LABEL[cut.reason]} ${(cut.end - cut.start).toFixed(1)}s`, CUT_LABEL[cut.reason]],
      cut.active ? CUT_TEXT[cut.reason] : "rgba(255, 255, 255, 0.5)",
      scene.sansFont,
    );
    // Trimmed cuts carry thin inner grips so edited bounds are recognisable.
    if (cut.trimmed && box.w > 12) {
      ctx.fillStyle = `rgba(${CUT_RGB[cut.reason]}, 0.9)`;
      roundRect(ctx, box.x + box.w - 6, cutsLane.top + 8, 2, cutsLane.height - 16, 1);
      ctx.fill();
    }
  }

  drawZooms(ctx, scene, toX, zoomLane, visible);
  drawCues(ctx, scene, toX, captionsLane, visible);
  drawEndMarker(ctx, scene, toX, height);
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

/** The lane's clip area: the trough minus its vertical inset. */
function inset(lane: LaneBox): LaneBox {
  return { id: lane.id, top: lane.top + CLIP_INSET, height: lane.height - CLIP_INSET * 2 };
}

/** "End" pill on the ruler and a faint line through the tracks where the take ends. */
function drawEndMarker(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  toX: (t: number) => number,
  height: number,
) {
  const x = Math.round(toX(scene.rawSec));
  if (!(scene.rawSec > 0) || x < 0 || x > scene.width + 1) return;
  const lineX = Math.min(x, scene.width - 1);
  ctx.fillStyle = "rgba(255, 255, 255, 0.18)";
  ctx.fillRect(lineX, RULER_HEIGHT - 4, 1, height - RULER_HEIGHT + 4);
  ctx.font = `600 10px ${scene.sansFont}`;
  const w = ctx.measureText("End").width + 12;
  // Centred on the line, or tucked to its left at the right edge of the view.
  const left = Math.min(lineX - w / 2, scene.width - w);
  ctx.fillStyle = "rgb(40, 40, 43)";
  roundRect(ctx, left, 6, w, 16, 8);
  ctx.fill();
  ctx.fillStyle = `rgba(${INK}, 0.6)`;
  ctx.textBaseline = "middle";
  ctx.fillText("End", left + 6, 14.5);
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
  if (px >= -8 && px <= width + 8) drawPlayhead(ctx, px, width, height, overlay.playhead, overlay.numFont);

  // Hover time chip on the ruler (drawn last so it sits above the playhead).
  if (overlay.hoverX !== null) {
    const t = view.start + overlay.hoverX / scale;
    const text = formatRulerTime(t, rulerStep(scale) / 5);
    ctx.font = `600 10px ${overlay.numFont}`;
    const w = ctx.measureText(text).width + 10;
    const x = Math.min(width - w, Math.max(0, overlay.hoverX - w / 2));
    ctx.fillStyle = "rgb(44, 44, 47)";
    roundRect(ctx, x, 5, w, 18, 9);
    ctx.fill();
    ctx.fillStyle = `rgba(${INK}, 0.95)`;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 5, 14.5);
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

  ctx.fillStyle = TROUGH_FILL;
  roundRect(ctx, 0, 0, width, height, 8);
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
  const major = rulerStep(scale, 88);
  const minor = major / 5;

  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  for (let t = Math.ceil(view.start / minor) * minor; t <= view.end + 1e-6; t += minor) {
    ctx.fillRect(Math.round(toX(t)), RULER_HEIGHT - 6, 1, 3);
  }

  ctx.font = `500 10.5px ${scene.numFont}`;
  ctx.textBaseline = "middle";
  // Start one step early so a label partly off the left edge still shows.
  for (let t = Math.floor(view.start / major) * major; t <= view.end + 1e-6; t += major) {
    const x = Math.round(toX(t));
    if (x >= 0 && x <= width) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
      ctx.fillRect(x, RULER_HEIGHT - 8, 1, 5);
    }
    if (t < 1e-6) continue; // the start needs no label
    const text = formatRulerTime(t, major);
    const textWidth = ctx.measureText(text).width;
    const left = x - textWidth / 2;
    if (left < 0 || left + textWidth > width) continue;
    ctx.fillStyle = `rgba(${INK}, 0.45)`;
    ctx.fillText(text, left, 12);
  }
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
  const maxHalf = lane.height / 2 - 6;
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

/** Playhead: a thin amber line through every track under an amber time pill. */
function drawPlayhead(
  ctx: CanvasRenderingContext2D,
  x: number,
  width: number,
  height: number,
  time: number,
  font: string,
) {
  const px = Math.round(x) + 0.5;
  ctx.fillStyle = `rgb(${AMBER})`;
  ctx.fillRect(px - 0.75, 16, 1.5, height - 16 - PAD_Y);

  const text = formatRulerTime(time, 0.5);
  ctx.font = `700 11px ${font}`;
  const w = ctx.measureText(text).width + 14;
  const left = Math.max(0, Math.min(width - w, px - w / 2));
  ctx.save();
  ctx.shadowColor = `rgba(${AMBER}, 0.35)`;
  ctx.shadowBlur = 10;
  ctx.fillStyle = `rgb(${AMBER})`;
  roundRect(ctx, left, 4, w, 20, 10);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = "rgba(40, 26, 0, 0.95)";
  ctx.textBaseline = "middle";
  ctx.fillText(text, left + 7, 14.5);
}

/**
 * One thumbnail at the clip's visible left edge (the frame at that time).
 * Returns where the clip's title should start.
 */
function drawThumb(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  scale: number,
  box: ClipBox,
  lane: LaneBox,
): number {
  const strip = scene.filmstrip;
  const pad = 5;
  const thumbH = lane.height - pad * 2;
  const thumbW = Math.round((thumbH * 16) / 9);
  const textX = box.labelX + 10;
  if (!strip || strip.frames.length === 0) return textX;
  // Only when the title still fits beside it.
  if (box.x + box.w - box.labelX < thumbW + pad * 2 + 56) return textX;
  const t = scene.view.start + (box.labelX + pad + thumbW / 2) / scale;
  const index = nearestFrameIndex(strip.frames, strip.interval, t);
  const frame = index >= 0 ? strip.frames[index] : null;
  if (!frame) return textX;
  const x = box.labelX + pad;
  const y = lane.top + pad;
  ctx.save();
  roundRect(ctx, x, y, thumbW, thumbH, 5);
  ctx.clip();
  ctx.imageSmoothingQuality = "medium";
  ctx.drawImage(frame, x, y, thumbW, thumbH);
  ctx.restore();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, thumbW - 1, thumbH - 1, 5);
  ctx.stroke();
  return x + thumbW + 10;
}

/** Two-line clip title (name, then duration), or the name alone when narrow. */
function clipTitle(
  ctx: CanvasRenderingContext2D,
  box: ClipBox,
  textX: number,
  lane: LaneBox,
  title: string,
  detail: string,
  scene: TimelineScene,
) {
  const room = box.x + box.w - textX - 6;
  ctx.textBaseline = "middle";
  ctx.font = `700 12px ${scene.sansFont}`;
  const titleW = ctx.measureText(title).width;
  if (titleW > room) {
    centredLabel(ctx, box, lane, [title.replace("Clip ", "")], "rgba(255, 255, 255, 0.95)", scene.sansFont);
    return;
  }
  const mid = lane.top + lane.height / 2;
  ctx.fillStyle = "rgba(255, 255, 255, 0.97)";
  ctx.fillText(title, textX, mid - 7);
  ctx.font = `500 11px ${scene.numFont}`;
  if (ctx.measureText(detail).width <= room) {
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fillText(detail, textX, mid + 8);
  }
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

/** An active cut: a vivid two-hue gradient with a soft top sheen. */
function vividBlock(
  ctx: CanvasRenderingContext2D,
  box: ClipBox,
  lane: LaneBox,
  [from, to]: [string, string],
  hovered: boolean,
) {
  const radius = Math.min(CLIP_RADIUS, box.w / 2);
  const fill = ctx.createLinearGradient(box.x, 0, box.x + Math.max(box.w, 60), 0);
  fill.addColorStop(0, `rgb(${from})`);
  fill.addColorStop(1, `rgb(${to})`);
  ctx.fillStyle = fill;
  roundRect(ctx, box.x, lane.top, box.w, lane.height, radius);
  ctx.fill();
  sheen(ctx, box, lane);
  if (hovered) {
    ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
    ctx.lineWidth = 1.5;
    roundRect(ctx, box.x + 0.75, lane.top + 0.75, box.w - 1.5, lane.height - 1.5, radius);
    ctx.stroke();
  }
}

/** A glossy highlight over the top half of a block. */
function sheen(ctx: CanvasRenderingContext2D, box: ClipBox, lane: LaneBox) {
  if (box.w < 4) return;
  ctx.save();
  roundRect(ctx, box.x, lane.top, box.w, lane.height, Math.min(CLIP_RADIUS, box.w / 2));
  ctx.clip();
  const gloss = ctx.createLinearGradient(0, lane.top, 0, lane.top + lane.height);
  gloss.addColorStop(0, "rgba(255, 255, 255, 0.22)");
  gloss.addColorStop(0.45, "rgba(255, 255, 255, 0.04)");
  gloss.addColorStop(1, "rgba(0, 0, 0, 0.08)");
  ctx.fillStyle = gloss;
  ctx.fillRect(box.x, lane.top, box.w, lane.height);
  ctx.restore();
}

/** Speed sections: a lime band along the bottom of the Take lane with an "N×" chip. */
function drawSpeeds(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  toX: (t: number) => number,
  lane: LaneBox,
  visible: (a: number, b: number) => boolean,
) {
  for (const section of scene.speeds) {
    if (!visible(section.start, section.end)) continue;
    const box = clipBox(toX(section.start), toX(section.end), scene.width, 2);
    if (!box) continue;
    const y = lane.top + lane.height - 7;
    ctx.fillStyle = `rgb(${LIME})`;
    roundRect(ctx, box.x + 2, y, Math.max(2, box.w - 4), 4, 2);
    ctx.fill();
    const text = `${section.speed}×`;
    ctx.font = `700 10px ${scene.numFont}`;
    const w = ctx.measureText(text).width + 22;
    if (box.x + box.w - box.labelX < w + 8) continue;
    const x = box.x + box.w - w - 4;
    ctx.fillStyle = `rgb(${LIME})`;
    roundRect(ctx, x, lane.top + 4, w, 16, 8);
    ctx.fill();
    drawIcon(ctx, "gauge", x + 4, lane.top + 6, 12, "rgb(26, 46, 5)");
    ctx.fillStyle = "rgb(26, 46, 5)";
    ctx.textBaseline = "middle";
    ctx.fillText(text, x + 18, lane.top + 12.5);
  }
}

/** Zoom lane: sky blocks with the magnification; removed zooms as dashed outlines. */
function drawZooms(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  toX: (t: number) => number,
  lane: LaneBox,
  visible: (a: number, b: number) => boolean,
) {
  if (scene.zooms.length === 0) {
    emptyHint(
      ctx,
      lane,
      scene.hasPointer ? "No clicks to zoom on in this take" : "Zooms appear for tab recordings made with the extension",
      scene.sansFont,
    );
    return;
  }
  for (const zoom of scene.zooms) {
    if (!visible(zoom.start, zoom.end)) continue;
    const box = clipBox(toX(zoom.start), toX(zoom.end), scene.width, 3);
    if (!box) continue;
    const hovered = zoom.id === scene.hoverZoomId;
    if (zoom.enabled) {
      vividBlock(ctx, box, lane, [ZOOM, SKY], hovered);
    } else {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = hovered ? "rgba(255, 255, 255, 0.75)" : `rgba(${ZOOM}, 0.45)`;
      ctx.lineWidth = 1;
      roundRect(ctx, box.x + 0.5, lane.top + 0.5, box.w - 1, lane.height - 1, CLIP_RADIUS);
      ctx.stroke();
      ctx.restore();
    }
    const scale = `${scene.zoomScale.toFixed(1)}×`;
    iconLabel(
      ctx,
      box,
      lane,
      "zoom",
      [`Zoom ${scale}`, scale],
      zoom.enabled ? "rgb(4, 36, 56)" : `rgba(${ZOOM}, 0.75)`,
      scene.sansFont,
    );
  }
}

/** Captions lane: one glass chip per cue with its text. */
function drawCues(
  ctx: CanvasRenderingContext2D,
  scene: TimelineScene,
  toX: (t: number) => number,
  lane: LaneBox,
  visible: (a: number, b: number) => boolean,
) {
  if (scene.cues.length === 0) {
    emptyHint(ctx, lane, "Captions appear here once the take is transcribed", scene.sansFont);
    return;
  }
  for (const cue of scene.cues) {
    if (!visible(cue.start, cue.end)) continue;
    const box = clipBox(toX(cue.start), toX(cue.end), scene.width, 2);
    if (!box) continue;
    const radius = Math.min(6, box.w / 2);
    const fill = ctx.createLinearGradient(0, lane.top, 0, lane.top + lane.height);
    fill.addColorStop(0, "rgba(255, 255, 255, 0.16)");
    fill.addColorStop(1, "rgba(255, 255, 255, 0.08)");
    ctx.fillStyle = fill;
    roundRect(ctx, box.x, lane.top, box.w, lane.height, radius);
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1;
    roundRect(ctx, box.x + 0.5, lane.top + 0.5, box.w - 1, lane.height - 1, radius);
    ctx.stroke();
    const room = box.x + box.w - box.labelX - 12;
    if (room < 28) continue;
    ctx.save();
    roundRect(ctx, box.x, lane.top, box.w, lane.height, radius);
    ctx.clip();
    ctx.font = `600 10.5px ${scene.sansFont}`;
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
    ctx.fillText(ellipsize(ctx, cue.text, room), box.labelX + 6, lane.top + lane.height / 2 + 0.5);
    ctx.restore();
  }
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, room: number): string {
  if (ctx.measureText(text).width <= room) return text;
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(`${text.slice(0, mid)}…`).width <= room) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? `${text.slice(0, lo).trimEnd()}…` : "";
}

function emptyHint(ctx: CanvasRenderingContext2D, lane: LaneBox, text: string, font: string) {
  ctx.font = `500 10.5px ${font}`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 255, 255, 0.32)";
  ctx.fillText(text, 12, lane.top + lane.height / 2 + 0.5);
}

/** Icon then label, centred in the visible part of a block; the icon alone when narrow. */
function iconLabel(
  ctx: CanvasRenderingContext2D,
  box: ClipBox,
  lane: LaneBox,
  icon: TimelineIcon,
  candidates: string[],
  color: string,
  font: string,
) {
  const room = box.x + box.w - box.labelX;
  const iconSize = 12;
  const mid = lane.top + lane.height / 2;
  ctx.font = `700 11px ${font}`;
  ctx.textBaseline = "middle";
  for (const text of candidates) {
    const total = iconSize + 5 + ctx.measureText(text).width;
    if (total + 14 <= room) {
      const x = box.labelX + (room - total) / 2;
      drawIcon(ctx, icon, x, mid - iconSize / 2, iconSize, color);
      ctx.fillStyle = color;
      ctx.fillText(text, x + iconSize + 5, mid + 0.5);
      return;
    }
  }
  if (room >= iconSize + 8) drawIcon(ctx, icon, box.labelX + (room - iconSize) / 2, mid - iconSize / 2, iconSize, color);
}

function ghost(
  ctx: CanvasRenderingContext2D,
  x0: number,
  x1: number,
  lane: LaneBox,
  width: number,
  rgb: string | null = null,
) {
  const a = Math.max(-8, x0);
  const b = Math.min(width + 8, x1);
  if (b - a <= 0.5) return;
  ctx.save();
  roundRect(ctx, a + CLIP_GAP, lane.top, Math.max(1, b - a - CLIP_GAP * 2), lane.height, CLIP_RADIUS);
  ctx.clip();
  ctx.fillStyle = rgb ? `rgba(${rgb}, 0.05)` : "rgba(255, 255, 255, 0.022)";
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

/** Draws the first candidate label that fits, centred in the visible part of the block. */
function centredLabel(
  ctx: CanvasRenderingContext2D,
  box: ClipBox,
  lane: LaneBox,
  candidates: string[],
  color: string,
  font: string,
) {
  const left = box.labelX;
  const room = box.x + box.w - left;
  ctx.font = `700 11px ${font}`;
  ctx.textBaseline = "middle";
  for (const text of candidates) {
    const textWidth = ctx.measureText(text).width;
    if (textWidth + 12 <= room) {
      ctx.fillStyle = color;
      ctx.fillText(text, left + (room - textWidth) / 2, lane.top + lane.height / 2 + 0.5);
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
  if (!lane || lane.id === "zoom" || lane.id === "captions") return null;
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

/** Maps a pointer position to a cut (Cuts lane), a zoom (Zoom lane), or a scrub time. */
export function hitTest(
  x: number,
  y: number,
  width: number,
  view: View,
  cuts: readonly CutSpan[],
  zooms: readonly TimelineZoom[] = [],
): TimelineHit {
  const scale = pxPerSec(view, width);
  const time = scale > 0 ? Math.max(view.start, Math.min(view.end, view.start + x / scale)) : view.start;
  const lane = LANES.find((box) => y >= box.top && y <= box.top + box.height);
  if (lane && scale > 0) {
    const slop = 3 / scale;
    if (lane.id === "cuts") {
      const cut = cuts.find((c) => time >= c.start - slop && time <= c.end + slop);
      if (cut) return { kind: "cut", cut };
    } else if (lane.id === "zoom") {
      const zoom = zooms.find((z) => time >= z.start - slop && time <= z.end + slop);
      if (zoom) return { kind: "zoom", zoom };
    }
  }
  return { kind: "scrub", time };
}

export type TimelineHit =
  | { kind: "cut"; cut: CutSpan }
  | { kind: "zoom"; zoom: TimelineZoom }
  | { kind: "scrub"; time: number };
