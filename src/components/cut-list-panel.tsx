"use client";

import { formatElapsed } from "@/lib/format-elapsed";
import type { CutReason } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

const REASON: Record<CutReason, string> = {
  silence: "Silence",
  idle: "Idle",
  retake: "Retake",
  manual: "Manual",
};

const DOT: Record<CutReason, string> = {
  silence: "bg-accent/35",
  idle: "bg-accent/60",
  retake: "bg-accent/85",
  manual: "bg-accent",
};

export function CutListPanel({ onJump }: { onJump: (time: number) => void }) {
  const cutList = useStudioStore((state) => state.cutList);
  const toggleCut = useStudioStore((state) => state.toggleCut);
  const setAllCuts = useStudioStore((state) => state.setAllCuts);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  if (!cutList) return null;

  const active = cutList.cuts.filter((cut) => cut.active).length;

  return (
    <section className="flex min-h-0 flex-col gap-3" aria-label="Cut list">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-[-0.01em]">
          Cuts <span className="font-mono text-xs tabular-nums text-muted">{active}/{cutList.cuts.length}</span>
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
        <p className="text-xs leading-5 text-muted">No cuts. Lower the threshold or the minimum silence to find more.</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-control border border-hairline bg-surface">
          {cutList.cuts.map((cut) => (
            <li key={cut.id} className="flex items-center gap-2 border-b border-hairline pl-3 last:border-b-0">
              <button
                type="button"
                className="flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left font-mono text-xs tabular-nums"
                onClick={() => onJump(cut.start)}
                title="Jump to this cut"
              >
                <span className={`h-2 w-2 shrink-0 rounded-full ${cut.active ? DOT[cut.reason] : "border border-dashed border-accent/60"}`} aria-hidden />
                <span className={`w-14 shrink-0 font-sans ${cut.active ? "text-ink" : "text-muted line-through"}`}>
                  {REASON[cut.reason]}
                </span>
                <span className="truncate text-muted">
                  {formatElapsed(cut.start * 1000)}–{formatElapsed(cut.end * 1000)}
                </span>
                <span className="ml-auto shrink-0 text-muted">{(cut.end - cut.start).toFixed(1)}s</span>
              </button>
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
