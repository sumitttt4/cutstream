"use client";

import { useSyncExternalStore } from "react";
import { FileExportIcon, Film02Icon, Gif01Icon } from "@hugeicons/core-free-icons";
import { buildEdl, copyEdl, downloadBlob, downloadEdl, edlFileName } from "@/lib/export/edl-exporter";
import { ExportCancelled, exportTrimmed, type ExportRequest } from "@/lib/export/video-exporter";
import { exportGif } from "@/lib/export/gif-exporter";
import { applySpeed } from "@/lib/edit/speed";
import { GIF_FPS, GIF_MAX_SECONDS, GIF_WIDTHS, type GifFps, type GifWidth } from "@/lib/export/gif-plan";
import { formatElapsed } from "@/lib/format-elapsed";
import { useLicenceStore } from "@/store/use-licence-store";
import { useCameraPlan } from "@/components/use-camera-plan";
import { useCaptions } from "@/components/use-captions";
import { useFrameStore } from "@/store/use-frame-store";
import { useStudioStore } from "@/store/use-studio-store";
import { BackgroundPicker } from "@/components/background-picker";
import { Segmented } from "@/components/segmented";
import { OUTPUT_ASPECTS, type FitMode, type OutputAspect } from "@/lib/export/aspect";
import { AnimatedIcon, CopyIcon, DownloadIcon } from "@/components/ui/animated-icons";
import { Button, buttonLinkProps } from "@/components/ui/button";

let activeExport: AbortController | null = null;

export function cancelActiveExport(): void {
  activeExport?.abort();
}

