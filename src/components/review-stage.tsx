"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type RefObject as Ref } from "react";
import type { RefObject } from "react";
import { cancelActiveExport } from "@/components/export-panel";
import { sceneDataUrl } from "@/lib/backgrounds/wallpaper-canvas";
import { useCameraPlan } from "@/components/use-camera-plan";
import { useCaptions } from "@/components/use-captions";
import { cueAt, type CaptionCue, type CaptionSettings } from "@/lib/captions/captions";
import { captionFontFamily, drawCaption } from "@/lib/captions/draw-caption";
import { drawShortcut, shortcutAt } from "@/lib/zoom/keystrokes";
import { bubbleRect, cameraTime, type CameraLayout } from "@/lib/camera/bubble";
import { framedRect } from "@/lib/export/frame-layout";
import { drawPointerOverlay, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";
import { aspectRatio } from "@/lib/export/aspect";
import { viewAt, viewPlanRenders, type ViewPlan } from "@/lib/export/view-plan";
import { FULL_VIEW, type NormRect } from "@/lib/export/aspect";
import { blurActive, croppedSize, isFullFrame, regionToOutput, type BlurRegion } from "@/lib/edit/regions";
import { RegionEditor } from "@/components/region-editor";
import { speedAt, type SpeedSection } from "@/lib/edit/speed";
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
  paused: "Skipped pause",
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
  const frameEdits = useStudioStore((state) => state.frameEdits);
  const setFrameEdits = useStudioStore((state) => state.setFrameEdits);
  const regionEdit = useStudioStore((state) => state.regionEdit);
  // While a crop or blur is being placed, the player shows the whole raw frame, unframed.
  const editing = regionEdit !== null;
  const crop = editing || isFullFrame(frameEdits.crop) ? null : frameEdits.crop;
  const geometry = useStageGeometry(source, crop, editing);
  const { plan: cameraPlan } = useCameraPlan();
  const zooming = planRenders(cameraPlan) && !editing;
  const viewPlan = useMemo<ViewPlan | null>(() => {
    if (!geometry) return null;
    const plan: ViewPlan = { camera: zooming ? cameraPlan : null, fill: geometry.fill, crop };
    return viewPlanRenders(plan) ? plan : null;
  }, [geometry, zooming, cameraPlan, crop]);
  const editingBlurId = regionEdit?.kind === "blur" ? regionEdit.id : null;
  const shownBlurs = useMemo(
    () => frameEdits.blurs.filter((region) => region.id !== editingBlurId),
    [frameEdits.blurs, editingBlurId],
  );
  const blurLayerRef = useRef<HTMLDivElement>(null);
  const editedRegion =
    regionEdit?.kind === "crop"
      ? (frameEdits.crop ?? FULL_VIEW)
      : (frameEdits.blurs.find((region) => region.id === editingBlurId)?.rect ?? null);
  const { cues: captionCues, showing: captionsShowing } = useCaptions();
  const captionSettings = useStudioStore((state) => state.captions);
  const captionRef = useRef<HTMLCanvasElement>(null);
  const review = useStudioStore((state) => state.review);
  const cameraLayout = useStudioStore((state) => state.cameraLayout);
  const cameraRef = useRef<HTMLVideoElement>(null);
  const cameraInfo = review?.manifest.camera;
  const showCamera = Boolean(review?.cameraUrl && cameraInfo && cameraLayout.enabled) && !editing;
  const overlayRef = useRef<HTMLCanvasElement>(null);
  // Where the recording sits in the stage, by the same geometry the exporter uses.
  const box: CSSProperties | undefined = geometry?.box;
  useCameraSync(videoRef, cameraRef, showCamera ? (cameraInfo?.offsetSec ?? 0) : null);
  const bubble = showCamera && geometry ? bubbleStyle(geometry.shape, cameraLayout) : null;
  useViewPreview(
    videoRef,
    overlayRef,
    viewPlan,
    zooming ? cameraPlan : null,
    captionsShowing && captionSettings.position === "bottom" ? "top" : "bottom",
  );
  useCaptionPreview(videoRef, captionRef, captionsShowing && !editing ? captionCues : null, captionSettings);
  useBlurPreview(videoRef, blurLayerRef, viewPlan, shownBlurs);
  useSpeedPreview(videoRef, mode === "auto" ? frameEdits.speeds : NO_SECTIONS);

  return (
    <div
      className="relative aspect-video w-full overflow-hidden rounded-panel border border-hairline bg-black [container-type:inline-size]"
      data-framed={geometry?.wallpaper ? "" : undefined}
      data-shape={geometry?.reshaped ? "" : undefined}
    >
      {geometry?.outline ? <div aria-hidden className="absolute" style={geometry.outline} /> : null}
      {geometry?.wallpaper ? <div aria-hidden className="absolute" style={geometry.wallpaper} /> : null}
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
        {shownBlurs.length > 0 ? (
          <div ref={blurLayerRef} aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
            {shownBlurs.map((region) => (
              <div
                key={region.id}
                className="absolute hidden [-webkit-backdrop-filter:blur(14px)] [backdrop-filter:blur(14px)]"
              />
            ))}
          </div>
        ) : null}
        {editing && editedRegion ? (
          <RegionEditor
            kind={regionEdit.kind}
            label={regionEdit.kind === "crop" ? "Crop area" : "Blur area"}
            rect={editedRegion}
            onChange={(rect) => {
              if (regionEdit.kind === "crop") setFrameEdits({ crop: rect });
              else
                setFrameEdits({
                  blurs: frameEdits.blurs.map((region) => (region.id === editingBlurId ? { ...region, rect } : region)),
                });
            }}
          />
        ) : null}
        {captionsShowing && !editing ? (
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
 * The export's geometry shown live in the 16:9 player: the output area (its
 * chosen shape), the wallpaper behind it, and the box the recording fills,
 * inset and rounded exactly as the exporter will. Null until the video size is known.
 */
function useStageGeometry(raw: { width: number; height: number } | null, crop: NormRect | null, editing: boolean) {
  const storedBackground = useFrameStore((state) => state.background);
  const pro = useLicenceStore((state) => state.plan === "pro");
  const background = pro && !editing ? storedBackground : NO_BACKGROUND;
  const style = useFrameStore((state) => state.style);
  const storedLayout = useFrameStore((state) => state.layout);
  const layout = editing ? { aspect: "source" as const, fit: storedLayout.fit } : storedLayout;
  const image = useWallpaperPreview(background);

  return useMemo(() => {
    if (!raw) return null;
    // The recording's shape is the crop's; zoom and fill maths stay in full-frame terms.
    const source = croppedSize(raw.width, raw.height, crop);
    const stage = { width: 1600, height: 900 };
    const ratio = aspectRatio(layout.aspect, source.width, source.height);
    const reshaped = Math.abs(ratio - source.width / source.height) > 0.01;
    const fillShape = reshaped && layout.fit === "fill";
    // The output area, in its own shape, contained in the stage.
    const out = framedRect(stage.width, stage.height, ratio * 1000, 1000, 0);
    // The recording's shape: the output's when filling, its own otherwise.
    const shape = fillShape ? { width: ratio * 1000, height: 1000 } : { width: source.width, height: source.height };
    const framed = image !== null;
    const inner = framedRect(out.width, out.height, shape.width, shape.height, framed ? style.padding : 0);
    const pct = (value: number, of: number) => `${(value / of) * 100}%`;
    const area: CSSProperties = {
      left: pct(out.x, stage.width),
      top: pct(out.y, stage.height),
      width: pct(out.width, stage.width),
      height: pct(out.height, stage.height),
    };
    const radiusPx = framed ? Math.min(inner.width, inner.height) * style.radius : 0;
    const box: CSSProperties = {
      left: pct(out.x + inner.x, stage.width),
      top: pct(out.y + inner.y, stage.height),
      width: pct(inner.width, stage.width),
      height: pct(inner.height, stage.height),
      // The stage is a size container, so cqw keeps corners and shadow in proportion at any width.
      borderRadius: radiusPx ? `calc(${(radiusPx / stage.width) * 100} * 1cqw)` : undefined,
      boxShadow: framed && style.shadow ? "0 1.2cqw 3.5cqw rgba(0,0,0,0.55)" : undefined,
    };
    const wallpaper: CSSProperties | null = image
      ? {
          ...area,
          backgroundImage: `url(${image})`,
          // Dithered art keeps its hard pixels; shaders are smooth.
          imageRendering: background.kind === "shader" ? "auto" : "pixelated",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }
      : null;
    // A new shape with no wallpaper: outline the output so its edges are visible.
    const outline: CSSProperties | null =
      reshaped && !image ? { ...area, boxShadow: "0 0 0 1px rgba(255,255,255,0.14)" } : null;
    return {
      box,
      wallpaper,
      outline,
      reshaped,
      shape: { width: shape.width, height: shape.height },
      fill: fillShape ? { ratio, sourceWidth: raw.width, sourceHeight: raw.height } : null,
    };
  }, [raw, crop, layout.aspect, layout.fit, image, style.padding, style.radius, style.shadow, background.kind]);
}

/**
 * Live view in the player: every animation frame, crops the video to the
 * auto-zoom camera and the output shape's fill window for its current time (a
 * CSS transform, no re-render) and draws the cursor and click ripples.
 */
function useViewPreview(
  videoRef: Ref<HTMLVideoElement | null>,
  overlayRef: Ref<HTMLCanvasElement | null>,
  plan: ViewPlan | null,
  pointer: CameraPlan | null,
  shortcutPosition: "top" | "bottom",
) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!plan) {
      video.style.transform = "";
      return;
    }
    let raf = 0;
    const family = captionFontFamily();
    const frame = () => {
      const t = video.currentTime;
      const view = viewAt(plan, t);
      video.style.transformOrigin = "0 0";
      const whole = view.w > 0.9995 && view.h > 0.9995;
      video.style.transform = whole
        ? ""
        : `scale(${1 / view.w}, ${1 / view.h}) translate(${-view.x * 100}%, ${-view.y * 100}%)`;
      const canvas = overlayRef.current;
      if (canvas && pointer) {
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
          drawPointerOverlay(ctx, pointer, t, view, { x: 0, y: 0, width, height });
          const press = pointer.shortcuts ? shortcutAt(pointer.shortcuts, t) : null;
          if (press) {
            drawShortcut(ctx, { x: 0, y: 0, width, height }, press.label, press.opacity, shortcutPosition, family);
          }
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      video.style.transform = "";
    };
  }, [videoRef, overlayRef, plan, pointer, shortcutPosition]);
}

