"use client";

import {
  AudioLines,
  Captions,
  Film,
  LocateFixed,
  Maximize2,
  Pause,
  Play,
  Redo2,
  Scissors,
  SkipBack,
  SkipForward,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType, CSSProperties } from "react";
import { MIN_CUT_SEC } from "@/lib/detectors/cut-merger";
import { formatElapsed } from "@/lib/format-elapsed";
import { loadFilmstrip, releaseFilmstrip, type Filmstrip } from "@/lib/timeline/filmstrip";
import { NUDGE_COARSE_SEC, NUDGE_FRAME_SEC, edgeTime, nearestEdge, nudgeTrim } from "@/lib/timeline/edges";
import { buildPeakPyramid } from "@/lib/timeline/peaks";
import { rawToFinal } from "@/lib/timeline/skip";
import {
  centerOn,
  clampView,
  fitView,
  formatRulerTime,
  followTarget,
  frameRange,
  panBy,
  pxPerSec,
  spanForFraction,
  stepView,
  timeToX,
  xToTime,
  zoomAt,
  zoomFraction,
  type View,
} from "@/lib/timeline/viewport";
import {
  LANES,
  MINIMAP_HEIGHT,
  TIMELINE_HEIGHT,
  drawMinimap,
  drawTimelineOverlay,
  drawTimelineStatic,
  LANE_RGB,
  hitEdge,
  hitTest,
  type EdgeTarget,
  type TimelineLane,
  type TimelineZoom,
} from "@/lib/timeline/waveform-renderer";
import { useCameraPlan } from "@/components/use-camera-plan";
import { useCaptions } from "@/components/use-captions";
import type { CutReason } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";
import { Tip } from "@/components/tip";

const REASON: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle screen",
  retake: "Retake",
  manual: "Manual cut",
};

const LANE_META: Record<
  TimelineLane,
  {
    label: string;
    tint: string;
    icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  }
> = {
  cuts: { label: "Cuts", tint: "text-amber", icon: Scissors },
  take: { label: "Take", tint: "text-primary", icon: Film },
  audio: { label: "Audio", tint: "text-teal", icon: AudioLines },
  zoom: { label: "Zoom", tint: "text-[#38BDF8]", icon: ZoomIn },
  captions: { label: "Captions", tint: "text-ink", icon: Captions },
};

const BUTTON_ZOOM = 1.6;
const WHEEL_ZOOM_RATE = 0.0022;
const EDGE_HANDLE_PX = 7;
/** Trim drags snap to the playhead and other cut edges within this distance. */
const SNAP_PX = 6;
const AUTO_PAN_PX = 16;
const AUTO_PAN_STEP = 8;
/** Keyboard nudges closer together than this share one undo step. */
const KEY_BURST_MS = 800;

type MinimapDrag = { mode: "pan" | "left" | "right"; offset: number } | null;

/**
 * Zoomable multitrack timeline.
 *
 * Rendering: a static canvas (ruler, lanes, clips, waveform for the visible
 * range) redrawn when the edit or the view changes, and an overlay canvas
 * (playhead, mark, hover line) redrawn per frame. Both share one rAF.
 * Waveform peaks come from a multi-resolution table, so any zoom level reads
 * only a few cells per bar.
 *
 * Motion: button/fit/follow/minimap-jump zooms animate with a retargetable
 * exponential approach (interruptions blend, never restart). Wheel, pinch,
 * slider and drags track input directly. Keyboard zooms are instant.
 */
