"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { TrashIcon } from "@/components/ui/animated-icons";
import { formatElapsed } from "@/lib/format-elapsed";
import { isFullFrame, newBlurRegion, type BlurRegion } from "@/lib/edit/regions";
import { useStudioStore } from "@/store/use-studio-store";

const DEFAULT_CROP = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };

/** Crop the screen and blur areas (emails, keys, faces). Placed by dragging on the player. */
export function FrameEditsPanel() {
  const review = useStudioStore((state) => state.review);
  const edits = useStudioStore((state) => state.frameEdits);
  const setEdits = useStudioStore((state) => state.setFrameEdits);
  const regionEdit = useStudioStore((state) => state.regionEdit);
  const setRegionEdit = useStudioStore((state) => state.setRegionEdit);
  const currentTime = useStudioStore((state) => state.currentTime);
  const busy = useStudioStore((state) => state.exportState.status === "running");

  // Escape finishes placing a region.
  useEffect(() => {
    if (!regionEdit) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setRegionEdit(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [regionEdit, setRegionEdit]);

  if (!review) return null;
  const cropping = regionEdit?.kind === "crop";
  const cropped = !isFullFrame(edits.crop);
  const crop = edits.crop;

  const updateBlur = (id: string, patch: Partial<BlurRegion>) =>
    setEdits({ blurs: edits.blurs.map((region) => (region.id === id ? { ...region, ...patch } : region)) });

  return (
    <section className="flex flex-col gap-4" aria-labelledby="frame-edits-title">
      <h2 id="frame-edits-title" className="flex h-8 items-center text-sm font-semibold tracking-[-0.01em]">
        Crop and blur
      </h2>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[13px] text-muted-foreground">Crop</span>
          <span className="font-num text-xs tabular-nums text-muted-foreground">
            {cropped && crop
              ? `${Math.round(crop.w * 100)}% × ${Math.round(crop.h * 100)}% of the screen`
              : "Whole screen"}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button
            size="lg"
            variant={cropping ? "default" : "outline"}
            disabled={busy}
            onClick={() => {
              if (cropping) return setRegionEdit(null);
              if (!cropped) setEdits({ crop: DEFAULT_CROP });
              setRegionEdit({ kind: "crop" });
            }}
          >
            {cropping ? "Done" : cropped ? "Adjust crop" : "Crop"}
          </Button>
          <Button
            size="lg"
            variant="ghost"
            disabled={busy || !cropped}
            onClick={() => {
              setEdits({ crop: null });
              if (cropping) setRegionEdit(null);
            }}
          >
            Remove crop
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-[13px] text-muted-foreground">Blur</span>
        {edits.blurs.length === 0 ? (
          <p className="text-xs leading-5 text-muted-foreground">
            Hide emails, keys or faces. The blur follows zoom and crop, and is burned into every export.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {edits.blurs.map((region, index) => {
              const placing = regionEdit?.kind === "blur" && regionEdit.id === region.id;
              return (
                <li key={region.id} className="flex flex-col gap-2 rounded-control border border-control-line p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">Blur {index + 1}</span>
                    <span className="font-num text-xs tabular-nums text-muted-foreground">{span(region)}</span>
                  </div>
                  <div className="grid grid-cols-[1fr_1fr_1fr_auto] gap-1.5">
                    <Button
                      size="sm"
                      variant={placing ? "default" : "outline"}
                      disabled={busy}
                      onClick={() => setRegionEdit(placing ? null : { kind: "blur", id: region.id })}
                    >
                      {placing ? "Done" : "Move"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      title="Start the blur at the playhead"
                      onClick={() =>
                        updateBlur(region.id, {
                          start: currentTime,
                          end: region.end !== null && region.end <= currentTime ? null : region.end,
                        })
                      }
                    >
                      Start here
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      title="End the blur at the playhead"
                      onClick={() =>
                        updateBlur(region.id, {
                          end: currentTime,
                          start: region.start !== null && region.start >= currentTime ? null : region.start,
                        })
                      }
                    >
                      End here
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Remove blur ${index + 1}`}
                      disabled={busy}
                      onClick={() => {
                        if (placing) setRegionEdit(null);
                        setEdits({ blurs: edits.blurs.filter((item) => item.id !== region.id) });
                      }}
                    >
                      <TrashIcon size={14} aria-hidden />
                    </Button>
                  </div>
                  {region.start !== null || region.end !== null ? (
                    <button
                      type="button"
                      className="studio-link h-6 self-start text-xs"
                      onClick={() => updateBlur(region.id, { start: null, end: null })}
                    >
                      Blur the whole take
                    </button>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
        <Button
          size="lg"
          variant="outline"
          disabled={busy}
          onClick={() => {
            const region = newBlurRegion(`blur-${Date.now().toString(36)}`);
            setEdits({ blurs: [...edits.blurs, region] });
            setRegionEdit({ kind: "blur", id: region.id });
          }}
        >
          Add blur area
        </Button>
        {regionEdit ? (
          <p className="text-xs leading-5 text-muted-foreground" role="status">
            Drag on the player to place it. Press Esc or Done when it&apos;s right.
          </p>
        ) : null}
      </div>
    </section>
  );
}

function span(region: BlurRegion): string {
  if (region.start === null && region.end === null) return "Whole take";
  const from = region.start === null ? "Start" : formatElapsed(region.start * 1000);
  const to = region.end === null ? "end" : formatElapsed(region.end * 1000);
  return `${from} to ${to}`;
}
