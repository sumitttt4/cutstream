"use client";

import { MonitorPlay, Square } from "lucide-react";
import type { CaptureSource, StudioPhase } from "@/lib/types";

export function HeaderBar({
  phase,
  source,
  busy,
  onRecord,
  onDemo,
  onStop,
}: {
  phase: StudioPhase;
  source: CaptureSource | null;
  busy: boolean;
  onRecord: () => void;
  onDemo: () => void;
  onStop: () => void;
}) {
  const recording = phase === "recording";
  const sourceLabel = source === "demo" ? "Demo" : source === "screen" ? "Screen" : null;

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
            className={`h-1.5 w-1.5 shrink-0 ${recording ? "rec-dot bg-accent" : "bg-white/30"}`}
            aria-hidden
          />
          {recording ? "Recording" : "Idle"}
          {recording && sourceLabel ? ` · ${sourceLabel}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <button type="button" className="studio-button studio-button-stop" onClick={onStop}>
            <Square size={13} fill="currentColor" aria-hidden />
            Stop
          </button>
        ) : null}
        <button
          type="button"
          className="studio-button studio-button-primary"
          onClick={onRecord}
          disabled={busy || (recording && source === "screen")}
          aria-pressed={recording && source === "screen"}
        >
          {busy ? "Waiting for screen" : "Record"}
        </button>
        <button
          type="button"
          className="studio-button studio-button-secondary"
          onClick={onDemo}
          disabled={busy || (recording && source === "demo")}
          aria-pressed={recording && source === "demo"}
        >
          <MonitorPlay size={16} aria-hidden />
          Live Demo
        </button>
      </div>
    </header>
  );
}
