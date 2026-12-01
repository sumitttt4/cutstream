"use client";

import { Rewind, Scissors } from "lucide-react";
import { formatElapsed } from "@/lib/format-elapsed";
import type { LiveSnapshot } from "@/lib/detectors/live-detector";
import type { CutReason } from "@/lib/types";

const REASON_LABEL: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Manual",
};

/** Single-accent palette: reasons differ by opacity, not hue. */
const REASON_FILL: Record<CutReason, string> = {
  silence: "bg-accent/35",
  idle: "bg-accent/60",
  retake: "bg-accent/85",
  manual: "bg-accent",
};

const REASONS: CutReason[] = ["silence", "idle", "retake", "manual"];

export function LiveControlBar({
  live,
  recording,
  onRetake,
  onManual,
}: {
  live: LiveSnapshot | null;
  recording: boolean;
  onRetake: () => void;
  onManual: () => void;
}) {
  if (!live && !recording) return null;

  const cutList = live?.cutList;
  const raw = cutList?.rawSec ?? 0;
  const counts = new Map<CutReason, number>();
  for (const cut of cutList?.cuts ?? []) {
    if (cut.active) counts.set(cut.reason, (counts.get(cut.reason) ?? 0) + 1);
  }
  const manualOpen = live?.manualOpenAt != null;

  return (
    <section
      aria-label={recording ? "Live cuts" : "Last take"}
      className="border-t border-hairline px-4 py-3 sm:px-5"
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {recording ? (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="studio-button studio-button-secondary" onClick={onRetake}>
                <Rewind size={15} aria-hidden />
                Cut last 5 s
                <Kbd>X</Kbd>
              </button>
              <button
                type="button"
                className={`studio-button ${manualOpen ? "studio-button-primary" : "studio-button-secondary"}`}
                onClick={onManual}
                aria-pressed={manualOpen}
              >
                <Scissors size={15} aria-hidden />
                {manualOpen ? "End cut" : "Manual cut"}
                <Kbd>M</Kbd>
              </button>
            </div>
          ) : (
            <p className="text-sm text-muted">Last take</p>
          )}

          <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 font-mono text-xs tabular-nums">
            <Stat label="Raw" value={formatElapsed(raw * 1000)} />
            <Stat label="Final" value={formatElapsed((cutList?.finalSec ?? 0) * 1000)} />
            <Stat
              label="Saved"
              value={`${formatElapsed((cutList?.savedSec ?? 0) * 1000)}${
                raw > 0 ? ` · ${Math.round(((cutList?.savedSec ?? 0) / raw) * 100)}%` : ""
              }`}
              accent
            />
          </dl>

          {recording ? (
            <dl className="flex items-center gap-x-5 font-mono text-xs tabular-nums sm:ml-auto">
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
                      ? "—"
                      : `${live.diffPct.toFixed(3)}%`
                }
                fraction={live?.diffPct == null ? 0 : Math.min(1, live.diffPct / 0.1)}
              />
            </dl>
          ) : null}
        </div>

        <div className="relative h-3 w-full overflow-hidden bg-white/[0.06]" aria-hidden>
          {raw > 0
            ? cutList?.cuts.map((cut) => (
                <span
                  key={cut.id}
                  className={`absolute inset-y-0 ${cut.active ? REASON_FILL[cut.reason] : "border border-dashed border-accent/50"}`}
                  style={{
                    left: `${(cut.start / raw) * 100}%`,
                    width: `${Math.max(0.2, ((cut.end - cut.start) / raw) * 100)}%`,
                  }}
                />
              ))
            : null}
        </div>

        <ul className="flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs tabular-nums text-muted">
          {REASONS.map((reason) => (
            <li key={reason} className="inline-flex items-center gap-1.5">
              <span className={`h-2 w-2 ${REASON_FILL[reason]}`} aria-hidden />
              {REASON_LABEL[reason]} {counts.get(reason) ?? 0}
            </li>
          ))}
          {manualOpen && live?.manualOpenAt != null ? (
            <li className="text-accent">Cutting from {formatElapsed(live.manualOpenAt * 1000)}</li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}

function Stat({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-muted">{label}</dt>
      <dd className={accent ? "text-accent" : "text-ink"}>{value}</dd>
    </div>
  );
}

function Meter({ label, value, fraction }: { label: string; value: string; fraction: number }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="flex items-center gap-2 text-ink">
        <span className="h-1 w-14 bg-white/15">
          <span
            className="block h-full bg-ink/70"
            style={{ width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%` }}
          />
        </span>
        <span className="w-[4.5rem] text-right">{value}</span>
      </dd>
    </div>
  );
}

function Kbd({ children }: { children: string }) {
  return (
    <kbd className="border border-hairline px-1 font-mono text-[11px] leading-4 text-muted">{children}</kbd>
  );
}

function formatDb(db: number | null): string {
  if (db === null) return "—";
  return db <= -119 ? "−∞" : db.toFixed(1);
}
