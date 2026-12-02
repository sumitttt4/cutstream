"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { RefObject } from "react";
import { cancelActiveExport } from "@/components/export-panel";
import { sceneDataUrl } from "@/lib/backgrounds/wallpaper-canvas";
import { framedRect } from "@/lib/export/frame-layout";
import { NO_BACKGROUND } from "@/lib/backgrounds/types";
import { useFrameStore } from "@/store/use-frame-store";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";
import type { CutReason } from "@/lib/types";
import { Button } from "@/components/ui/button";

const SKIP_LABEL: Record<CutReason, string> = {
  silence: "Skipped silence",
  idle: "Skipped idle",
  retake: "Skipped retake",
  manual: "Skipped cut",
};

/** The review player: raw take, skip-cut pill, and the export overlay. */
export function ReviewStage({
  videoRef,
  mediaUrl,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  mediaUrl: string;
}) {
  const skipFlash = useStudioStore((state) => state.skipFlash);
  const mode = useStudioStore((state) => state.mode);
  const exportState = useStudioStore((state) => state.exportState);
  const [visibleKey, setVisibleKey] = useState<number | null>(null);
  const [source, setSource] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    if (!skipFlash) return;
    const show = window.setTimeout(() => setVisibleKey(skipFlash.key), 0);
    const hide = window.setTimeout(() => setVisibleKey(null), 1100);
    return () => {
      window.clearTimeout(show);
      window.clearTimeout(hide);
    };
  }, [skipFlash]);

  const exporting = exportState.status === "running";
  const preview = useFramePreview(source);

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-panel border border-hairline bg-black [container-type:inline-size]"
      data-framed={preview ? "" : undefined}
    >
      {preview ? <div aria-hidden className="absolute [image-rendering:pixelated]" style={preview.wallpaper} /> : null}
      <video
        ref={videoRef}
        src={mediaUrl}
        className={preview ? "absolute object-fill" : "h-full w-full object-contain"}
        style={preview?.video}
        playsInline
        preload="auto"
        onLoadedMetadata={(event) => {
          const { videoWidth, videoHeight } = event.currentTarget;
          if (videoWidth > 0 && videoHeight > 0) setSource({ width: videoWidth, height: videoHeight });
        }}
      />
      <p className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-[6px] border border-control-line bg-black/70 px-1.5 py-0.5 font-num text-[10px] uppercase tracking-wide text-muted-foreground backdrop-blur-sm">
        {mode === "auto" ? "Auto-cut preview" : "Original raw"}
      </p>
      {skipFlash && visibleKey === skipFlash.key ? (
        <p
          key={skipFlash.key}
          className="skip-pill pointer-events-none absolute right-3 top-3 rounded-[8px] border border-control-line bg-black/75 px-2.5 py-1 font-num text-xs tabular-nums text-ink backdrop-blur-sm"
          role="status"
        >
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" aria-hidden />
          {SKIP_LABEL[skipFlash.reason]} · {skipFlash.seconds.toFixed(1)} s
        </p>
      ) : null}
      {exporting ? (
        <div className="studio-fade absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 px-6 backdrop-blur-sm">
          <p className="font-num text-sm tabular-nums text-ink">Exporting {Math.round(exportState.progress * 100)}%</p>
          <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-primary" style={{ width: `${exportState.progress * 100}%` }} />
          </div>
          <Button size="lg" variant="outline" onClick={cancelActiveExport}>
            Cancel export
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The export framing shown live in the player: wallpaper filling the output
 * area (the source's aspect, contained in the 16:9 stage) and the video inset
 * by the same geometry the exporter uses. Null when there is no background.
 */
function useFramePreview(source: { width: number; height: number } | null) {
  const storedBackground = useFrameStore((state) => state.background);
  const pro = useLicenceStore((state) => state.plan === "pro");
  const background = pro ? storedBackground : NO_BACKGROUND;
  const style = useFrameStore((state) => state.style);
  const image = useMemo(() => {
    if (background.kind === "scene") return sceneDataUrl(background, 320, 180);
    if (background.kind === "upload") return background.dataUrl;
    return null;
  }, [background]);

  if (!image || !source) return null;
  // Output area inside the 16:9 stage (percent of the stage).
  const stage = { width: 1600, height: 900 };
  const out = framedRect(stage.width, stage.height, source.width, source.height, 0);
  // Recording inside the output, in output pixels scaled to the stage.
  const inner = framedRect(out.width, out.height, source.width, source.height, style.padding);
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;
  const radiusPx = Math.min(inner.width, inner.height) * style.radius;
  // The stage is a size container, so cqw keeps corners and shadow in proportion at any width.
  const radius = `calc(${(radiusPx / stage.width) * 100} * 1cqw)`;
  const wallpaper: CSSProperties = {
    left: pct(out.x, stage.width),
    top: pct(out.y, stage.height),
    width: pct(out.width, stage.width),
    height: pct(out.height, stage.height),
    backgroundImage: `url(${image})`,
    backgroundSize: "cover",
    backgroundPosition: "center",
  };
  const video: CSSProperties = {
    left: pct(out.x + inner.x, stage.width),
    top: pct(out.y + inner.y, stage.height),
    width: pct(inner.width, stage.width),
    height: pct(inner.height, stage.height),
    borderRadius: radius,
    boxShadow: style.shadow ? "0 1.2cqw 3.5cqw rgba(0,0,0,0.55)" : undefined,
  };
  return { wallpaper, video };
}
