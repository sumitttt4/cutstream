"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject as Ref } from "react";
import type { RefObject } from "react";
import { cancelActiveExport } from "@/components/export-panel";
import { sceneDataUrl } from "@/lib/backgrounds/wallpaper-canvas";
import { useCameraPlan } from "@/components/use-camera-plan";
import { useCaptions } from "@/components/use-captions";
import { cueAt, type CaptionCue, type CaptionSettings } from "@/lib/captions/captions";
import { drawCaption } from "@/lib/captions/draw-caption";
import { bubbleRect, cameraTime, type CameraLayout } from "@/lib/camera/bubble";
import { framedRect } from "@/lib/export/frame-layout";
import { cameraFor, drawPointerOverlay, normalisedView, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";
import { generatedArtDataUrl, shaderSceneDataUrl } from "@/lib/backgrounds/shader-render";
import { NO_BACKGROUND, type BackgroundChoice } from "@/lib/backgrounds/types";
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
  const { plan: cameraPlan } = useCameraPlan();
  const zooming = planRenders(cameraPlan);
  const { cues: captionCues, showing: captionsShowing } = useCaptions();
  const captionSettings = useStudioStore((state) => state.captions);
  const captionRef = useRef<HTMLCanvasElement>(null);
  const review = useStudioStore((state) => state.review);
  const cameraLayout = useStudioStore((state) => state.cameraLayout);
  const cameraRef = useRef<HTMLVideoElement>(null);
  const cameraInfo = review?.manifest.camera;
  const showCamera = Boolean(review?.cameraUrl && cameraInfo && cameraLayout.enabled);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  // Where the recording sits in the stage: framed, or its own aspect (for zoom maths), or filling it.
  const box: CSSProperties | undefined =
    preview?.video ?? ((zooming || captionsShowing || showCamera) && source ? outputBox(source) : undefined);
  useCameraSync(videoRef, cameraRef, showCamera ? (cameraInfo?.offsetSec ?? 0) : null);
  const bubble = showCamera && source ? bubbleStyle(source, cameraLayout) : null;
  useCameraPreview(videoRef, overlayRef, zooming ? cameraPlan : null);
  useCaptionPreview(videoRef, captionRef, captionsShowing ? captionCues : null, captionSettings);

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-panel border border-hairline bg-black [container-type:inline-size]"
      data-framed={preview ? "" : undefined}
    >
      {preview ? <div aria-hidden className="absolute" style={preview.wallpaper} /> : null}
      <div
        className={box ? "absolute overflow-hidden" : "absolute inset-0"}
        style={box}
        data-zooming={zooming ? "" : undefined}
      >
        <video
          ref={videoRef}
          src={mediaUrl}
          className={`h-full w-full ${box ? "object-fill" : "object-contain"}`}
          playsInline
          preload="auto"
          onLoadedMetadata={(event) => {
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth > 0 && videoHeight > 0) setSource({ width: videoWidth, height: videoHeight });
          }}
        />
        {zooming ? (
          <canvas ref={overlayRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
        ) : null}
        {bubble && review?.cameraUrl ? (
          <video
            ref={cameraRef}
            src={review.cameraUrl}
            muted
            playsInline
            preload="auto"
            aria-label="Camera"
            className="pointer-events-none absolute object-cover shadow-[0_8px_24px_rgba(0,0,0,0.45)]"
            style={bubble}
          />
        ) : null}
        {captionsShowing ? (
          <canvas ref={captionRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
        ) : null}
      </div>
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
          {SKIP_LABEL[skipFlash.reason]}, {skipFlash.seconds.toFixed(1)} s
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
  const image = useWallpaperPreview(background);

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
    // Dithered art keeps its hard pixels; shaders are smooth.
    imageRendering: background.kind === "shader" ? "auto" : "pixelated",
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

/** The source's own aspect, contained in the 16:9 stage, as percentages. */
function outputBox(source: { width: number; height: number }): CSSProperties {
  const out = framedRect(1600, 900, source.width, source.height, 0);
  return {
    left: `${(out.x / 1600) * 100}%`,
    top: `${(out.y / 900) * 100}%`,
    width: `${(out.width / 1600) * 100}%`,
    height: `${(out.height / 900) * 100}%`,
  };
}

/**
 * Live auto-zoom in the player: every animation frame, crops the video to the
 * camera for its current time (a CSS transform, no re-render) and draws the
 * smoothed cursor and click ripples on a canvas above it.
 */
function useCameraPreview(
  videoRef: Ref<HTMLVideoElement | null>,
  overlayRef: Ref<HTMLCanvasElement | null>,
  plan: CameraPlan | null,
) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!plan) {
      video.style.transform = "";
      return;
    }
    let raf = 0;
    const frame = () => {
      const t = video.currentTime;
      const camera = cameraFor(plan, t);
      const view = normalisedView(camera);
      video.style.transformOrigin = "0 0";
      video.style.transform =
        camera.scale > 1.0005 ? `scale(${1 / view.w}) translate(${-view.x * 100}%, ${-view.y * 100}%)` : "";
      const canvas = overlayRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(rect.width * dpr));
        const height = Math.max(1, Math.round(rect.height * dpr));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, width, height);
          drawPointerOverlay(ctx, plan, t, camera, { x: 0, y: 0, width, height });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      video.style.transform = "";
    };
  }, [videoRef, overlayRef, plan]);
}

