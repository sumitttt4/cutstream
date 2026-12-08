"use client";

import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { TrashIcon } from "@/components/ui/animated-icons";
import {
  applySpeed,
  newSpeedSection,
  normaliseSections,
  outputLength,
  SPEEDS,
  type SpeedSection,
} from "@/lib/edit/speed";
import { formatElapsed } from "@/lib/format-elapsed";
import { useStudioStore } from "@/store/use-studio-store";

/** Speed sections: parts of the take that play faster (and muted) in the export. */
export function SpeedPanel({ onJump }: { onJump: (time: number) => void }) {
  const review = useStudioStore((state) => state.review);
  const kept = useStudioStore((state) => state.cutList?.kept ?? null);
  const edits = useStudioStore((state) => state.frameEdits);
  const setEdits = useStudioStore((state) => state.setFrameEdits);
  const currentTime = useStudioStore((state) => state.currentTime);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  if (!review || !kept) return null;

  const sections = edits.speeds;
  const takeLength = review.manifest.rawDurationSec;
  const before = outputLength(kept);
  const after = outputLength(applySpeed(kept, sections));
  const save = (next: SpeedSection[]) => setEdits({ speeds: normaliseSections(next) });
  const update = (id: string, patch: Partial<SpeedSection>) =>
    save(sections.map((section) => (section.id === id ? { ...section, ...patch } : section)));

  return (
    <section className="flex flex-col gap-4" aria-labelledby="speed-title">
      <div className="flex h-8 items-center justify-between gap-2">
        <h2 id="speed-title" className="text-sm font-semibold tracking-[-0.01em]">
          Speed
        </h2>
        {sections.length > 0 ? (
          <span className="font-num text-xs tabular-nums text-muted-foreground">
            {formatElapsed(after * 1000)}, saves {(before - after).toFixed(1)} s
          </span>
        ) : null}
      </div>
      {sections.length === 0 ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Speed up installs, builds or long scrolls instead of cutting them. Sped-up parts are muted in the export.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {sections.map((section, index) => (
            <li key={section.id} className="flex flex-col gap-2 rounded-control border border-control-line p-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink">Section {index + 1}</span>
                <button
                  type="button"
                  className="studio-link font-num text-xs tabular-nums"
                  onClick={() => onJump(section.start)}
                  aria-label={`Jump to section ${index + 1}`}
                >
                  {formatElapsed(section.start * 1000)} to {formatElapsed(section.end * 1000)}
                </button>
              </div>
              <Segmented
                label={`Section ${index + 1} speed`}
                value={String(section.speed)}
                options={SPEEDS.map((speed) => ({ id: String(speed), label: `${speed}×` }))}
                onChange={(speed) => update(section.id, { speed: Number(speed) })}
              />
              <div className="grid grid-cols-[1fr_1fr_auto] gap-1.5">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || currentTime >= section.end}
                  title="Start the section at the playhead"
                  onClick={() => update(section.id, { start: currentTime })}
                >
                  Start here
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || currentTime <= section.start}
                  title="End the section at the playhead"
                  onClick={() => update(section.id, { end: currentTime })}
                >
                  End here
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove section ${index + 1}`}
                  disabled={busy}
                  onClick={() => save(sections.filter((item) => item.id !== section.id))}
                >
                  <TrashIcon size={14} aria-hidden />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button
        size="lg"
        variant="outline"
        disabled={busy || currentTime >= takeLength - 0.2}
        onClick={() =>
          save([...sections, newSpeedSection(`speed-${Date.now().toString(36)}`, currentTime, takeLength)])
        }
      >
        Speed up from the playhead
      </Button>
    </section>
  );
}
