"use client";

import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { NormRect } from "@/lib/export/aspect";
import { dragRect, type Handle } from "@/lib/edit/regions";

const HANDLES: Array<{ id: Exclude<Handle, "move">; style: string; cursor: string }> = [
  { id: "nw", style: "left-0 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "cursor-nwse-resize" },
  { id: "n", style: "left-1/2 top-0 -translate-x-1/2 -translate-y-1/2", cursor: "cursor-ns-resize" },
  { id: "ne", style: "right-0 top-0 translate-x-1/2 -translate-y-1/2", cursor: "cursor-nesw-resize" },
  { id: "e", style: "right-0 top-1/2 translate-x-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
  { id: "se", style: "right-0 bottom-0 translate-x-1/2 translate-y-1/2", cursor: "cursor-nwse-resize" },
  { id: "s", style: "left-1/2 bottom-0 -translate-x-1/2 translate-y-1/2", cursor: "cursor-ns-resize" },
  { id: "sw", style: "left-0 bottom-0 -translate-x-1/2 translate-y-1/2", cursor: "cursor-nesw-resize" },
  { id: "w", style: "left-0 top-1/2 -translate-x-1/2 -translate-y-1/2", cursor: "cursor-ew-resize" },
];

/**
 * A draggable, resizable rectangle over the full raw frame (the parent must be
 * the frame's box). Drag inside to move, drag a handle to resize; arrow keys
 * move it (Shift: larger steps, Alt: resize from the bottom-right corner).
 */
export function RegionEditor({
  rect,
  onChange,
  label,
  kind,
}: {
  rect: NormRect;
  onChange: (rect: NormRect) => void;
  label: string;
  kind: "crop" | "blur";
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: NormRect; width: number; height: number } | null>(
    null,
  );

  const begin = (event: PointerEvent<HTMLElement>) => {
    const handle = ((event.target as HTMLElement).closest("[data-handle]")?.getAttribute("data-handle") ??
      "move") as Handle;
    const parent = boxRef.current?.parentElement;
    if (!parent || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = parent.getBoundingClientRect();
    drag.current = {
      handle,
      x: event.clientX,
      y: event.clientY,
      start: rect,
      width: bounds.width,
      height: bounds.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLElement>) => {
    const active = drag.current;
    if (!active) return;
    const dx = (event.clientX - active.x) / Math.max(1, active.width);
    const dy = (event.clientY - active.y) / Math.max(1, active.height);
    onChange(dragRect(active.start, active.handle, dx, dy));
  };
  const end = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const delta: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const d = delta[event.key];
    if (!d) return;
    // Arrows move the region here; keep them from also seeking the player.
    event.preventDefault();
    event.stopPropagation();
    onChange(dragRect(rect, event.altKey ? "se" : "move", d[0], d[1]));
  };

  const pct = (value: number) => `${value * 100}%`;
  return (
    <div
      ref={boxRef}
      role="group"
      aria-label={`${label}. Drag to move, drag a handle to resize. Arrow keys move it, Alt with arrows resizes.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={begin}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      data-region-editor={kind}
      className="absolute cursor-move touch-none outline-none ring-1 ring-white/90 focus-visible:ring-2 focus-visible:ring-primary"
      style={{
        left: pct(rect.x),
        top: pct(rect.y),
        width: pct(rect.w),
        height: pct(rect.h),
        // Crop dims everything it leaves out; blur shows the blur it will apply.
        boxShadow: kind === "crop" ? "0 0 0 9999px rgba(0,0,0,0.6)" : undefined,
        backdropFilter: kind === "blur" ? "blur(14px)" : undefined,
        WebkitBackdropFilter: kind === "blur" ? "blur(14px)" : undefined,
      }}
    >
      {kind === "crop" ? (
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/25" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/25" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
        </div>
      ) : null}
      {HANDLES.map((handle) => (
        <span
          key={handle.id}
          aria-hidden
          data-handle={handle.id}
          className={`absolute flex h-6 w-6 items-center justify-center ${handle.style} ${handle.cursor}`}
        >
          <span className="h-2.5 w-2.5 rounded-[3px] border border-black/40 bg-white shadow-sm" />
        </span>
      ))}
    </div>
  );
}
