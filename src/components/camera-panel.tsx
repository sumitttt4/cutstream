"use client";

import { RangeSlider } from "@/components/range-slider";
import { Segmented } from "@/components/segmented";
import { Button } from "@/components/ui/button";
import { BUBBLE_SIZE_LIMITS, DEFAULT_CAMERA_LAYOUT, type BubbleCorner, type BubbleShape } from "@/lib/camera/bubble";
import { useStudioStore } from "@/store/use-studio-store";

const CORNERS: Array<{ id: BubbleCorner; label: string }> = [
  { id: "top-left", label: "Top left" },
  { id: "top-right", label: "Top right" },
  { id: "bottom-left", label: "Bottom left" },
  { id: "bottom-right", label: "Bottom right" },
];

/** Webcam bubble: show or hide it, and pick its shape, size and corner. */
export function CameraPanel() {
  const review = useStudioStore((state) => state.review);
  const layout = useStudioStore((state) => state.cameraLayout);
  const setLayout = useStudioStore((state) => state.setCameraLayout);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  if (!review) return null;

  return (
    <section className="flex flex-col gap-4" aria-labelledby="camera-title">
      <h2 id="camera-title" className="flex h-8 items-center text-sm font-semibold tracking-[-0.01em]">
        Camera
      </h2>
      {!review.camera ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Turn on the camera button next to Record before your next take to add a webcam bubble.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <Button
            size="lg"
            variant={layout.enabled ? "outline" : "ghost"}
            role="switch"
            aria-checked={layout.enabled}
            disabled={busy}
            onClick={() => setLayout({ enabled: !layout.enabled })}
            className={`justify-between px-3 text-sm font-medium ${layout.enabled ? "text-ink" : "text-muted-foreground"}`}
          >
            Show camera
            <span
              className={`h-2 w-2 rounded-full transition-colors duration-150 ${layout.enabled ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"}`}
              aria-hidden
            />
          </Button>
          <div
            className={`flex flex-col gap-4 ${layout.enabled ? "" : "pointer-events-none opacity-45"}`}
            inert={!layout.enabled}
          >
            <Segmented
              label="Shape"
              value={layout.shape}
              options={[
                { id: "circle", label: "Circle" },
                { id: "rounded", label: "Rounded" },
                { id: "square", label: "Square" },
              ]}
              onChange={(shape) => setLayout({ shape: shape as BubbleShape })}
            />
            <RangeSlider
              label="Camera size"
              value={layout.size}
              min={BUBBLE_SIZE_LIMITS[0]}
              max={BUBBLE_SIZE_LIMITS[1]}
              step={0.01}
              defaultValue={DEFAULT_CAMERA_LAYOUT.size}
              format={(value) => `${Math.round(value * 100)}%`}
              onGestureStart={() => undefined}
              onKeyDown={() => undefined}
              onChange={(size) => setLayout({ size })}
              onReset={() => setLayout({ size: DEFAULT_CAMERA_LAYOUT.size })}
            />
            <div role="group" aria-label="Corner" className="grid grid-cols-2 gap-1.5">
              {CORNERS.map((corner) => (
                <button
                  key={corner.id}
                  type="button"
                  aria-pressed={layout.corner === corner.id}
                  onClick={() => setLayout({ corner: corner.id })}
                  className={`h-9 rounded-[8px] border text-xs font-semibold transition-colors duration-150 ${
                    layout.corner === corner.id
                      ? "border-primary/60 bg-primary/10 text-ink"
                      : "border-control-line text-muted-foreground hover:text-ink"
                  }`}
                >
                  {corner.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
