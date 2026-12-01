"use client";

import { useEffect, useState } from "react";
import { formatElapsed } from "@/lib/format-elapsed";
import { watchAudioContext } from "@/lib/capture/resources";
import type { CaptureSource } from "@/lib/types";
import type { RefObject } from "react";

export function VideoStage({
  videoRef,
  stream,
  source,
  startedAt,
  warning,
  playbackBlocked,
  finishing,
  onResume,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  source: CaptureSource | null;
  startedAt: number | null;
  warning: string | null;
  playbackBlocked: boolean;
  finishing: boolean;
  onResume: () => void;
}) {
  const level = useAudioLevel(stream);
  const elapsed = useElapsed(startedAt);
  const videoTrack = stream?.getVideoTracks()[0] ?? null;
  const audioCount = stream?.getAudioTracks().length ?? 0;
  const settings = videoTrack?.getSettings();
  const size =
    settings?.width && settings?.height ? `${settings.width}×${settings.height}` : null;

  const detail = [
    source === "demo" ? "Demo audio" : "Preview muted",
    size,
    `${audioCount} audio`,
    videoTrack?.readyState === "live" ? "video live" : stream ? "video ended" : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-4 sm:px-5">
      <div className="flex w-full max-w-[min(100%,calc((100dvh-21rem)*16/9))] flex-col gap-3">
        <div className="relative aspect-video overflow-hidden rounded-panel border border-hairline bg-black">
          <video
            ref={videoRef}
            className="h-full w-full object-contain"
            playsInline
            muted={source !== "demo"}
          />
          {finishing ? (
            <div className="studio-fade absolute inset-0 flex items-center justify-center bg-surface">
              <p className="font-mono text-sm text-muted" role="status">
                Finishing take…
              </p>
            </div>
          ) : null}
          {stream || finishing ? null : (
            <div className="absolute inset-0 flex flex-col justify-end bg-surface p-6 sm:p-8">
              <p className="max-w-md text-sm leading-6 text-muted">
                Record the screen, or run the live demo. Silence and frozen screens are cut
                while you record; Stop opens a pre-trimmed timeline.
              </p>
            </div>
          )}
          {playbackBlocked ? (
            <button
              type="button"
              className="studio-button studio-button-primary absolute bottom-4 left-4"
              onClick={onResume}
            >
              Play preview
            </button>
          ) : null}
        </div>
        {stream ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 font-mono text-xs tabular-nums text-muted">
            <p className="text-sm text-ink">{elapsed}</p>
            <div className="h-1 w-24 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div className="h-full rounded-full bg-accent" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <p>{detail}</p>
          </div>
        ) : null}
        {warning ? <p className="max-w-md font-mono text-xs text-muted">{warning}</p> : null}
      </div>
    </div>
  );
}

function useElapsed(startedAt: number | null): string {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (!startedAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 100);
    return () => window.clearInterval(id);
  }, [startedAt]);

  if (!startedAt || now === null || now < startedAt) return "00:00.0";
  return formatElapsed(now - startedAt);
}

function useAudioLevel(stream: MediaStream | null): number {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    const track = stream?.getAudioTracks()[0];
    if (!stream || !track) return;

    const audio = new AudioContext();
    watchAudioContext(audio);
    let source: MediaStreamAudioSourceNode;
    try {
      source = audio.createMediaStreamSource(stream);
    } catch {
      void audio.close();
      return;
    }

    const analyser = audio.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    const bins = new Uint8Array(analyser.fftSize);
    let timer = 0;
    let cancelled = false;

    const sample = () => {
      if (cancelled) return;
      analyser.getByteTimeDomainData(bins);
      let sum = 0;
      for (let index = 0; index < bins.length; index += 1) {
        const value = ((bins[index] ?? 128) - 128) / 128;
        sum += value * value;
      }
      setLevel(Math.min(1, Math.sqrt(sum / bins.length) * 3.4));
      timer = window.setTimeout(sample, 50);
    };

    void audio.resume().then(() => {
      if (!cancelled) sample();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      source.disconnect();
      analyser.disconnect();
      setLevel(0);
      void audio.close();
    };
  }, [stream]);

  return level;
}