/** Preview image for a background: generated scenes inline, shaders rendered once (async). */
function useWallpaperPreview(background: BackgroundChoice): string | null {
  const sync = useMemo(() => {
    if (background.kind === "scene") return sceneDataUrl(background, 320, 180);
    if (background.kind === "upload") return background.dataUrl;
    return null;
  }, [background]);
  const [shader, setShader] = useState<{ key: string; url: string } | null>(null);
  const shaderKey =
    background.kind === "shader"
      ? `${background.shader}:${background.seed}`
      : background.kind === "generated"
        ? `generated:${background.seed}`
        : null;
  useEffect(() => {
    if ((background.kind !== "shader" && background.kind !== "generated") || !shaderKey) return;
    let cancelled = false;
    const render =
      background.kind === "shader"
        ? shaderSceneDataUrl(background.shader, background.seed, 640, 360)
        : generatedArtDataUrl(background.seed, 640, 360);
    void render.then(
      (url) => {
        if (!cancelled) setShader({ key: shaderKey, url });
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [background, shaderKey]);
  if (background.kind === "shader" || background.kind === "generated") {
    return shader && shader.key === shaderKey ? shader.url : null;
  }
  return sync;
}

/** Draws the current caption over the player each frame, with the export's own renderer. */
function useCaptionPreview(
  videoRef: Ref<HTMLVideoElement | null>,
  canvasRef: Ref<HTMLCanvasElement | null>,
  cues: CaptionCue[] | null,
  settings: CaptionSettings,
) {
  const { style, position } = settings;
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !cues) return;
    let raf = 0;
    let lastKey = "";
    const frame = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        const width = Math.max(1, Math.round(rect.width * dpr));
        const height = Math.max(1, Math.round(rect.height * dpr));
        const cue = cueAt(cues, video.currentTime);
        const key = `${width}x${height}:${cue?.id ?? ""}:${cue?.text ?? ""}`;
        if (key !== lastKey) {
          lastKey = key;
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.clearRect(0, 0, width, height);
            if (cue) drawCaption(ctx, { x: 0, y: 0, width, height }, cue.text, style, position);
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, canvasRef, cues, style, position]);
}

/** Bubble position and shape as percentages of the recording box. */
function bubbleStyle(source: { width: number; height: number }, layout: CameraLayout): CSSProperties {
  const b = bubbleRect({ x: 0, y: 0, width: source.width, height: source.height }, layout);
  const pct = (value: number, of: number) => `${(value / of) * 100}%`;
  return {
    left: pct(b.x, source.width),
    top: pct(b.y, source.height),
    width: pct(b.width, source.width),
    height: pct(b.height, source.height),
    borderRadius: `${pct(b.radius, b.width)} / ${pct(b.radius, b.height)}`,
  };
}

/** Keeps the camera video on the main video's clock (offset by the camera's later start). */
function useCameraSync(
  mainRef: Ref<HTMLVideoElement | null>,
  cameraRef: Ref<HTMLVideoElement | null>,
  offsetSec: number | null,
) {
  useEffect(() => {
    if (offsetSec === null) return;
    let raf = 0;
    const frame = () => {
      const main = mainRef.current;
      const camera = cameraRef.current;
      if (main && camera && camera.readyState >= 1) {
        const target = cameraTime(main.currentTime, offsetSec);
        const drift = Math.abs(camera.currentTime - target);
        if (main.paused) {
          if (!camera.paused) camera.pause();
          if (drift > 0.04) camera.currentTime = target;
        } else {
          if (drift > 0.2) camera.currentTime = target;
          if (camera.paused) void camera.play().catch(() => undefined);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [mainRef, cameraRef, offsetSec]);
}
