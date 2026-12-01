"use client";

import { useEffect, useState } from "react";
import type { RefObject } from "react";
import { cancelActiveExport } from "@/components/export-panel";
import { useStudioStore } from "@/store/use-studio-store";
import type { CutReason } from "@/lib/types";

const SKIP_LABEL: Record<CutReason, string> = {
  silence: "Skipped silence",
  idle: "Skipped idle",
  retake: "Skipped retake",
  manual: "Skipped cut",
};

/** The review player: raw take, skip-cut pill, and the export overlay. */
export function ReviewStage({ videoRef, mediaUrl }: { videoRef: RefObject<HTMLVideoElement | null>; mediaUrl: string }) {
  const skipFlash = useStudioStore((state) => state.skipFlash);
  const mode = useStudioStore((state) => state.mode);
  const exportState = useStudioStore((state) => state.exportState);
  const [visibleKey, setVisibleKey] = useState<number | null>(null);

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

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-panel border border-hairline bg-black">
      <video
        ref={videoRef}
        src={mediaUrl}
        className="h-full w-full object-contain"
        playsInline
        preload="auto"
      />
      <p className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-[6px] border border-control-line bg-black/70 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-muted backdrop-blur-sm">
        {mode === "auto" ? "Auto-cut preview" : "Original raw"}
      </p>
      {skipFlash && visibleKey === skipFlash.key ? (
        <p
          key={skipFlash.key}
          className="skip-pill pointer-events-none absolute right-3 top-3 rounded-[8px] border border-control-line bg-black/75 px-2.5 py-1 font-mono text-xs tabular-nums text-ink backdrop-blur-sm"
          role="status"
        >
          <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full bg-accent align-middle" aria-hidden />
          {SKIP_LABEL[skipFlash.reason]} · {skipFlash.seconds.toFixed(1)} s
        </p>
      ) : null}
      {exporting ? (
        <div className="studio-fade absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/80 px-6 backdrop-blur-sm">
          <p className="font-mono text-sm tabular-nums text-ink">
            Exporting {Math.round(exportState.progress * 100)}%
          </p>
          <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent" style={{ width: `${exportState.progress * 100}%` }} />
          </div>
          <button type="button" className="studio-button studio-button-secondary" onClick={cancelActiveExport}>
            Cancel export
          </button>
        </div>
      ) : null}
    </div>
  );
}