export function TimelinePanel({
  onSeek,
  onScrub,
  onScrubStart,
  onToggle,
  onCutHere,
}: {
  onSeek: (time: number) => void;
  onScrub: (time: number) => void;
  onScrubStart: () => void;
  onToggle: () => void;
  onCutHere: () => void;
}) {
  const review = useStudioStore((state) => state.review);
  const cutList = useStudioStore((state) => state.cutList);
  const toggleCut = useStudioStore((state) => state.toggleCut);
  const setTrim = useStudioStore((state) => state.setTrim);
  const checkpoint = useStudioStore((state) => state.checkpoint);
  const selectedEdge = useStudioStore((state) => state.selectedEdge);
  const setSelectedEdge = useStudioStore((state) => state.setSelectedEdge);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const zoomSettings = useStudioStore((state) => state.zoom);
  const setZoom = useStudioStore((state) => state.setZoom);
  const speeds = useStudioStore((state) => state.frameEdits.speeds);
  const { plan } = useCameraPlan();
  const { cues } = useCaptions();
  const zooms = useMemo<TimelineZoom[]>(() => {
    if (!plan) return [];
    const disabled = new Set(zoomSettings.disabledIds);
    return plan.segments.map((segment) => ({
      id: segment.id,
      start: segment.start,
      end: segment.end,
      enabled: zoomSettings.enabled && !disabled.has(segment.id),
    }));
  }, [plan, zoomSettings.enabled, zoomSettings.disabledIds]);
  const hasPointer = Boolean(review?.manifest.pointer);

  const wrapRef = useRef<HTMLDivElement>(null);
  const staticRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const minimapRef = useRef<HTMLCanvasElement>(null);
  const brushRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLInputElement>(null);
  const zoomLabelRef = useRef<HTMLSpanElement>(null);
  const zoomInRef = useRef<HTMLButtonElement>(null);
  const zoomOutRef = useRef<HTMLButtonElement>(null);

  const [width, setWidth] = useState(0);
  const [fonts, setFonts] = useState({ sans: "sans-serif", num: "sans-serif" });
  const [hoverCut, setHoverCut] = useState<{
    id: string;
    x: number;
    label: string;
  } | null>(null);
  const [edge, setEdge] = useState<EdgeTarget | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const lastNudgeAt = useRef(0);
  const trimRef = useRef<{ id: string; side: "start" | "end" } | null>(null);
  const [follow, setFollow] = useState(true);

  const rawSec = cutList?.rawSec ?? 0;
  const selectedCut = selectedEdge ? (cutList?.cuts.find((cut) => cut.id === selectedEdge.id) ?? null) : null;
  // Pointer hover/drag wins; otherwise show the keyboard-selected edge.
  const activeEdge: EdgeTarget | null =
    edge ?? (selectedEdge && selectedCut ? { ...selectedEdge, dragging: false, selected: true } : null);
  const pyramid = useMemo(() => buildPeakPyramid(review?.audioEnvelope ?? []), [review?.audioEnvelope]);

  // Mutable render state lives in refs so per-frame work never re-renders React.
  const viewRef = useRef<View>({ start: 0, end: 0 });
  const targetRef = useRef<View | null>(null);
  const hoverXRef = useRef<number | null>(null);
  const followRef = useRef(true);
  const rafRef = useRef(0);
  const lastFrameRef = useRef(0);
  const staticDirtyRef = useRef(true);
  const minimapDirtyRef = useRef(true);
  const reducedMotion = useRef(false);
  const filmstripRef = useRef<Filmstrip | null>(null);
  const sceneRef = useRef({
    rawSec,
    width,
    fonts,
    pyramid,
    cutList,
    review,
    hoverCutId: null as string | null,
    activeEdge: null as EdgeTarget | null,
    zooms,
    zoomScale: zoomSettings.scale,
    cues,
    speeds,
    hasPointer,
  });

  useEffect(() => {
    sceneRef.current = {
      rawSec,
      width,
      fonts,
      pyramid,
      cutList,
      review,
      hoverCutId: hoverCut?.id ?? null,
      activeEdge,
      zooms,
      zoomScale: zoomSettings.scale,
      cues,
      speeds,
      hasPointer,
    };
  });

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    reducedMotion.current = query.matches;
    const onChange = () => {
      reducedMotion.current = query.matches;
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    followRef.current = follow;
  }, [follow]);

  useEffect(() => {
    const css = getComputedStyle(document.body);
    const sans = css.getPropertyValue("--font-manrope").trim();
    const num = css.getPropertyValue("--font-inter").trim();
    const id = requestAnimationFrame(() => setFonts({ sans: sans || "sans-serif", num: num || "sans-serif" }));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  // The frame function lives in a ref and is reached through a stable `tick`, so
  // the loop can reschedule itself without a self-referencing callback.
  const frameRef = useRef<((now: number) => void) | null>(null);
  const tick = useCallback((now: number) => frameRef.current?.(now), []);

  /** One rAF does everything: animation step, static (if dirty), overlay, chrome. */
  useEffect(() => {
    frameRef.current = (now: number) => {
      rafRef.current = 0;
      const scene = sceneRef.current;
      const { width: w, rawSec: raw } = scene;
      if (w <= 0 || raw <= 0 || !scene.cutList || !scene.review) return;
      const dpr = window.devicePixelRatio || 1;

      let animating = false;
      const target = targetRef.current;
      if (target) {
        const dt = lastFrameRef.current ? Math.min(64, now - lastFrameRef.current) : 16;
        const step = stepView(viewRef.current, target, dt, w);
        viewRef.current = step.view;
        staticDirtyRef.current = true;
        if (step.done) targetRef.current = null;
        else animating = true;
      }
      lastFrameRef.current = animating ? now : 0;
      const view = viewRef.current;

      if (staticDirtyRef.current) {
        staticDirtyRef.current = false;
        const ctx = prepare(staticRef.current, w, TIMELINE_HEIGHT, dpr);
        if (ctx) {
          drawTimelineStatic(ctx, {
            width: w,
            height: TIMELINE_HEIGHT,
            dpr,
            view,
            peaks: scene.pyramid,
            hopSec: scene.review.manifest.hopSec,
            rawSec: raw,
            cuts: scene.cutList.cuts,
            kept: scene.cutList.kept,
            hoverCutId: scene.hoverCutId,
            sansFont: scene.fonts.sans,
            numFont: scene.fonts.num,
            filmstrip: filmstripRef.current,
            activeEdge: scene.activeEdge,
            zooms: scene.zooms,
            zoomScale: scene.zoomScale,
            hoverZoomId: scene.hoverCutId?.startsWith("zoom:") ? scene.hoverCutId.slice(5) : null,
            cues: scene.cues,
            speeds: scene.speeds,
            hasPointer: scene.hasPointer,
          });
        }
      }

      if (minimapDirtyRef.current) {
        minimapDirtyRef.current = false;
        const ctx = prepare(minimapRef.current, w, MINIMAP_HEIGHT, dpr);
        if (ctx) {
          drawMinimap(ctx, {
            width: w,
            height: MINIMAP_HEIGHT,
            dpr,
            rawSec: raw,
            peaks: scene.pyramid,
            hopSec: scene.review.manifest.hopSec,
            cuts: scene.cutList.cuts,
            kept: scene.cutList.kept,
          });
        }
      }

      const state = useStudioStore.getState();
      const overlayCtx = prepare(overlayRef.current, w, TIMELINE_HEIGHT, dpr);
      if (overlayCtx) {
        drawTimelineOverlay(overlayCtx, {
          width: w,
          height: TIMELINE_HEIGHT,
          dpr,
          view,
          playhead: state.currentTime,
          markIn: state.markIn,
          hoverX: hoverXRef.current,
          numFont: scene.fonts.num,
        });
      }

      // Chrome: brush, slider and readout, updated imperatively.
      const brush = brushRef.current;
      if (brush) {
        brush.style.left = `${(view.start / raw) * 100}%`;
        brush.style.width = `${((view.end - view.start) / raw) * 100}%`;
      }
      const fraction = zoomFraction(view, raw, w);
      const slider = sliderRef.current;
      if (slider) {
        if (document.activeElement !== slider) slider.value = String(fraction);
        slider.style.setProperty("--p", String(fraction));
      }
      if (zoomLabelRef.current) {
        const ratio = raw / Math.max(1e-9, view.end - view.start);
        zoomLabelRef.current.textContent = `${ratio < 10 ? ratio.toFixed(1) : Math.round(ratio)}×`;
      }
      if (zoomOutRef.current) zoomOutRef.current.disabled = fraction <= 0.001;
      if (zoomInRef.current) zoomInRef.current.disabled = fraction >= 0.999;

      if (animating) rafRef.current = requestAnimationFrame(tick);
    };
  }, [tick]);

  const schedule = useCallback(() => {
    if (!rafRef.current) rafRef.current = requestAnimationFrame(tick);
  }, [tick]);

  /** The view an input should build on: the animation's destination if one is running. */
  const baseView = useCallback(() => targetRef.current ?? viewRef.current, []);

  /** Moves the view. Animated changes retarget smoothly; direct ones apply now. */
  const setView = useCallback(
    (next: View, animate: boolean) => {
      const { rawSec: raw, width: w } = sceneRef.current;
      const clamped = clampView(next, raw, w);
      if (animate && !reducedMotion.current) {
        targetRef.current = clamped;
      } else {
        targetRef.current = null;
        viewRef.current = clamped;
      }
      staticDirtyRef.current = true;
      schedule();
    },
    [schedule],
  );

  // Filmstrip: decode thumbnails in the background; the lane fills in as they arrive.
  useEffect(() => {
    if (!review || !(rawSec > 0)) return;
    const controller = new AbortController();
    let latest: Filmstrip | null = null;
    void loadFilmstrip(
      review.media,
      rawSec,
      (strip) => {
        latest = strip;
        filmstripRef.current = strip;
        staticDirtyRef.current = true;
        schedule();
      },
      controller.signal,
    );
    return () => {
      controller.abort();
      if (filmstripRef.current === latest) filmstripRef.current = null;
      releaseFilmstrip(latest);
    };
  }, [review, rawSec, schedule]);

  // New take: fit the whole take.
  useEffect(() => {
    viewRef.current = fitView(rawSec);
    targetRef.current = null;
    staticDirtyRef.current = true;
    minimapDirtyRef.current = true;
    schedule();
  }, [review?.mediaUrl, rawSec, schedule]);

  // Edits, size, fonts: redraw static + minimap. Runs after the scene ref effect.
  useEffect(() => {
    viewRef.current = clampView(viewRef.current, rawSec, width);
    staticDirtyRef.current = true;
    minimapDirtyRef.current = true;
    schedule();
  }, [cutList, width, fonts, pyramid, rawSec, zooms, cues, speeds, zoomSettings.scale, schedule]);

  useEffect(() => {
    staticDirtyRef.current = true;
    schedule();
  }, [hoverCut?.id, edge, selectedEdge, cutList, schedule]);

  // Playhead + mark from the store, outside React; follow pages the view.
  useEffect(() => {
    return useStudioStore.subscribe((state, previous) => {
      if (state.currentTime === previous.currentTime && state.markIn === previous.markIn) return;
      if (followRef.current && state.playing) {
        const { rawSec: raw, width: w } = sceneRef.current;
        const next = followTarget(baseView(), state.currentTime, raw, w);
        if (next) setView(next, true);
      }
      schedule();
    });
  }, [baseView, schedule, setView]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const zoomBy = useCallback(
    (factor: number, animate: boolean, anchorX?: number) => {
      const { rawSec: raw, width: w } = sceneRef.current;
      const base = baseView();
      const playX = timeToX(base, w, useStudioStore.getState().currentTime);
      const anchor = anchorX ?? (playX >= 0 && playX <= w ? playX : w / 2);
      setView(zoomAt(base, factor, anchor, raw, w), animate);
    },
    [baseView, setView],
  );

  const fit = useCallback((animate: boolean) => setView(fitView(sceneRef.current.rawSec), animate), [setView]);

  /** Seeks to the previous/next cut and brings it into view. */
  const jumpCut = useCallback(
    (direction: -1 | 1) => {
      const state = useStudioStore.getState();
      const cuts = state.cutList?.cuts ?? [];
      const t = state.currentTime;
      const target =
        direction > 0
          ? cuts.find((cut) => cut.start > t + 0.05)
          : [...cuts].reverse().find((cut) => cut.start < t - 0.05);
      if (!target) return;
      onSeek(target.start);
      const { rawSec: raw, width: w } = sceneRef.current;
      const view = baseView();
      if (target.start < view.start || target.start > view.end) setView(centerOn(view, target.start, raw, w), true);
    },
    [baseView, onSeek, setView],
  );

  // Wheel: Ctrl/⌘ or trackpad pinch zooms at the cursor; horizontal or Shift pans.
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      const { rawSec: raw, width: w } = sceneRef.current;
      if (raw <= 0 || w <= 0) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? w : 1;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault();
        setView(zoomAt(baseView(), Math.exp(-event.deltaY * unit * WHEEL_ZOOM_RATE), x, raw, w), false);
        return;
      }
      const view = baseView();
      const zoomed = view.end - view.start < raw - 1e-6;
      let dx = event.deltaX * unit;
      if (event.shiftKey && dx === 0) dx = event.deltaY * unit;
      if (dx === 0 && zoomed) dx = event.deltaY * unit;
      if (dx === 0 || !zoomed) return;
      event.preventDefault();
      setView(panBy(view, dx, raw, w), false);
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [baseView, setView, review]);

  /** Selects the edge nearest the playhead (or the other side of the selected cut) and shows it. */
  const selectEdge = useCallback(
    (otherSide: boolean) => {
      const state = useStudioStore.getState();
      const cuts = state.cutList?.cuts ?? [];
      const current = state.selectedEdge;
      const next =
        otherSide && current && cuts.some((cut) => cut.id === current.id)
          ? {
              id: current.id,
              side: current.side === "start" ? ("end" as const) : ("start" as const),
            }
          : nearestEdge(cuts, state.currentTime);
      if (!next) return;
      const cut = cuts.find((c) => c.id === next.id);
      if (!cut) return;
      state.setSelectedEdge(next);
      const t = edgeTime(cut, next.side);
      onSeek(t);
      const { rawSec: raw, width: w } = sceneRef.current;
      const view = baseView();
      if (t < view.start || t > view.end) setView(centerOn(view, t, raw, w), false);
      setAnnouncement(`${REASON[cut.reason]} ${next.side} selected at ${formatRulerTime(t, 0.05)}`);
    },
    [baseView, onSeek, setView],
  );

  /** Moves the selected edge; a burst of nudges is one undo step. */
  const nudge = useCallback(
    (direction: -1 | 1, coarse: boolean) => {
      const state = useStudioStore.getState();
      const selected = state.selectedEdge;
      const cut = state.cutList?.cuts.find((c) => c.id === selected?.id);
      if (!selected || !cut) return;
      const now = performance.now();
      if (now - lastNudgeAt.current > KEY_BURST_MS) state.checkpoint();
      lastNudgeAt.current = now;
      state.setTrim(
        selected.id,
        nudgeTrim(cut, selected.side, direction * (coarse ? NUDGE_COARSE_SEC : NUDGE_FRAME_SEC)),
      );
      // Report and seek to what was applied (neighbours and length may clamp it).
      const applied = useStudioStore.getState().cutList?.cuts.find((c) => c.id === selected.id) ?? cut;
      const t = edgeTime(applied, selected.side);
      onSeek(t);
      const { rawSec: raw, width: w } = sceneRef.current;
      const view = baseView();
      if (t < view.start || t > view.end) setView(centerOn(view, t, raw, w), false);
      setAnnouncement(
        `${REASON[applied.reason]} ${selected.side} at ${formatRulerTime(t, 0.05)}, ${(applied.end - applied.start).toFixed(2)} seconds`,
      );
    },
    [baseView, onSeek, setView],
  );

  // Keyboard: instant (no animation for keyboard-initiated actions).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const state = useStudioStore.getState();
      if (state.exportState.status === "running" || isTypingTarget(event.target)) return;

      // Alt/⌥ + ←/→ nudges the selected edge (Shift = coarse). Repeat is allowed.
      if (
        event.altKey &&
        !event.metaKey &&
        !event.ctrlKey &&
        (event.key === "ArrowLeft" || event.key === "ArrowRight")
      ) {
        if (!state.selectedEdge) return;
        event.preventDefault();
        nudge(event.key === "ArrowLeft" ? -1 : 1, event.shiftKey);
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "e" || event.key === "E") {
        if (event.repeat) return;
        event.preventDefault();
        selectEdge(event.shiftKey);
        return;
      }
      // Esc cancels a pending mark-in first (handled by the workspace); then deselects.
      if (event.key === "Escape" && state.markIn === null && state.selectedEdge) {
        event.preventDefault();
        state.setSelectedEdge(null);
        setAnnouncement("Edge deselected");
        return;
      }
      if (event.key === "=" || event.key === "+") {
        event.preventDefault();
        zoomBy(BUTTON_ZOOM, false);
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        zoomBy(1 / BUTTON_ZOOM, false);
      } else if (event.key === "\\") {
        event.preventDefault();
        fit(false);
      } else if (event.key === "[") {
        event.preventDefault();
        jumpCut(-1);
      } else if (event.key === "]") {
        event.preventDefault();
        jumpCut(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fit, jumpCut, nudge, selectEdge, zoomBy]);

  // Pointer state for scrub + two-finger pinch on the overlay.
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const scrubbing = useRef(false);
  const pinch = useRef<{ dist: number; mid: number } | null>(null);
  const minimapDrag = useRef<MinimapDrag>(null);

  if (!review || !cutList) return null;

  const local = (event: React.PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
      w: rect.width,
    };
  };

  const pinchState = () => {
    const [a, b] = [...pointers.current.values()];
    if (!a || !b) return null;
    return { dist: Math.hypot(a.x - b.x, a.y - b.y), mid: (a.x + b.x) / 2 };
  };

  /**
   * One trim-drag step: auto-pans near the view's edges, snaps to the playhead
   * and other cut edges within SNAP_PX (Shift disables snapping), and writes
   * the trim live. The checkpoint was taken on pointer-down.
   */
  const toggleZoom = (id: string) => {
    if (!zoomSettings.enabled) {
      // Auto-zoom was off: turn it back on with only this zoom.
      setZoom({ enabled: true, disabledIds: zooms.map((zoom) => zoom.id).filter((other) => other !== id) });
      return;
    }
    const removed = zoomSettings.disabledIds.includes(id);
    setZoom({
      disabledIds: removed
        ? zoomSettings.disabledIds.filter((other) => other !== id)
        : [...zoomSettings.disabledIds, id],
    });
  };

  const dragTrim = (x: number, w: number, noSnap: boolean) => {
    const drag = trimRef.current;
    const state = useStudioStore.getState();
    const cut = state.cutList?.cuts.find((c) => c.id === drag?.id);
    if (!drag || !cut) return;

    let view = viewRef.current;
    if (x < AUTO_PAN_PX || x > w - AUTO_PAN_PX) {
      view = panBy(view, x < AUTO_PAN_PX ? -AUTO_PAN_STEP : AUTO_PAN_STEP, rawSec, w);
      setView(view, false);
    }
    let t = Math.max(0, Math.min(rawSec, xToTime(view, w, x)));
    if (!noSnap) {
      const scale = pxPerSec(view, w);
      const candidates = [state.currentTime, 0, rawSec];
      for (const other of state.cutList?.cuts ?? []) {
        if (other.id !== cut.id) candidates.push(other.start, other.end);
      }
      let best = SNAP_PX / Math.max(scale, 1e-9);
      for (const candidate of candidates) {
        const distance = Math.abs(candidate - t);
        if (distance < best) {
          best = distance;
          t = candidate;
        }
      }
    }
    const trim =
      drag.side === "start"
        ? { start: Math.min(t, cut.end - MIN_CUT_SEC), end: cut.end }
        : { start: cut.start, end: Math.max(t, cut.start + MIN_CUT_SEC) };
    setTrim(drag.id, trim);
    // Report what was applied (after neighbour/length clamping), not the raw pointer time.
    const applied = useStudioStore.getState().cutList?.cuts.find((c) => c.id === drag.id) ?? cut;
    hoverXRef.current = x;
    setHoverCut({
      id: cut.id,
      x,
      label: `${REASON[cut.reason]} ${(applied.end - applied.start).toFixed(2)}s, ${formatElapsed(applied.start * 1000)} to ${formatElapsed(applied.end * 1000)}`,
    });
    schedule();
  };

  const minimapTime = (event: React.PointerEvent<HTMLElement>) => {
    const { x, w } = local(event);
    return Math.max(0, Math.min(rawSec, (x / Math.max(1, w)) * rawSec));
  };

  return (
    <div className="@container flex flex-col overflow-hidden rounded-panel border border-hairline bg-surface">
      {/* Toolbar: edit tools, transport, view */}
      <div className="grid grid-cols-1 items-center gap-3 border-b border-hairline px-3 py-3 @3xl:grid-cols-[1fr_auto_1fr]">
        <EditTools onCutHere={onCutHere} />
        <Transport onToggle={onToggle} onPrev={() => jumpCut(-1)} onNext={() => jumpCut(1)} />
        <div className="flex items-center gap-2 @3xl:justify-end">
          <Tip label="Keep the playhead in view during playback">
            <button
              type="button"
              className="tl-btn tl-btn-icon"
              aria-pressed={follow}
              aria-label="Follow playhead"
              onClick={() => setFollow((value) => !value)}
            >
              <LocateFixed size={15} aria-hidden />
            </button>
          </Tip>
          <div className="tl-field">
            <Tip label="Zoom out ( − )">
              <button
                ref={zoomOutRef}
                type="button"
                className="tl-btn"
                onClick={() => zoomBy(1 / BUTTON_ZOOM, true)}
                aria-label="Zoom out"
              >
                <ZoomOut size={14} aria-hidden />
              </button>
            </Tip>
            <input
              ref={sliderRef}
              type="range"
              className="studio-range w-16 @5xl:w-24"
              min={0}
              max={1}
              step={0.001}
              defaultValue={0}
              aria-label="Timeline zoom"
              style={{ "--p": 0, "--tick": 0 } as CSSProperties}
              onChange={(event) => {
                const { rawSec: raw, width: w } = sceneRef.current;
                const span = spanForFraction(Number(event.target.value), raw, w);
                const base = baseView();
                const t = useStudioStore.getState().currentTime;
                const anchor = t >= base.start && t <= base.end ? t : (base.start + base.end) / 2;
                const fraction = (anchor - base.start) / Math.max(1e-9, base.end - base.start);
                setView(
                  {
                    start: anchor - fraction * span,
                    end: anchor + (1 - fraction) * span,
                  },
                  false,
                );
              }}
            />
            <Tip label="Zoom in ( + )">
              <button
                ref={zoomInRef}
                type="button"
                className="tl-btn"
                onClick={() => zoomBy(BUTTON_ZOOM, true)}
                aria-label="Zoom in"
              >
                <ZoomIn size={14} aria-hidden />
              </button>
            </Tip>
            <span ref={zoomLabelRef} className="font-num w-8 text-right text-[11px] tabular-nums text-muted-foreground">
              1.0×
            </span>
          </div>
          <Tip label="Fit the whole take ( \ )">
            <button
              type="button"
              className="tl-btn tl-btn-icon"
              onClick={() => fit(true)}
              aria-label="Fit the whole take"
            >
              <Maximize2 size={15} aria-hidden />
            </button>
          </Tip>
          <span className="sr-only" aria-live="polite">
            {announcement}
          </span>
        </div>
      </div>

      {/* Lanes */}
      <div className="flex">
        <ul className="relative w-11 shrink-0" style={{ height: TIMELINE_HEIGHT }} aria-hidden>
          {LANES.map((lane) => {
            const meta = LANE_META[lane.id];
            const Icon = meta.icon;
            return (
              <li
                key={lane.id}
                className="absolute inset-x-0 flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold text-muted-foreground"
                style={{ top: lane.top, height: lane.height }}
                title={meta.label}
              >
                <span
                  className={`grid h-6 w-6 place-items-center rounded-[7px] ${meta.tint}`}
                  style={{ background: `rgba(${LANE_RGB[lane.id]}, 0.14)` }}
                >
                  <Icon size={13} aria-hidden />
                </span>
                {lane.height >= 44 ? <span>{meta.label}</span> : null}
              </li>
            );
          })}
        </ul>

        <div className="relative min-w-0 flex-1 select-none pr-3" style={{ height: TIMELINE_HEIGHT }}>
          <div ref={wrapRef} className="relative h-full w-full">
            <canvas ref={staticRef} className="absolute inset-0 h-full w-full" aria-hidden />
            <canvas
              ref={overlayRef}
              className={`absolute inset-0 h-full w-full touch-none ${
                busy
                  ? "pointer-events-none opacity-60"
                  : edge
                    ? "cursor-ew-resize"
                    : hoverCut
                      ? "cursor-pointer"
                      : "cursor-crosshair"
              }`}
              role="img"
              aria-label="Timeline. Click a clip in the Cuts lane to restore or re-cut, or a zoom in the Zoom lane to remove or restore it; drag a cut's edge to trim it; drag elsewhere to scrub; Ctrl or Cmd plus scroll to zoom."
              onPointerDown={(event) => {
                const { x, y, w } = local(event);
                pointers.current.set(event.pointerId, { x, y });
                event.currentTarget.setPointerCapture(event.pointerId);
                if (pointers.current.size === 2) {
                  scrubbing.current = false;
                  pinch.current = pinchState();
                  return;
                }
                // Edges win over bodies: grab a cut edge to trim it.
                const grab = hitEdge(x, y, w, viewRef.current, cutList.cuts);
                if (grab) {
                  checkpoint(); // one undo step per drag
                  trimRef.current = { id: grab.cut.id, side: grab.side };
                  setEdge({ id: grab.cut.id, side: grab.side, dragging: true });
                  return;
                }
                const hit = hitTest(x, y, w, viewRef.current, cutList.cuts, zooms);
                setSelectedEdge(null);
                if (hit.kind === "cut") {
                  toggleCut(hit.cut.id);
                  return;
                }
                if (hit.kind === "zoom") {
                  toggleZoom(hit.zoom.id);
                  return;
                }
                scrubbing.current = true;
                onScrubStart();
                onSeek(hit.time);
              }}
              onDoubleClick={(event) => {
                // Double-click the Take/Audio lanes: frame the cut or clip under the pointer.
                const rect = event.currentTarget.getBoundingClientRect();
                const x = event.clientX - rect.left;
                const y = event.clientY - rect.top;
                const hit = hitTest(x, y, rect.width, viewRef.current, cutList.cuts, zooms);
                if (hit.kind !== "scrub") return;
                const t = hit.time;
                const span =
                  cutList.cuts.find((cut) => cut.active && t >= cut.start && t <= cut.end) ??
                  cutList.kept.find((kept) => t >= kept.start && t <= kept.end);
                if (span) setView(frameRange(span.start, span.end, rawSec, rect.width), true);
              }}
              onPointerMove={(event) => {
                const { x, y, w } = local(event);
                if (pointers.current.has(event.pointerId)) pointers.current.set(event.pointerId, { x, y });

                if (pinch.current && pointers.current.size >= 2) {
                  const next = pinchState();
                  if (next && pinch.current.dist > 0) {
                    const zoomed = zoomAt(viewRef.current, next.dist / pinch.current.dist, next.mid, rawSec, w);
                    setView(panBy(zoomed, pinch.current.mid - next.mid, rawSec, w), false);
                    pinch.current = next;
                  }
                  return;
                }

                if (trimRef.current) {
                  dragTrim(x, w, event.shiftKey);
                  return;
                }

                const view = viewRef.current;
                if (scrubbing.current) onScrub(Math.max(0, Math.min(rawSec, xToTime(view, w, x))));

                hoverXRef.current = x;
                if (!scrubbing.current) {
                  const grab = hitEdge(x, y, w, view, cutList.cuts);
                  setEdge((current) =>
                    grab
                      ? current?.id === grab.cut.id && current.side === grab.side
                        ? current
                        : { id: grab.cut.id, side: grab.side, dragging: false }
                      : null,
                  );
                  if (grab) {
                    setHoverCut({
                      id: grab.cut.id,
                      x,
                      label: `Drag to trim the ${grab.side === "start" ? "start" : "end"}`,
                    });
                    schedule();
                    return;
                  }
                }
                const hit = hitTest(x, y, w, view, cutList.cuts, zooms);
                if (hit.kind === "zoom") {
                  const zoom = hit.zoom;
                  const id = `zoom:${zoom.id}`;
                  const label = `Zoom ${zoomSettings.scale.toFixed(1)}×, ${formatElapsed(zoom.start * 1000)} to ${formatElapsed(
                    zoom.end * 1000,
                  )}, ${zoom.enabled ? "click to remove" : "removed, click to restore"}`;
                  setHoverCut((current) =>
                    current?.id === id && Math.abs(current.x - x) < 1 ? current : { id, x, label },
                  );
                } else if (hit.kind === "cut") {
                  const cut = hit.cut;
                  const label = `${REASON[cut.reason]}, ${formatElapsed(cut.start * 1000)} to ${formatElapsed(cut.end * 1000)}, ${
                    cut.active ? "click to restore" : "restored, click to cut"
                  }`;
                  setHoverCut((current) =>
                    current?.id === cut.id && Math.abs(current.x - x) < 1 ? current : { id: cut.id, x, label },
                  );
                } else if (hoverCut) {
                  setHoverCut(null);
                }
                schedule();
              }}
              onPointerUp={(event) => {
                pointers.current.delete(event.pointerId);
                if (pointers.current.size < 2) pinch.current = null;
                if (trimRef.current) {
                  // The edge you just dragged stays selected for keyboard nudging.
                  setSelectedEdge({
                    id: trimRef.current.id,
                    side: trimRef.current.side,
                  });
                  trimRef.current = null;
                  setEdge(null);
                  setHoverCut(null);
                  return;
                }
                if (!scrubbing.current) return;
                scrubbing.current = false;
                const { x, w } = local(event);
                onSeek(Math.max(0, Math.min(rawSec, xToTime(viewRef.current, w, x))));
              }}
              onPointerCancel={(event) => {
                pointers.current.delete(event.pointerId);
                trimRef.current = null;
                setEdge(null);
                pinch.current = null;
                scrubbing.current = false;
              }}
              onPointerLeave={() => {
                if (trimRef.current) return; // captured: the drag continues
                setEdge(null);
                hoverXRef.current = null;
                setHoverCut(null);
                schedule();
              }}
            />
            {hoverCut ? (
              <p
                data-timeline-tip
                className="pointer-events-none absolute bottom-1.5 z-10 whitespace-nowrap rounded-[8px] border border-control-line bg-raised px-2 py-1 font-num text-[11px] tabular-nums text-ink shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                style={{
                  left: Math.max(0, Math.min(hoverCut.x, width - 8)),
                  transform: hoverCut.x > width / 2 ? "translateX(-100%)" : undefined,
                }}
              >
                {hoverCut.label}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {/* Minimap: the whole take with a draggable viewport window */}
      <div className="flex">
        <div className="w-11 shrink-0" aria-hidden />
        <div className="min-w-0 flex-1 pb-2 pr-3 pt-1">
          <div
            className="relative touch-none select-none"
            style={{ height: MINIMAP_HEIGHT }}
            aria-label="Overview. Drag the window to pan, its edges to zoom, or click to jump."
            role="group"
            onPointerDown={(event) => {
              const brush = brushRef.current?.getBoundingClientRect();
              const t = minimapTime(event);
              const view = baseView();
              event.currentTarget.setPointerCapture(event.pointerId);
              if (
                brush &&
                event.clientX >= brush.left - EDGE_HANDLE_PX &&
                event.clientX <= brush.right + EDGE_HANDLE_PX
              ) {
                const mode =
                  event.clientX <= brush.left + EDGE_HANDLE_PX
                    ? "left"
                    : event.clientX >= brush.right - EDGE_HANDLE_PX
                      ? "right"
                      : "pan";
                minimapDrag.current = { mode, offset: t - view.start };
                return;
              }
              // Jump: centre the view on the clicked time, then keep dragging from there.
              setView(centerOn(view, t, rawSec, width), true);
              minimapDrag.current = {
                mode: "pan",
                offset: (view.end - view.start) / 2,
              };
            }}
            onPointerMove={(event) => {
              const drag = minimapDrag.current;
              if (!drag) return;
              const t = minimapTime(event);
              const view = baseView();
              if (drag.mode === "pan") {
                const span = view.end - view.start;
                setView({ start: t - drag.offset, end: t - drag.offset + span }, false);
              } else if (drag.mode === "left") {
                setView({ start: Math.min(t, view.end - 0.05), end: view.end }, false);
              } else {
                setView({ start: view.start, end: Math.max(t, view.start + 0.05) }, false);
              }
            }}
            onPointerUp={() => {
              minimapDrag.current = null;
            }}
            onPointerCancel={() => {
              minimapDrag.current = null;
            }}
          >
            <canvas ref={minimapRef} className="absolute inset-0 h-full w-full" aria-hidden />
            <div
              ref={brushRef}
              className="timeline-brush absolute inset-y-0 cursor-grab active:cursor-grabbing"
              aria-hidden
            >
              <span className="timeline-brush-handle left-0" />
              <span className="timeline-brush-handle right-0" />
            </div>
          </div>
        </div>
      </div>

      {/* Footer: stats + gesture hints */}
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-t border-hairline px-3 py-2">
        <dl className="flex flex-wrap gap-x-4 gap-y-1 font-num text-xs tabular-nums">
          <Stat label="Raw" value={formatElapsed(cutList.rawSec * 1000)} />
          <Stat label="Final edited" value={formatElapsed(cutList.finalSec * 1000)} />
          <Stat
            label="Time saved"
            value={`${formatElapsed(cutList.savedSec * 1000)}${
              cutList.rawSec > 0 ? ` (${Math.round((cutList.savedSec / cutList.rawSec) * 100)}%)` : ""
            }`}
            accent
          />
        </dl>
        {selectedEdge && selectedCut ? (
          <span className="flex h-7 items-center gap-2 rounded-full bg-amber/10 pl-3 pr-1 text-[11px] font-semibold text-amber">
            <span className="font-num tabular-nums">
              {REASON[selectedCut.reason]}, {selectedEdge.side} edge at{" "}
              {formatRulerTime(edgeTime(selectedCut, selectedEdge.side), 0.05)}
            </span>
            <span className="hidden font-medium text-amber/70 lg:inline">⌥←→ to nudge, ⇧ for 0.5 s, Esc to clear</span>
            <button
              type="button"
              className="grid h-5 w-5 place-items-center rounded-full text-amber/80 hover:text-amber"
              onClick={() => setSelectedEdge(null)}
              aria-label="Deselect edge"
            >
              ×
            </button>
          </span>
        ) : (
          <p className="hidden text-[11px] text-muted-foreground lg:block">
            Ctrl/⌘ scroll to zoom, \ to fit, [ ] to step through cuts, drag a cut&apos;s edge to trim, E then ⌥←→ to
            nudge.
          </p>
        )}
      </div>
    </div>
  );
}