const NO_SECTIONS: SpeedSection[] = [];

/** Plays speed sections fast and muted, as the export will (edited preview only). */
function useSpeedPreview(videoRef: Ref<HTMLVideoElement | null>, sections: SpeedSection[]) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let raf = 0;
    let applied = 1;
    const frame = () => {
      const speed = speedAt(sections, video.currentTime);
      if (speed !== applied) {
        applied = speed;
        video.playbackRate = speed;
        video.muted = speed !== 1;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      video.playbackRate = 1;
      video.muted = false;
    };
  }, [videoRef, sections]);
}

/**
 * Places the blurred areas over the player each frame: mapped through the
 * current view (crop, zoom, fill) and shown only while they're active.
 */
function useBlurPreview(
  videoRef: Ref<HTMLVideoElement | null>,
  layerRef: Ref<HTMLDivElement | null>,
  plan: ViewPlan | null,
  blurs: BlurRegion[],
) {
  useEffect(() => {
    const video = videoRef.current;
    if (!video || blurs.length === 0) return;
    let raf = 0;
    const unit = { x: 0, y: 0, width: 100, height: 100 };
    const frame = () => {
      const layer = layerRef.current;
      if (layer) {
        const t = video.currentTime;
        const view = plan ? viewAt(plan, t) : FULL_VIEW;
        blurs.forEach((region, index) => {
          const element = layer.children[index] as HTMLElement | undefined;
          if (!element) return;
          const area = blurActive(region, t) ? regionToOutput(region.rect, view, unit) : null;
          if (!area) {
            element.style.display = "none";
            return;
          }
          element.style.display = "block";
          element.style.left = `${area.x}%`;
          element.style.top = `${area.y}%`;
          element.style.width = `${area.width}%`;
          element.style.height = `${area.height}%`;
        });
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [videoRef, layerRef, plan, blurs]);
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
