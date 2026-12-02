"use client";

import { RotateCcw } from "lucide-react";
import { formatElapsed } from "@/lib/format-elapsed";
import type { CutReason } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

const REASON: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Manual",
  paused: "Paused",
};

const DOT: Record<CutReason, string> = {
  silence: "bg-amber/70",
  idle: "bg-lavender/80",
  retake: "bg-primary/70",
  manual: "bg-pink",
  paused: "bg-pink",
};

export function CutListPanel({ onJump }: { onJump: (time: number) => void }) {
  const cutList = useStudioStore((state) => state.cutList);
  const toggleCut = useStudioStore((state) => state.toggleCut);
  const setTrim = useStudioStore((state) => state.setTrim);
  const setAllCuts = useStudioStore((state) => state.setAllCuts);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  if (!cutList) return null;

  const active = cutList.cuts.filter((cut) => cut.active).length;

  return (
    <section className="flex min-h-0 flex-col gap-3" aria-label="Cut list">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[-0.01em]">
          Cuts{" "}
          <span className="font-num text-xs tabular-nums text-muted-foreground">
            {active}/{cutList.cuts.length}
          </span>
        </h2>
        <div className="flex gap-4 text-xs font-semibold">
          <button
            type="button"
            className="studio-link h-8 disabled:opacity-40"
            onClick={() => setAllCuts(true)}
            disabled={busy || cutList.cuts.length === 0}
          >
            Cut all
          </button>
          <button
            type="button"
            className="studio-link h-8 disabled:opacity-40"
            onClick={() => setAllCuts(false)}
            disabled={busy || cutList.cuts.length === 0}
          >
            Restore all
          </button>
        </div>
      </div>
      {cutList.cuts.length === 0 ? (
        <p className="text-xs leading-5 text-muted-foreground">
          No cuts. Lower the threshold or the minimum silence to find more.
        </p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-control border border-hairline bg-surface">
          {cutList.cuts.map((cut) => (
            <li key={cut.id} className="flex items-center gap-2 border-b border-hairline pl-3 last:border-b-0">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left font-num text-xs tabular-nums"
                onClick={() => onJump(cut.start)}
                title="Jump to this cut"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${cut.active ? DOT[cut.reason] : "border border-dashed border-primary/60"}`}
                  aria-hidden
                />
                <span
                  className={`w-14 shrink-0 font-sans ${cut.active ? "text-ink" : "text-muted-foreground line-through"}`}
                >
                  {REASON[cut.reason]}
                </span>
                <span className="truncate text-muted-foreground">
                  {formatElapsed(cut.start * 1000)}–{formatElapsed(cut.end * 1000)}
                </span>
                <span className={`ml-auto shrink-0 ${cut.trimmed ? "text-amber" : "text-muted-foreground"}`}>
                  {(cut.end - cut.start).toFixed(1)}s
                </span>
              </button>
              {cut.trimmed ? (
                <button
                  type="button"
                  className="studio-chip studio-chip-icon h-6 w-6 shrink-0 text-amber"
                  onClick={() => setTrim(cut.id, null, true)}
                  disabled={busy}
                  aria-label={`Reset trim on ${REASON[cut.reason]} ${formatElapsed(cut.start * 1000)}`}
                  title="Reset trim"
                >
                  <RotateCcw size={11} aria-hidden />
                </button>
              ) : null}
              <button
                type="button"
                className="studio-link h-8 w-16 shrink-0 text-xs font-semibold disabled:opacity-40"
                onClick={() => toggleCut(cut.id)}
                disabled={busy}
              >
                {cut.active ? "Restore" : "Re-cut"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
