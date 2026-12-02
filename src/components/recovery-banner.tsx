"use client";

import { formatElapsed } from "@/lib/format-elapsed";
import type { SessionManifest } from "@/lib/types";
import { Button } from "@/components/ui/button";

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
    : when.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });

  return (
    <div
      className="studio-enter flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-hairline bg-surface px-4 py-2.5 sm:px-6"
      role="region"
      aria-label="Recover session"
    >
      <p className="mr-auto text-sm leading-5">
        <span className={`font-semibold ${manifest.finalized ? "text-ink" : "text-primary"}`}>
          {manifest.finalized ? "Last session" : "Unfinished session"}
        </span>
        <span className="font-num text-xs tabular-nums text-muted-foreground">
          {" "}
          from {time}, {formatElapsed(manifest.rawDurationSec * 1000)}, {manifest.source === "demo" ? "demo" : "screen"}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" variant="default" className="h-8" onClick={onRecover} disabled={busy}>
          {manifest.finalized ? "Reopen" : "Recover last session"}
        </Button>
        <Button size="lg" variant="outline" className="h-8" onClick={onDiscard} disabled={busy}>
          Discard
        </Button>
        <Button size="lg" variant="outline" className="h-8" onClick={onDismiss} disabled={busy}>
          Not now
        </Button>
      </div>
    </div>
  );
}