function prepare(canvas: HTMLCanvasElement | null, width: number, height: number, dpr: number) {
  if (!canvas) return null;
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  return canvas.getContext("2d");
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return true;
  if (target instanceof HTMLInputElement) return !["range", "checkbox", "radio", "button"].includes(target.type);
  return false;
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={accent ? "text-primary" : "text-ink"} data-stat={label}>
        {value}
      </dd>
    </div>
  );
}

/** Preview mode, Cut here and undo/redo: the left of the toolbar. */
function EditTools({ onCutHere }: { onCutHere: () => void }) {
  const mode = useStudioStore((state) => state.mode);
  const setMode = useStudioStore((state) => state.setMode);
  const markIn = useStudioStore((state) => state.markIn);
  const canUndo = useStudioStore((state) => state.past.length > 0);
  const canRedo = useStudioStore((state) => state.future.length > 0);
  const undo = useStudioStore((state) => state.undo);
  const redo = useStudioStore((state) => state.redo);
  const busy = useStudioStore((state) => state.exportState.status === "running");

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <div className="flex rounded-full bg-white/[0.055] p-0.5" role="radiogroup" aria-label="Preview mode">
        {(["auto", "raw"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            className={`h-8 rounded-full px-2.5 text-xs font-semibold transition-colors duration-150 ${
              mode === value ? "bg-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]" : "studio-link"
            }`}
            onClick={() => setMode(value)}
          >
            {value === "auto" ? "Auto-Cut" : "Raw"}
          </button>
        ))}
      </div>
      <Tip
        label={
          markIn !== null
            ? `Cut from ${formatElapsed(markIn * 1000)} to the playhead (S)`
            : "Mark a cut at the playhead (S)"
        }
      >
        <button
          type="button"
          className="tl-btn"
          onClick={onCutHere}
          disabled={busy}
          aria-pressed={markIn !== null}
          aria-label={markIn !== null ? "Cut to here" : "Cut here"}
        >
          <Scissors size={14} aria-hidden />
          <span className={markIn !== null ? "" : "hidden @5xl:inline"}>
            {markIn !== null ? "Cut to here" : "Cut here"}
          </span>
        </button>
      </Tip>
      <Tip label="Undo (Ctrl/⌘ Z)">
        <button
          type="button"
          className="tl-btn tl-btn-icon"
          onClick={undo}
          disabled={!canUndo || busy}
          aria-label="Undo"
        >
          <Undo2 size={15} aria-hidden />
        </button>
      </Tip>
      <Tip label="Redo (Ctrl/⌘ Shift Z)">
        <button
          type="button"
          className="tl-btn tl-btn-icon"
          onClick={redo}
          disabled={!canRedo || busy}
          aria-label="Redo"
        >
          <Redo2 size={15} aria-hidden />
        </button>
      </Tip>
    </div>
  );
}

