"use client";

import { Pause, Play, Redo2, Scissors, Undo2 } from "lucide-react";
import { formatElapsed } from "@/lib/format-elapsed";
import { rawToFinal } from "@/lib/timeline/skip";
import { useStudioStore } from "@/store/use-studio-store";
import { Kbd } from "@/components/kbd";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/tip";

export function TransportBar({ onToggle, onCutHere }: { onToggle: () => void; onCutHere: () => void }) {
  const playing = useStudioStore((state) => state.playing);
  // Readouts show tenths, so re-render at most 10×/s instead of every frame.
  const currentTime = useStudioStore((state) => Math.floor(state.currentTime * 10) / 10);
  const mode = useStudioStore((state) => state.mode);
  const setMode = useStudioStore((state) => state.setMode);
  const markIn = useStudioStore((state) => state.markIn);
  const cutList = useStudioStore((state) => state.cutList);
  const canUndo = useStudioStore((state) => state.past.length > 0);
  const canRedo = useStudioStore((state) => state.future.length > 0);
  const undo = useStudioStore((state) => state.undo);
  const redo = useStudioStore((state) => state.redo);
  const busy = useStudioStore((state) => state.exportState.status === "running");

  const raw = cutList?.rawSec ?? 0;
  const final = cutList ? rawToFinal(cutList.kept, currentTime) : 0;

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button
        size="lg"
        variant="default"
        className="w-[6.5rem]"
        onClick={onToggle}
        disabled={busy}
        aria-label={playing ? "Pause" : "Play"}
      >
        {playing ? (
          <Pause size={15} fill="currentColor" aria-hidden />
        ) : (
          <Play size={15} fill="currentColor" aria-hidden />
        )}
        {playing ? "Pause" : "Play"}
        <Kbd tone="onAccent">Space</Kbd>
      </Button>

      <div className="font-num tabular-nums">
        <p className="text-[15px] font-semibold leading-5 text-ink">
          {formatElapsed(currentTime * 1000)}
          <span className="font-medium text-muted-foreground"> / {formatElapsed(raw * 1000)}</span>
        </p>
        <p className="text-[11px] leading-4 text-muted-foreground">
          Final {formatElapsed(final * 1000)} of {formatElapsed((cutList?.finalSec ?? 0) * 1000)}
        </p>
      </div>

      <div
        className="flex rounded-control border border-control-line bg-surface p-0.5"
        role="radiogroup"
        aria-label="Preview mode"
      >
        {(["auto", "raw"] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={mode === value}
            className={`h-8 rounded-[8px] px-3 text-sm font-semibold transition-colors duration-150 ${mode === value ? "bg-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]" : "studio-link"}`}
            onClick={() => setMode(value)}
          >
            {value === "auto" ? "Auto-Cut" : "Raw"}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
        <Button
          size="lg"
          variant={markIn !== null ? "default" : "outline"}
          onClick={onCutHere}
          disabled={busy}
          aria-pressed={markIn !== null}
        >
          <Scissors size={15} aria-hidden />
          {markIn !== null ? `Cut to here (from ${formatElapsed(markIn * 1000)})` : "Cut here"}
          <Kbd>S</Kbd>
        </Button>
        <Tip label="Undo (Ctrl/⌘ Z)">
          <Button
            size="lg"
            variant="outline"
            className="w-10 px-0"
            onClick={undo}
            disabled={!canUndo || busy}
            aria-label="Undo"
          >
            <Undo2 size={15} aria-hidden />
          </Button>
        </Tip>
        <Tip label="Redo (Ctrl/⌘ Shift Z)">
          <Button
            size="lg"
            variant="outline"
            className="w-10 px-0"
            onClick={redo}
            disabled={!canRedo || busy}
            aria-label="Redo"
          >
            <Redo2 size={15} aria-hidden />
          </Button>
        </Tip>
      </div>
    </div>
  );
}
