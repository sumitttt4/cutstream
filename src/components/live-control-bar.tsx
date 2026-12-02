"use client";

import { Pause, Play, Rewind, Scissors } from "lucide-react";
import { Kbd } from "@/components/kbd";
import { formatElapsed } from "@/lib/format-elapsed";
import type { LiveSnapshot } from "@/lib/detectors/live-detector";
import type { CutReason } from "@/lib/types";
import { Button } from "@/components/ui/button";

const REASON_LABEL: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Manual",
  paused: "Paused",
};

/** Single-accent palette: reasons differ by opacity, not hue. */
const REASON_FILL: Record<CutReason, string> = {
  silence: "bg-amber/70",
  idle: "bg-lavender/80",
  retake: "bg-primary/70",
  manual: "bg-pink",
  paused: "bg-pink",
};

const REASONS: CutReason[] = ["silence", "idle", "retake", "manual", "paused"];

export function LiveControlBar({
  live,
  onRetake,
  onManual,
  onPause,
}: {
  live: LiveSnapshot | null;
  onRetake: () => void;
  onManual: () => void;
  onPause: () => void;
}) {
  const cutList = live?.cutList;
  const raw = cutList?.rawSec ?? 0;
  const counts = new Map<CutReason, number>();
  for (const cut of cutList?.cuts ?? []) {
    if (cut.active) counts.set(cut.reason, (counts.get(cut.reason) ?? 0) + 1);
  }
  const manualOpen = live?.manualOpenAt != null;
  const paused = live?.pausedAt != null;

  return (
    <section aria-label="Live cuts" className="border-t border-hairline px-4 py-4 sm:px-6">
      <div className="mx-auto flex w-full max-w-[min(100%,calc((100dvh-21rem)*16/9))] flex-col gap-3.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg" variant={paused ? "default" : "outline"} onClick={onPause} aria-pressed={paused}>
              {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
              {paused ? "Resume" : "Pause"}
              <Kbd>P</Kbd>
            </Button>
            <Button size="lg" variant="outline" onClick={onRetake}>
              <Rewind size={15} aria-hidden />
              Cut last 5 s<Kbd>X</Kbd>
            </Button>
            <Button size="lg" variant={manualOpen ? "default" : "outline"} onClick={onManual} aria-pressed={manualOpen}>
              <Scissors size={15} aria-hidden />
              {manualOpen ? "End cut" : "Manual cut"}
              <Kbd>M</Kbd>
            </Button>
          </div>

          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 font-num text-xs tabular-nums">
            <Stat label="Raw" value={formatElapsed(raw * 1000)} />
            <Stat label="Final" value={formatElapsed((cutList?.finalSec ?? 0) * 1000)} />
            <Stat
              label="Saved"
              value={`${formatElapsed((cutList?.savedSec ?? 0) * 1000)}${
                raw > 0 ? ` (${Math.round(((cutList?.savedSec ?? 0) / raw) * 100)}%)` : ""
              }`}
              accent
            />
          </dl>

          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 font-num text-xs tabular-nums sm:ml-auto">
            <Meter
              label="dBFS"
              value={live?.hasAudio === false ? "no audio" : formatDb(live?.levelDb ?? null)}
              fraction={live?.levelDb == null ? 0 : (live.levelDb + 80) / 80}
            />
            <Meter
              label="Diff"
              value={
                live?.hasVideo === false
                  ? "no video"
                  : live?.diffPct == null
                    ? "waiting"
                    : `${live.diffPct.toFixed(3)}%`
              }
              fraction={live?.diffPct == null ? 0 : Math.min(1, live.diffPct / 0.1)}
            />
          </dl>
        </div>

        <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/[0.06]" aria-hidden>
          {raw > 0
            ? cutList?.cuts.map((cut) => (
                <span
                  key={cut.id}
                  className={`absolute inset-y-0 ${cut.active ? REASON_FILL[cut.reason] : "border border-dashed border-primary/50"}`}
                  style={{
                    left: `${(cut.start / raw) * 100}%`,
                    width: `${Math.max(0.2, ((cut.end - cut.start) / raw) * 100)}%`,
                  }}
                />
              ))
            : null}
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-num text-xs tabular-nums text-muted-foreground">
          {REASONS.map((reason) => (
            <li key={reason} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${REASON_FILL[reason]}`} aria-hidden />
              {REASON_LABEL[reason]} {counts.get(reason) ?? 0}
            </li>
          ))}
          {paused && live?.pausedAt != null ? (
            <li className="text-primary">Paused at {formatElapsed(live.pausedAt * 1000)}, cut from the edit</li>
          ) : null}
          {manualOpen && live?.manualOpenAt != null ? (
            <li className="text-primary">Cutting from {formatElapsed(live.manualOpenAt * 1000)}</li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={accent ? "text-primary" : "text-ink"}>{value}</dd>
    </div>
  );
}

function Meter({ label, value, fraction }: { label: string; value: string; fraction: number }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center gap-2 text-ink">
        <span className="h-1 w-10 overflow-hidden rounded-full bg-white/10 sm:w-14">
          <span
            className="block h-full rounded-full bg-primary"
            style={{
              width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`,
            }}
          />
        </span>
        <span className="min-w-[3.75rem] text-right">{value}</span>
      </dd>
    </div>
  );
}

function formatDb(db: number | null): string {
  if (db === null) return "waiting";
  return db <= -119 ? "−∞" : db.toFixed(1);
}
