"use client";

import { Copy, Download, FileJson, Film } from "lucide-react";
import { buildEdl, copyEdl, downloadBlob, downloadEdl, edlFileName } from "@/lib/export/edl-exporter";
import { ExportCancelled, exportTrimmed } from "@/lib/export/video-exporter";
import { formatElapsed } from "@/lib/format-elapsed";
import { useStudioStore } from "@/store/use-studio-store";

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

  if (!review || !cutList) return null;
  const running = exportState.status === "running";
  const nothingKept = cutList.kept.length === 0;

  const start = async () => {
    if (running || nothingKept) return;
    onBeforeExport();
    const controller = new AbortController();
    activeExport = controller;
    setExportState({ status: "running", progress: 0, message: null, result: null });
    let lastReport = 0;
    try {
      const output = await exportTrimmed({
        media: review.media,
        kept: cutList.kept,
        signal: controller.signal,
        onProgress: (progress) => {
          const now = performance.now();
          if (progress < 1 && now - lastReport < 100) return;
          lastReport = now;
          setExportState({ progress });
        },
      });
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
        setExportState({ status: "idle", progress: 0, message: "Export cancelled." });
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
      <button
        type="button"
        className="studio-button studio-button-primary w-full"
        onClick={() => void start()}
        disabled={running || nothingKept}
      >
        <Film size={15} aria-hidden />
        {running ? `Exporting ${Math.round(exportState.progress * 100)}%` : "Export trimmed video"}
      </button>
      {running ? (
        <button type="button" className="studio-button studio-button-secondary w-full" onClick={cancelActiveExport}>
          Cancel
        </button>
      ) : null}
      {nothingKept ? <p className="text-xs text-muted">Everything is cut. Restore something to export.</p> : null}
      {exportState.message && exportState.status !== "done" ? (
        <p className="font-mono text-xs text-muted">{exportState.message}</p>
      ) : null}
      {result ? (
        <div className="studio-enter flex flex-col gap-2 rounded-control border border-control-line bg-surface p-3">
          <p className="font-mono text-xs tabular-nums text-muted">
            {formatElapsed(result.durationSec * 1000)} · {formatBytes(result.sizeBytes)} ·{" "}
            {result.path === "webcodecs" ? "WebCodecs" : "MediaRecorder"}
          </p>
          <a className="studio-button studio-button-secondary w-full" href={result.url} download={result.fileName}>
            <Download size={15} aria-hidden />
            Download {result.fileName.split(".").pop()?.toUpperCase()}
          </a>
        </div>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          className="studio-button studio-button-secondary"
          onClick={() => downloadEdl(edl(), edlFileName(review.manifest))}
        >
          <FileJson size={15} aria-hidden />
          EDL
        </button>
        <button
          type="button"
          className="studio-button studio-button-secondary"
          onClick={() => {
            copyEdl(edl()).then(
              () => setNotice("EDL copied to the clipboard."),
              () => setError("The clipboard is not available here."),
            );
          }}
        >
          <Copy size={15} aria-hidden />
          Copy EDL
        </button>
      </div>
      <button
        type="button"
        className="studio-link h-8 text-left text-xs"
        onClick={() => downloadBlob(review.media, `cutstream-${review.manifest.id}-raw.${review.media.type.includes("mp4") ? "mp4" : "webm"}`)}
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