/** Current time, previous/next cut around a big play button, and the take's length. */
function Transport({ onToggle, onPrev, onNext }: { onToggle: () => void; onPrev: () => void; onNext: () => void }) {
  const playing = useStudioStore((state) => state.playing);
  // Readouts show tenths, so re-render at most 10×/s instead of every frame.
  const currentTime = useStudioStore((state) => Math.floor(state.currentTime * 10) / 10);
  const cutList = useStudioStore((state) => state.cutList);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const final = cutList ? rawToFinal(cutList.kept, currentTime) : 0;

  return (
    <div className="flex items-center justify-center gap-3">
      <div className="w-[4.75rem] text-right font-num tabular-nums">
        <p className="text-[15px] font-semibold leading-5 text-ink">{formatElapsed(currentTime * 1000)}</p>
        <p className="text-[10.5px] leading-4 text-muted-foreground">final {formatElapsed(final * 1000)}</p>
      </div>
      <Tip label="Previous cut ( [ )">
        <button type="button" className="tl-btn tl-btn-icon" onClick={onPrev} aria-label="Previous cut">
          <SkipBack size={15} fill="currentColor" aria-hidden />
        </button>
      </Tip>
      <Tip label={playing ? "Pause (Space)" : "Play (Space)"}>
        <button
          type="button"
          className="tl-play"
          onClick={onToggle}
          disabled={busy}
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? (
            <Pause size={18} fill="currentColor" aria-hidden />
          ) : (
            <Play size={18} fill="currentColor" className="translate-x-px" aria-hidden />
          )}
        </button>
      </Tip>
      <Tip label="Next cut ( ] )">
        <button type="button" className="tl-btn tl-btn-icon" onClick={onNext} aria-label="Next cut">
          <SkipForward size={15} fill="currentColor" aria-hidden />
        </button>
      </Tip>
      <div className="w-[4.75rem] font-num tabular-nums">
        <p className="text-[15px] font-medium leading-5 text-muted-foreground">
          {formatElapsed((cutList?.rawSec ?? 0) * 1000)}
        </p>
        <p className="text-[10.5px] leading-4 text-muted-foreground">
          final {formatElapsed((cutList?.finalSec ?? 0) * 1000)}
        </p>
      </div>
    </div>
  );
}