export function ExportPanel({ onBeforeExport }: { onBeforeExport: () => void }) {
  const review = useStudioStore((state) => state.review);
  const cutList = useStudioStore((state) => state.cutList);
  const rules = useStudioStore((state) => state.rules);
  const exportState = useStudioStore((state) => state.exportState);
  const setExportState = useStudioStore((state) => state.setExportState);
  const setNotice = useStudioStore((state) => state.setNotice);
  const setError = useStudioStore((state) => state.setError);
  const { plan: cameraPlan } = useCameraPlan();
  const { cues: captionCues, showing: captionsShowing } = useCaptions();
  const captions = useStudioStore((state) => state.captions);

  if (!review || !cutList) return null;
  const running = exportState.status === "running";
  const nothingKept = cutList.kept.length === 0;

  const start = async (kind: "video" | "gif") => {
    if (running || nothingKept) return;

    onBeforeExport();
    const controller = new AbortController();
    activeExport = controller;
    setExportState({
      status: "running",
      progress: 0,
      message: null,
      result: null,
    });
    let lastReport = 0;
    try {
      const request: ExportRequest = {
        media: review.media,
        // The export timeline: kept media, with speed sections applied.
        kept: applySpeed(cutList.kept, useStudioStore.getState().frameEdits.speeds),
        signal: controller.signal,
        // Exports are unlimited and full resolution on every plan; backgrounds are Pro.
        frame: (() => {
          const { background, style } = useFrameStore.getState();
          const pro = useLicenceStore.getState().plan === "pro";
          return pro && background.kind !== "none" ? { background, style } : null;
        })(),
        camera: cameraPlan,
        layout: useFrameStore.getState().layout,
        edits: useStudioStore.getState().frameEdits,
        webcam:
          review.camera && review.manifest.camera
            ? {
                media: review.camera,
                offsetSec: review.manifest.camera.offsetSec,
                layout: useStudioStore.getState().cameraLayout,
              }
            : null,
        captions: captionsShowing ? { cues: captionCues, style: captions.style, position: captions.position } : null,
        onProgress: (progress) => {
          const now = performance.now();
          if (progress < 1 && now - lastReport < 100) return;
          lastReport = now;
          setExportState({ progress });
        },
      };
      if (kind === "gif") {
        const gif = await exportGif(request, useFrameStore.getState().gif);
        setExportState({
          status: "done",
          progress: 1,
          message: null,
          result: {
            url: URL.createObjectURL(gif.blob),
            fileName: `cutstream-${review.manifest.id}.gif`,
            sizeBytes: gif.blob.size,
            durationSec: gif.durationSec,
            path: "gif",
            detail: `${gif.width}×${gif.height}${gif.clipped ? `, first ${GIF_MAX_SECONDS} s` : ""}`,
          },
        });
        return;
      }
      const output = await exportTrimmed(request);
      setExportState({
        status: "done",
        progress: 1,
        message: null,
        result: {
          url: URL.createObjectURL(output.blob),
          fileName: `cutstream-${review.manifest.id}.${output.extension}`,
          sizeBytes: output.blob.size,
          durationSec: output.durationSec,
          path: output.path,
        },
      });
    } catch (error) {
      if (error instanceof ExportCancelled) {
        setExportState({
          status: "idle",
          progress: 0,
          message: "Export cancelled.",
        });
      } else {
        const message = error instanceof Error ? error.message : "Export failed.";
        setExportState({ status: "error", progress: 0, message });
        setError(`Export failed: ${message}`);
      }
    } finally {
      if (activeExport === controller) activeExport = null;
    }
  };

  const edl = () => buildEdl({ ...review.manifest }, rules, cutList);
  const result = exportState.result;

  return (
    <section className="flex flex-col gap-3" aria-label="Export">
      <h2 className="flex h-8 items-center text-sm font-semibold tracking-[-0.01em]">Export</h2>
      <FormatPicker />
      <BackgroundPicker />
      <Button
        size="lg"
        variant="default"
        className="w-full"
        onClick={() => void start("video")}
        disabled={running || nothingKept}
      >
        <AnimatedIcon icon={Film02Icon} animation="tilt" size={16} aria-hidden />
        {running ? `Exporting ${Math.round(exportState.progress * 100)}%` : "Export trimmed video"}
      </Button>
      <SlowExportNotice />
      <GifExport disabled={running || nothingKept} onExport={() => void start("gif")} />
      {running ? (
        <Button size="lg" variant="outline" className="w-full" onClick={cancelActiveExport}>
          Cancel
        </Button>
      ) : null}
      {nothingKept ? (
        <p className="text-xs text-muted-foreground">Everything is cut. Restore something to export.</p>
      ) : null}
      {exportState.message && exportState.status !== "done" ? (
        <p className="font-num text-xs text-muted-foreground">{exportState.message}</p>
      ) : null}
      {result ? (
        <div className="studio-enter flex flex-col gap-2 rounded-control border border-control-line bg-surface p-3">
          <p className="font-num text-xs tabular-nums text-muted-foreground">
            {formatElapsed(result.durationSec * 1000)}, {formatBytes(result.sizeBytes)},{" "}
            {result.path === "gif"
              ? `GIF, ${result.detail ?? ""}`
              : result.path === "webcodecs"
                ? "WebCodecs"
                : "MediaRecorder"}
          </p>
          <a {...buttonLinkProps("outline", "lg", "w-full")} href={result.url} download={result.fileName}>
            <DownloadIcon size={16} aria-hidden />
            Download {result.fileName.split(".").pop()?.toUpperCase()}
          </a>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button size="lg" variant="outline" onClick={() => downloadEdl(edl(), edlFileName(review.manifest))}>
          <AnimatedIcon icon={FileExportIcon} animation="nudge" size={16} aria-hidden />
          EDL
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => {
            copyEdl(edl()).then(
              () => setNotice("EDL copied to the clipboard."),
              () => setError("The clipboard is not available here."),
            );
          }}
        >
          <CopyIcon size={16} aria-hidden />
          Copy EDL
        </Button>
      </div>
      <button
        type="button"
        className="studio-link h-8 text-left text-xs"
        onClick={() =>
          downloadBlob(
            review.media,
            `cutstream-${review.manifest.id}-raw.${review.media.type.includes("mp4") ? "mp4" : "webm"}`,
          )
        }
      >
        Download the untouched raw take
      </button>
    </section>
  );
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Exports are fast where WebCodecs can encode (Chrome, Edge). Elsewhere they fall
 * back to real-time recording; say so before someone waits on a long take.
 */
function SlowExportNotice() {
  const slow = useSyncExternalStore(
    noopSubscribe,
    () => typeof VideoEncoder === "undefined",
    () => false,
  );
  if (!slow) return null;
  return (
    <p className="text-xs leading-5 text-muted-foreground">
      This browser exports in real time, so a 10-minute take takes about 10 minutes. Chrome and Edge export several
      times faster.
    </p>
  );
}

const noopSubscribe = () => () => undefined;

/** Output shape: the recording's own, or 16:9, vertical 9:16, square or 4:5, fitted or filled. */
function FormatPicker() {
  const layout = useFrameStore((state) => state.layout);
  const setLayout = useFrameStore((state) => state.setLayout);
  return (
    <div className="flex flex-col gap-2">
      <span id="format-label" className="text-[13px] text-muted-foreground">
        Format
      </span>
      <Segmented
        label="Format"
        value={layout.aspect}
        options={OUTPUT_ASPECTS}
        onChange={(aspect) => setLayout({ aspect: aspect as OutputAspect })}
      />
      {layout.aspect !== "source" ? (
        <Segmented
          label="Framing"
          value={layout.fit}
          options={[
            { id: "fill", label: "Fill, follow the action" },
            { id: "fit", label: "Fit the whole screen" },
          ]}
          onChange={(fit) => setLayout({ fit: fit as FitMode })}
        />
      ) : null}
    </div>
  );
}

/** GIF: a silent, looping clip of the edit for READMEs, docs and chat. */
function GifExport({ disabled, onExport }: { disabled: boolean; onExport: () => void }) {
  const gif = useFrameStore((state) => state.gif);
  const setGif = useFrameStore((state) => state.setGif);
  return (
    <div className="flex flex-col gap-2 rounded-control border border-control-line p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-muted-foreground">GIF</span>
        <span className="font-num text-xs tabular-nums text-muted-foreground">No sound, up to {GIF_MAX_SECONDS} s</span>
      </div>
      <Segmented
        label="GIF frame rate"
        value={String(gif.fps)}
        options={GIF_FPS.map((fps) => ({ id: String(fps), label: `${fps} fps` }))}
        onChange={(fps) => setGif({ fps: Number(fps) as GifFps })}
      />
      <Segmented
        label="GIF size"
        value={String(gif.width)}
        options={GIF_WIDTHS.map((width) => ({ id: String(width), label: `${width} px` }))}
        onChange={(width) => setGif({ width: Number(width) as GifWidth })}
      />
      <Button size="lg" variant="outline" className="w-full" onClick={onExport} disabled={disabled}>
        <AnimatedIcon icon={Gif01Icon} animation="tilt" size={16} aria-hidden />
        Export GIF
      </Button>
    </div>
  );
}
