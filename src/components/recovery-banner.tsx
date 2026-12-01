"use client";

import { formatElapsed } from "@/lib/format-elapsed";
import type { SessionManifest } from "@/lib/types";

export function RecoveryBanner({
  manifest,
  busy,
  onRecover,
  onDiscard,
  onDismiss,
}: {
  manifest: SessionManifest;
  busy: boolean;
  onRecover: () => void;
  onDiscard: () => void;
  onDismiss: () => void;
}) {
  const when = new Date(manifest.createdAt);
  const time = Number.isNaN(when.getTime())
    ? ""
    : when.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  return (
    <div
      className="studio-enter flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline bg-surface px-4 py-2.5 sm:px-5"
      role="region"
      aria-label="Recover session"
    >
      <p className="mr-auto text-sm leading-5">
        <span className={`font-semibold ${manifest.finalized ? "text-ink" : "text-accent"}`}>
          {manifest.finalized ? "Last session" : "Unfinished session"}
        </span>
        <span className="font-mono text-xs tabular-nums text-muted">
          {" "}
          · {time} · {formatElapsed(manifest.rawDurationSec * 1000)} ·{" "}
          {manifest.source === "demo" ? "Demo" : "Screen"}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="studio-button studio-button-primary h-8" onClick={onRecover} disabled={busy}>
          {manifest.finalized ? "Reopen" : "Recover last session"}
        </button>
        <button type="button" className="studio-button studio-button-secondary h-8" onClick={onDiscard} disabled={busy}>
          Discard
        </button>
        <button type="button" className="studio-button studio-button-secondary h-8" onClick={onDismiss} disabled={busy}>
          Not now
        </button>
      </div>
    </div>
  );
}
