"use client";

import { useEffect, useRef, useState } from "react";
import { formatElapsed } from "@/lib/format-elapsed";
import { drawTimeline, hitTest } from "@/lib/timeline/waveform-renderer";
import type { CutReason, CutSpan } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

const REASON: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle screen",
  retake: "Retake",
  manual: "Manual cut",
};

interface Hover {
  x: number;
  label: string;
  cutId: string | null;
}

export function TimelinePanel({ onSeek, onScrubStart }: { onSeek: (time: number) => void; onScrubStart: () => void }) {
  const review = useStudioStore((state) => state.review);
  const cutList = useStudioStore((state) => state.cutList);
  const currentTime = useStudioStore((state) => state.currentTime);
  const markIn = useStudioStore((state) => state.markIn);
  const toggleCut = useStudioStore((state) => state.toggleCut);
  const busy = useStudioStore((state) => state.exportState.status === "running");

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrubbing = useRef(false);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<Hover | null>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setSize({ width: Math.floor(entry.contentRect.width), height: Math.floor(entry.contentRect.height) });
    });
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !review || !cutList || size.width === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(size.width * dpr);
    const height = Math.round(size.height * dpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const raf = requestAnimationFrame(() =>
      drawTimeline(ctx, {
        width: size.width,
        height: size.height,
        dpr,
        audioEnvelope: review.audioEnvelope,
        hopSec: review.manifest.hopSec,
        rawSec: cutList.rawSec,
        cuts: cutList.cuts,
        playhead: currentTime,
        hoverCutId: hover?.cutId ?? null,
        markIn,
      }),
    );
    return () => cancelAnimationFrame(raf);
  }, [review, cutList, currentTime, size, hover, markIn]);

  if (!review || !cutList) return null;

  const locate = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return { x, hit: hitTest(x, y, rect.width, cutList.rawSec, cutList.cuts) };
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
    <div className="flex flex-col gap-3">
      <div ref={wrapRef} className="relative h-28 w-full select-none rounded-panel border border-hairline bg-surface">
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 h-full w-full touch-none rounded-panel ${busy ? "pointer-events-none opacity-60" : "cursor-pointer"}`}
          aria-label="Timeline. Click the top band to restore or re-cut, drag below to scrub."
          role="img"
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
            const { x, hit } = locate(event);
            if (scrubbing.current) {
              const rect = event.currentTarget.getBoundingClientRect();
              onSeek(Math.max(0, Math.min(1, x / rect.width)) * cutList.rawSec);
            }
            setHover(describe(x, hit.kind === "cut" ? hit.cut : null, hit.kind === "scrub" ? hit.time : 0));
          }}
          onPointerUp={() => {
            scrubbing.current = false;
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
              left: Math.max(0, Math.min(hover.x, size.width - 8)),
              transform: hover.x > size.width / 2 ? "translateX(-100%)" : undefined,
            }}
          >
            {hover.label}
          </p>
        ) : null}
      </div>
      <dl className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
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
  );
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
