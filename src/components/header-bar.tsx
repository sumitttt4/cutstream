"use client";

import { MonitorPlay, Square, X } from "lucide-react";
import type { CaptureSource, StudioPhase } from "@/lib/types";

export function HeaderBar({
  phase,
  source,
  busy,
  finishing,
  recovered,
  onRecord,
  onDemo,
  onStop,
  onClose,
}: {
  phase: StudioPhase;
  source: CaptureSource | null;
  busy: boolean;
  finishing: boolean;
  recovered: boolean;
  onRecord: () => void;
  onDemo: () => void;
  onStop: () => void;
  onClose: () => void;
}) {
  const recording = phase === "recording";
  const reviewing = phase === "review" || phase === "exporting";
  const sourceLabel = source === "demo" ? "Demo" : source === "screen" ? "Screen" : null;
  const locked = busy || finishing || recording || phase === "exporting";

  const status = finishing
    ? "Finishing"
    : recording
      ? `Recording${sourceLabel ? ` · ${sourceLabel}` : ""}`
      : phase === "exporting"
        ? "Exporting"
        : reviewing
          ? `Review${recovered ? " · Recovered" : ""}`
          : "Idle";

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline px-4 py-3 sm:px-5">
      <div className="mr-auto flex min-w-0 items-center gap-3">
        <span className="h-2.5 w-2.5 shrink-0 bg-accent" aria-hidden />
        <h1 className="text-[15px] font-medium tracking-tight">CutStream</h1>
        <p
          className="inline-flex items-center gap-2 border border-hairline bg-surface px-2.5 py-1 font-mono text-xs tabular-nums text-muted"
          role="status"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 ${recording ? "rec-dot bg-accent" : reviewing ? "bg-ink" : "bg-white/30"}`}
            aria-hidden
          />
          {status}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button type="button" className="studio-button studio-button-stop" onClick={onStop} disabled={finishing}>
            <Square size={13} fill="currentColor" aria-hidden />
            Stop
          </button>
        ) : null}
        <button type="button" className="studio-button studio-button-primary" onClick={onRecord} disabled={locked}>
          {busy ? "Waiting for screen" : "Record"}
        </button>
        <button type="button" className="studio-button studio-button-secondary" onClick={onDemo} disabled={locked}>
          <MonitorPlay size={16} aria-hidden />
          Live Demo
        </button>
        {reviewing ? (
          <button
            type="button"
            className="studio-button studio-button-secondary w-10 px-0"
            onClick={onClose}
            disabled={phase === "exporting"}
            aria-label="Close review"
            title="Close review (the session stays saved)"
          >
            <X size={16} aria-hidden />
          </button>
        ) : null}
      </div>
    </header>
  );
}
