"use client";

import { ProTag } from "@/components/licence-dialog";
import { RangeSlider } from "@/components/range-slider";
import { Button } from "@/components/ui/button";
import { useCameraPlan } from "@/components/use-camera-plan";
import { formatElapsed } from "@/lib/format-elapsed";
import { DEFAULT_ZOOM, ZOOM_SCALE_LIMITS } from "@/lib/zoom/zoom-planner";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";

/** Where people get the browser extension (Chrome Web Store listing). */
const EXTENSION_URL = process.env.NEXT_PUBLIC_EXTENSION_URL || "";

/**
 * Auto-zoom for tab recordings made with the CutStream extension: zooms on
 * clicks and typing, a smooth cursor, and a list of zooms to remove or restore.
 */
export function AutoZoomPanel({ onJump }: { onJump: (time: number) => void }) {
  const zoom = useStudioStore((state) => state.zoom);
  const setZoom = useStudioStore((state) => state.setZoom);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const openLicence = useLicenceStore((state) => state.openDialog);
  const { plan, allowed } = useCameraPlan();

  if (!plan) {
    return (
      <section className="flex flex-col gap-3" aria-labelledby="zoom-title">
        <h2 id="zoom-title" className="flex h-8 items-center text-sm font-semibold tracking-[-0.01em]">
          Auto-zoom
        </h2>
        <p className="text-xs leading-5 text-muted-foreground">
          Record a Chrome tab with the CutStream extension installed and the take zooms in on your clicks and typing,
          with a smooth cursor and your keyboard shortcuts.
        </p>
        {EXTENSION_URL ? (
          <a
            href={EXTENSION_URL}
            target="_blank"
            rel="noopener"
            className="studio-link -my-1 w-fit py-1 text-xs font-semibold text-ink"
          >
            Get the Chrome extension
          </a>
        ) : null}
      </section>
    );
  }

  const disabled = new Set(zoom.disabledIds);
  const toggleSegment = (id: string) =>
    setZoom({
      disabledIds: disabled.has(id) ? zoom.disabledIds.filter((other) => other !== id) : [...zoom.disabledIds, id],
    });

  return (
    <section className="flex flex-col gap-4" aria-labelledby="zoom-title">
      <div className="flex h-8 items-center justify-between gap-2">
        <h2 id="zoom-title" className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em]">
          Auto-zoom
          {allowed ? null : <ProTag />}
        </h2>
        <span className="font-num text-xs tabular-nums text-muted-foreground">
          {plan.segments.length} {plan.segments.length === 1 ? "zoom" : "zooms"}
        </span>
      </div>

      {allowed ? null : (
        <div className="flex flex-col gap-3 rounded-control border border-amber/25 bg-amber/[0.06] p-3.5">
          <p className="text-sm leading-6 text-ink">
            This take has <span className="font-num font-semibold text-amber">{plan.segments.length}</span> zoom
            {plan.segments.length === 1 ? "" : "s"} on your clicks and typing, ready to apply.
          </p>
          <Button
            size="lg"
            variant="default"
            className="w-full"
            onClick={() => openLicence(true, "Auto-zoom is part of Pro.")}
          >
            Unlock auto-zoom
          </Button>
        </div>
      )}

      <div className={`flex flex-col gap-4 ${allowed ? "" : "pointer-events-none opacity-45"}`} inert={!allowed}>
        <div className="grid grid-cols-3 gap-2">
          <Switch label="Zoom" checked={zoom.enabled} disabled={busy} onChange={(enabled) => setZoom({ enabled })} />
          <Switch label="Cursor" checked={zoom.cursor} disabled={busy} onChange={(cursor) => setZoom({ cursor })} />
          <Switch
            label="Keys"
            checked={zoom.keystrokes !== false}
            disabled={busy}
            onChange={(keystrokes) => setZoom({ keystrokes })}
          />
        </div>
        <p className="-mt-2 text-xs leading-5 text-muted-foreground">
          Keys shows shortcuts like ⌘S over the video. Typed text is never recorded.
        </p>
        <RangeSlider
          label="Zoom level"
          value={zoom.scale}
          min={ZOOM_SCALE_LIMITS[0]}
          max={ZOOM_SCALE_LIMITS[1]}
          step={0.05}
          defaultValue={DEFAULT_ZOOM.scale}
          format={(value) => `${value.toFixed(2)}×`}
          disabled={busy || !zoom.enabled}
          onGestureStart={() => undefined}
          onKeyDown={() => undefined}
          onChange={(scale) => setZoom({ scale })}
          onReset={() => setZoom({ scale: DEFAULT_ZOOM.scale })}
        />
        {plan.segments.length > 0 ? (
          <ul className="flex flex-col gap-1" aria-label="Zooms">
            {plan.segments.map((segment) => {
              const off = disabled.has(segment.id) || !zoom.enabled;
              return (
                <li key={segment.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    className={`flex h-8 min-w-0 flex-1 items-center gap-2.5 rounded-[8px] px-2 text-left font-num text-xs tabular-nums transition-colors duration-150 hover:bg-white/[0.05] ${
                      off ? "text-muted-foreground line-through decoration-white/30" : "text-ink"
                    }`}
                    onClick={() => onJump(segment.start)}
                    aria-label={`Jump to zoom at ${formatElapsed(segment.start * 1000)}`}
                  >
                    <span className={`h-2 w-2 shrink-0 rounded-full ${off ? "bg-white/20" : "bg-teal"}`} aria-hidden />
                    {formatElapsed(segment.start * 1000)} to {formatElapsed(segment.end * 1000)}
                  </button>
                  <button
                    type="button"
                    className="studio-chip"
                    disabled={busy || !zoom.enabled}
                    onClick={() => toggleSegment(segment.id)}
                  >
                    {disabled.has(segment.id) ? "Restore" : "Remove"}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            No clicks or typing in this take, so there is nothing to zoom.
          </p>
        )}
      </div>
    </section>
  );
}

function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <Button
      size="lg"
      variant={checked ? "outline" : "ghost"}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`justify-between px-3 text-sm font-medium ${checked ? "text-ink" : "text-muted-foreground"}`}
    >
      {label}
      <span
        className={`h-2 w-2 rounded-full transition-colors duration-150 ${
          checked ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"
        }`}
        aria-hidden
      />
    </Button>
  );
}
