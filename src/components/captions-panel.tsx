"use client";

import { useRef, useState } from "react";
import { ProTag } from "@/components/licence-dialog";
import { Button } from "@/components/ui/button";
import { useCaptions } from "@/components/use-captions";
import { CAPTION_STYLES, toSrt, toText, toVtt, type CaptionPosition } from "@/lib/captions/captions";
import { transcribeTake, type TranscribeProgress } from "@/lib/captions/transcriber";
import { downloadBlob } from "@/lib/export/edl-exporter";
import { formatElapsed } from "@/lib/format-elapsed";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";

/**
 * Captions: transcribe the take on this device, fix any words, pick a style,
 * and burn them into the export or download SRT, VTT or text.
 */
export function CaptionsPanel({ onJump }: { onJump: (time: number) => void }) {
  const review = useStudioStore((state) => state.review);
  const transcript = useStudioStore((state) => state.transcript);
  const setTranscript = useStudioStore((state) => state.setTranscript);
  const captions = useStudioStore((state) => state.captions);
  const setCaptions = useStudioStore((state) => state.setCaptions);
  const kept = useStudioStore((state) => state.cutList?.kept ?? []);
  const busy = useStudioStore((state) => state.exportState.status === "running");
  const setError = useStudioStore((state) => state.setError);
  const openLicence = useLicenceStore((state) => state.openDialog);
  const { cues, allowed } = useCaptions();
  const [progress, setProgress] = useState<TranscribeProgress | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  if (!review) return null;
  const working = progress !== null;
  const baseName = `cutstream-${review.manifest.id}`;

  const transcribe = async () => {
    if (!allowed) return openLicence(true, "Captions are part of Pro.");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const result = await transcribeTake(review.media, review.manifest.rawDurationSec, setProgress, controller.signal);
      setTranscript(result);
      setCaptions({ edits: {} });
      if (result.words.length === 0) setError("No speech was found in this take.");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setError(`Captions failed: ${error instanceof Error ? error.message : "unknown error"}`);
      }
    } finally {
      setProgress(null);
      abortRef.current = null;
    }
  };

  const download = (kind: "srt" | "vtt" | "txt") => {
    const text = kind === "srt" ? toSrt(cues, kept) : kind === "vtt" ? toVtt(cues, kept) : toText(cues, kept);
    downloadBlob(new Blob([text], { type: kind === "vtt" ? "text/vtt" : "text/plain" }), `${baseName}.${kind}`);
  };

  return (
    <section className="flex flex-col gap-4" aria-labelledby="captions-title">
      <div className="flex h-8 items-center justify-between gap-2">
        <h2 id="captions-title" className="flex items-center gap-2 text-sm font-semibold tracking-[-0.01em]">
          Captions
          {allowed ? null : <ProTag />}
        </h2>
        {transcript && !working ? (
          <button
            type="button"
            className="studio-link h-8 text-xs font-semibold"
            onClick={() => void transcribe()}
            disabled={busy}
          >
            Transcribe again
          </button>
        ) : null}
      </div>

      {!transcript || working ? (
        <div className="flex flex-col gap-3">
          <p className="text-xs leading-5 text-muted-foreground">
            Captions are made from your voice on this device. The speech model (about 80 MB) downloads once; your audio
            is never uploaded.
          </p>
          {working ? (
            <div className="flex flex-col gap-2" role="status">
              <p className="font-num text-xs tabular-nums text-ink">
                {progress.stage === "audio"
                  ? "Reading the audio"
                  : progress.stage === "download"
                    ? `Downloading the speech model, ${Math.round(progress.fraction * 100)}%`
                    : "Transcribing"}
              </p>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full bg-primary ${progress.stage === "download" ? "" : "w-1/3 animate-pulse motion-reduce:animate-none"}`}
                  style={progress.stage === "download" ? { width: `${progress.fraction * 100}%` } : undefined}
                />
              </div>
              <Button size="lg" variant="outline" className="w-full" onClick={() => abortRef.current?.abort()}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button size="lg" variant="outline" className="w-full" onClick={() => void transcribe()} disabled={busy}>
              Generate captions
            </Button>
          )}
        </div>
      ) : (
        <div className={`flex flex-col gap-4 ${allowed ? "" : "pointer-events-none opacity-45"}`} inert={!allowed}>
          <div className="grid grid-cols-2 gap-2">
            <Button
              size="lg"
              variant={captions.enabled ? "outline" : "ghost"}
              role="switch"
              aria-checked={captions.enabled}
              onClick={() => setCaptions({ enabled: !captions.enabled })}
              className={`justify-between px-3 text-sm font-medium ${captions.enabled ? "text-ink" : "text-muted-foreground"}`}
            >
              In video
              <span
                className={`h-2 w-2 rounded-full transition-colors duration-150 ${captions.enabled ? "bg-primary shadow-[0_0_8px_var(--primary)]" : "bg-white/20"}`}
                aria-hidden
              />
            </Button>
            <Segmented
              label="Position"
              value={captions.position}
              options={[
                { id: "bottom", label: "Bottom" },
                { id: "top", label: "Top" },
              ]}
              onChange={(position) => setCaptions({ position: position as CaptionPosition })}
            />
          </div>
          <Segmented
            label="Style"
            value={captions.style}
            options={CAPTION_STYLES}
            onChange={(style) => setCaptions({ style: style as typeof captions.style })}
          />

          {cues.length > 0 ? (
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto pr-1" aria-label="Caption lines">
              {cues.map((cue) => (
                <li key={cue.id} className="flex items-center gap-2">
                  <button
                    type="button"
                    className="studio-chip shrink-0 font-num tabular-nums"
                    onClick={() => onJump(cue.start)}
                    aria-label={`Jump to ${formatElapsed(cue.start * 1000)}`}
                  >
                    {formatElapsed(cue.start * 1000).slice(0, 5)}
                  </button>
                  <input
                    value={cue.text}
                    onChange={(event) => setCaptions({ edits: { ...captions.edits, [cue.id]: event.target.value } })}
                    aria-label={`Caption at ${formatElapsed(cue.start * 1000)}`}
                    className="h-8 min-w-0 flex-1 rounded-[8px] border border-transparent bg-transparent px-2 text-sm text-ink outline-none transition-colors duration-150 hover:border-control-line focus-visible:border-ring focus-visible:bg-surface"
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No speech in the kept parts of this take.</p>
          )}

          <div className="grid grid-cols-3 gap-2">
            {(["srt", "vtt", "txt"] as const).map((kind) => (
              <Button
                key={kind}
                size="lg"
                variant="outline"
                onClick={() => download(kind)}
                disabled={cues.length === 0}
              >
                {kind.toUpperCase()}
              </Button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: ReadonlyArray<{ id: string; label: string }>;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex h-10 rounded-[10px] border border-control-line bg-surface p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={`flex-1 rounded-[8px] text-xs font-semibold transition-colors duration-150 ${
            value === option.id ? "bg-raised text-ink" : "text-muted-foreground hover:text-ink"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
