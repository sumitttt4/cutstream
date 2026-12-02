"use client";

import { MonitorPlay, Square, X } from "lucide-react";
import { LicenceButton } from "@/components/licence-dialog";
import type { CaptureSource, StudioPhase } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/tip";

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
      ? `Recording${sourceLabel ? ` ${sourceLabel.toLowerCase()}` : ""}`
      : phase === "exporting"
        ? "Exporting"
        : reviewing
          ? `Review${recovered ? " (recovered)" : ""}`
          : "Idle";

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline px-4 py-3 sm:px-6">
      <div className="mr-auto flex min-w-0 items-center gap-3">
        <span
          className="h-3 w-3 shrink-0 rounded-[4px] bg-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.3)]"
          aria-hidden
        />
        <h1 className="text-[15px] font-bold tracking-[-0.02em]">CutStream</h1>
        <p
          className="inline-flex items-center gap-2 rounded-[8px] border border-control-line bg-surface px-2.5 py-1 font-num text-xs tabular-nums text-muted-foreground"
          role="status"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${recording ? "rec-dot bg-rec" : reviewing ? "bg-primary" : "bg-white/30"}`}
            aria-hidden
          />
          {status}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {recording ? (
          <Button size="lg" variant="record" onClick={onStop} disabled={finishing}>
            <Square size={13} fill="currentColor" aria-hidden />
            Stop
          </Button>
        ) : null}
        <Button size="lg" variant={reviewing ? "outline" : "default"} onClick={onRecord} disabled={locked}>
          {busy ? "Waiting for screen" : "Record"}
        </Button>
        <Button size="lg" variant="outline" onClick={onDemo} disabled={locked}>
          <MonitorPlay size={16} aria-hidden />
          Live Demo
        </Button>
        {reviewing ? (
          <Tip label="Close review (the session stays saved)" side="bottom">
            <Button
              size="lg"
              variant="outline"
              className="w-10 px-0"
              onClick={onClose}
              disabled={phase === "exporting"}
              aria-label="Close review"
            >
              <X size={16} aria-hidden />
            </Button>
          </Tip>
        ) : null}
        <LicenceButton />
      </div>
    </header>
  );
}
