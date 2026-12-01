"use client";

import { AudioLines, Film, Scissors } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ComponentType } from "react";
import { formatElapsed } from "@/lib/format-elapsed";
import {
  LANES,
  RULER_HEIGHT,
  TIMELINE_HEIGHT,
  drawTimelineOverlay,
  drawTimelineStatic,
  hitTest,
  type TimelineLane,
} from "@/lib/timeline/waveform-renderer";
import type { CutReason, CutSpan } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

const REASON: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle screen",
  retake: "Retake",
  manual: "Manual cut",
};

const LANE_META: Record<TimelineLane, { label: string; icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }> }> = {
  cuts: { label: "Cuts", icon: Scissors },
  take: { label: "Take", icon: Film },
  audio: { label: "Audio", icon: AudioLines },
};

interface Hover {
  x: number;
  label: string;
  cutId: string | null;
}

/**
 * Multitrack timeline. Two stacked canvases: a static layer (ruler, lanes,
 * clips, waveform) redrawn only when the edit changes, and an overlay that
 * redraws just the playhead every frame from a store subscription, outside
 * React rendering.
 */
export function TimelinePanel({
  onSeek,
  onScrub,
  onScrubStart,
}: {
  onSeek: (time: number) => void;
  onScrub: (time: number) => void;
  onScrubStart: () => void;
}) {
  const review = useStudioStore((state) => state.review);
  const cutList = useStudioStore((state) => state.cutList);
  const toggleCut = useStudioStore((state) => state.toggleCut);
  const busy = useStudioStore((state) => state.exportState.status === "running");

  const wrapRef = useRef<HTMLDivElement>(null);
  const staticRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const scrubbing = useRef(false);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<Hover | null>(null);
  const [fonts, setFonts] = useState({ sans: "sans-serif", mono: "monospace" });

  useEffect(() => {
    const css = getComputedStyle(document.body);
    const sans = css.getPropertyValue("--font-manrope").trim();
    const mono = css.getPropertyValue("--font-geist-mono").trim();
    const id = requestAnimationFrame(() =>
      setFonts({ sans: sans || "sans-serif", mono: mono || "monospace" }),
    );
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

  // Static layer: only on edit / size / hover changes.
  useEffect(() => {
    const canvas = staticRef.current;
    if (!canvas || !review || !cutList || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    sizeCanvas(canvas, width, TIMELINE_HEIGHT, dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const raf = requestAnimationFrame(() =>
      drawTimelineStatic(ctx, {
        width,
        height: TIMELINE_HEIGHT,
        dpr,
        audioEnvelope: review.audioEnvelope,
        hopSec: review.manifest.hopSec,
        rawSec: cutList.rawSec,
        cuts: cutList.cuts,
        kept: cutList.kept,
        hoverCutId: hover?.cutId ?? null,
        sansFont: fonts.sans,
        monoFont: fonts.mono,
      }),
    );
    return () => cancelAnimationFrame(raf);
  }, [review, cutList, width, hover?.cutId, fonts]);

  // Overlay layer: playhead + mark, drawn at most once per frame from the store.
  useEffect(() => {
    const canvas = overlayRef.current;
    if (!canvas || width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    sizeCanvas(canvas, width, TIMELINE_HEIGHT, dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const paint = () => {
      raf = 0;
      const state = useStudioStore.getState();
      drawTimelineOverlay(ctx, {
        width,
        height: TIMELINE_HEIGHT,
        dpr,
        rawSec: state.cutList?.rawSec ?? 0,
        playhead: state.currentTime,
        markIn: state.markIn,
      });
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    schedule();
    const unsubscribe = useStudioStore.subscribe((state, previous) => {
      if (
        state.currentTime !== previous.currentTime ||
        state.markIn !== previous.markIn ||
        state.cutList?.rawSec !== previous.cutList?.rawSec
      ) {
        schedule();
      }
    });
    return () => {
      unsubscribe();
      cancelAnimationFrame(raf);
    };
  }, [width]);

  if (!review || !cutList) return null;

  const locate = (event: React.PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return { x, rect, hit: hitTest(x, y, rect.width, cutList.rawSec, cutList.cuts) };
  };

  const describe = (x: number, cut: CutSpan | null, time: number): Hover =>
    cut
      ? {
          x,
          cutId: cut.id,
          label: `${REASON[cut.reason]} · ${formatElapsed(cut.start * 1000)}–${formatElapsed(cut.end * 1000)} · ${
            cut.active ? "click to restore" : "restored, click to cut"
          }`,
        }
      : { x, cutId: null, label: formatElapsed(time * 1000) };

  return (
    <div className="flex flex-col overflow-hidden rounded-panel border border-hairline bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1 border-b border-hairline px-3 py-2">
        <p className="text-xs font-semibold text-muted">Timeline</p>
        <dl className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
          <Stat label="Raw" value={formatElapsed(cutList.rawSec * 1000)} />
          <Stat label="Final edited" value={formatElapsed(cutList.finalSec * 1000)} />
          <Stat
            label="Time saved"
            value={`${formatElapsed(cutList.savedSec * 1000)}${
              cutList.rawSec > 0 ? ` · ${Math.round((cutList.savedSec / cutList.rawSec) * 100)}%` : ""
            }`}
            accent
          />
        </dl>
      </div>

      <div className="flex">
        <ul
          className="relative w-9 shrink-0 border-r border-hairline sm:w-[92px]"
          style={{ height: TIMELINE_HEIGHT }}
          aria-hidden
        >
          {LANES.map((lane) => {
            const meta = LANE_META[lane.id];
            const Icon = meta.icon;
            return (
              <li
                key={lane.id}
                className="absolute inset-x-0 flex items-center gap-2 px-3 text-xs font-semibold text-muted"
                style={{ top: lane.top, height: lane.height }}
              >
                <Icon size={13} aria-hidden />
                <span className="hidden sm:inline">{meta.label}</span>
              </li>
            );
          })}
          <li className="absolute inset-x-0 top-0 border-b border-hairline" style={{ height: RULER_HEIGHT }} />
        </ul>

        <div ref={wrapRef} className="relative min-w-0 flex-1 select-none px-2" style={{ height: TIMELINE_HEIGHT }}>
          <div className="relative h-full w-full">
            <canvas ref={staticRef} className="absolute inset-0 h-full w-full" aria-hidden />
            <canvas
              ref={overlayRef}
              className={`absolute inset-0 h-full w-full touch-none ${busy ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
              role="img"
              aria-label="Timeline. Click a clip in the Cuts lane to restore or re-cut it; drag anywhere else to scrub."
              onPointerDown={(event) => {
                const { hit } = locate(event);
                if (hit.kind === "cut") {
                  toggleCut(hit.cut.id);
                  return;
                }
                scrubbing.current = true;
                event.currentTarget.setPointerCapture(event.pointerId);
                onScrubStart();
                onSeek(hit.time);
              }}
              onPointerMove={(event) => {
                const { x, rect, hit } = locate(event);
                if (scrubbing.current) {
                  onScrub(Math.max(0, Math.min(1, x / rect.width)) * cutList.rawSec);
                }
                setHover(describe(x, hit.kind === "cut" ? hit.cut : null, hit.kind === "scrub" ? hit.time : 0));
              }}
              onPointerUp={(event) => {
                if (!scrubbing.current) return;
                scrubbing.current = false;
                const { x, rect } = locate(event);
                onSeek(Math.max(0, Math.min(1, x / rect.width)) * cutList.rawSec);
              }}
              onPointerCancel={() => {
                scrubbing.current = false;
              }}
              onPointerLeave={() => setHover(null)}
            />
            {hover ? (
              <p
                className="pointer-events-none absolute bottom-1.5 z-10 whitespace-nowrap rounded-[8px] border border-control-line bg-raised px-2 py-1 font-mono text-[11px] tabular-nums text-ink shadow-[0_8px_24px_rgba(0,0,0,0.5)]"
                style={{
                  left: Math.max(0, Math.min(hover.x, width - 8)),
                  transform: hover.x > width / 2 ? "translateX(-100%)" : undefined,
                }}
              >
                {hover.label}
              </p>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function sizeCanvas(canvas: HTMLCanvasElement, width: number, height: number, dpr: number) {
  const w = Math.round(width * dpr);
  const h = Math.round(height * dpr);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className={accent ? "text-accent" : "text-ink"} data-stat={label}>
        {value}
      </dd>
    </div>
  );
}
