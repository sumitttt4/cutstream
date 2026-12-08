"use client";

import { MonitorPlay, Square, Video, VideoOff, X } from "lucide-react";
import { useEffect } from "react";
import { useCameraStore } from "@/store/use-camera-store";
import { SupportLink } from "@/components/support-link";
import type { CaptureSource, StudioPhase } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/tip";
import { LogoMark } from "@/components/logo";

export function HeaderBar({
  phase,
  source,
  busy,
  finishing,
  recovered,
  paused = false,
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
  /** Recording is paused: the dot stops pulsing and turns amber. */
  paused?: boolean;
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
      ? `${paused ? "Paused" : "Recording"}${sourceLabel ? ` ${sourceLabel.toLowerCase()}` : ""}`
      : phase === "exporting"
        ? "Exporting"
        : reviewing
          ? `Review${recovered ? " (recovered)" : ""}`
          : "Idle";

  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-hairline px-4 py-3 sm:px-6">
      <div className="mr-auto flex min-w-0 items-center gap-3">
        <LogoMark size={22} />
        <h1 className="text-[15px] font-bold tracking-[-0.02em]">CutStream</h1>
        <p
          className="inline-flex items-center gap-2 rounded-[8px] border border-control-line bg-surface px-2.5 py-1 font-num text-xs tabular-nums text-muted-foreground"
          role="status"
        >
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${recording ? (paused ? "bg-amber" : "rec-dot bg-rec") : reviewing ? "bg-primary" : "bg-white/30"}`}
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
        {recording ? null : <CameraToggle disabled={locked} />}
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
        <SupportLink className="max-sm:hidden" />
      </div>
    </header>
  );
}

/** Turns the webcam on or off for the next take (asked for when recording starts). */
function CameraToggle({ disabled }: { disabled: boolean }) {
  const wanted = useCameraStore((state) => state.wanted);
  const setWanted = useCameraStore((state) => state.setWanted);
  useEffect(() => {
    void useCameraStore.persist.rehydrate();
  }, []);
  return (
    <Tip label={wanted ? "Camera on for the next take" : "Camera off"} side="bottom">
      <Button
        size="lg"
        variant="outline"
        className={`w-10 px-0 ${wanted ? "text-primary" : "text-muted-foreground"}`}
        onClick={() => setWanted(!wanted)}
        disabled={disabled}
        aria-pressed={wanted}
        aria-label="Record camera"
      >
        {wanted ? <Video size={16} aria-hidden /> : <VideoOff size={16} aria-hidden />}
      </Button>
    </Tip>
  );
}
