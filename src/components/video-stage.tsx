"use client";

import { useEffect, useRef, useState } from "react";
import { formatElapsed } from "@/lib/format-elapsed";
import { watchAudioContext } from "@/lib/capture/resources";
import type { CaptureSource } from "@/lib/types";
import type { MediaClock } from "@/lib/capture/media-clock";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";

export function VideoStage({
  videoRef,
  stream,
  source,
  startedAt,
  clock = null,
  warning,
  playbackBlocked,
  finishing,
  onResume,
  onRecord,
  onDemo,
  busy,
  cameraStream = null,
  paused = false,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  stream: MediaStream | null;
  source: CaptureSource | null;
  startedAt: number | null;
  /** The take's clock: the timer shows recorded time and stops while paused. */
  clock?: MediaClock | null;
  warning: string | null;
  playbackBlocked: boolean;
  finishing: boolean;
  onResume: () => void;
  /** Live webcam while recording, shown as a bubble. */
  cameraStream?: MediaStream | null;
  onRecord: () => void;
  onDemo: () => void;
  busy: boolean;
  /** Recording is paused: the stretch is being cut from the edit. */
  paused?: boolean;
}) {
  const level = useAudioLevel(stream);
  const elapsed = useElapsed(startedAt, clock);
  const videoTrack = stream?.getVideoTracks()[0] ?? null;
  const audioCount = stream?.getAudioTracks().length ?? 0;
  const settings = videoTrack?.getSettings();
  const size = settings?.width && settings?.height ? `${settings.width}×${settings.height}` : null;

  const detail = [
    source === "demo" ? "Demo audio" : "Preview muted",
    size,
    `${audioCount} audio`,
    videoTrack?.readyState === "live" ? "video live" : stream ? "video ended" : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center px-4 py-5 sm:px-6">
      <div className="flex w-full max-w-[min(100%,calc((100dvh-21rem)*16/9))] flex-col gap-3">
        <div className="relative aspect-video overflow-hidden rounded-panel border border-hairline bg-black">
          <video ref={videoRef} className="h-full w-full object-contain" playsInline muted={source !== "demo"} />
          {cameraStream ? <LiveCameraBubble stream={cameraStream} /> : null}
          {paused ? (
            <div className="studio-fade absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-6 text-center backdrop-blur-md">
              <p className="text-lg font-semibold tracking-[-0.01em] text-ink" role="status">
                Paused
              </p>
              <p className="max-w-sm text-sm leading-6 text-muted-foreground">
                Nothing is being recorded. Press P or Resume below to carry on.
              </p>
            </div>
          ) : null}
          {finishing ? (
            <div className="studio-fade absolute inset-0 flex items-center justify-center bg-surface">
              <p className="font-num text-sm text-muted-foreground" role="status">
                Finishing take…
              </p>
            </div>
          ) : null}
          {stream || finishing ? null : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-surface p-6 text-center sm:p-8">
              <div className="flex flex-col gap-2">
                <h2 className="text-xl font-semibold tracking-[-0.02em] sm:text-2xl">Start a take</h2>
                <p className="max-w-md text-sm leading-6 text-muted-foreground">
                  Silence and frozen screens are cut while you record. Stop opens a timeline that&apos;s already
                  trimmed.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button size="lg" variant="default" className="h-11 px-5" onClick={onRecord} disabled={busy}>
                  {busy ? "Waiting for screen" : "Record your screen"}
                </Button>
                <Button size="lg" variant="outline" className="h-11 px-5" onClick={onDemo} disabled={busy}>
                  Try the live demo
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">The demo plays a scripted take, no screen share needed.</p>
            </div>
          )}
          {playbackBlocked ? (
            <Button size="lg" variant="default" className="absolute bottom-4 left-4" onClick={onResume}>
              Play preview
            </Button>
          ) : null}
        </div>
        {stream ? (
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 font-num text-xs tabular-nums text-muted-foreground">
            <p className="text-sm text-ink">
              {elapsed}
              {paused ? <span className="ml-2 text-muted-foreground">paused</span> : null}
            </p>
            <div className="h-1 w-24 overflow-hidden rounded-full bg-white/10" aria-hidden>
              <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round(level * 100)}%` }} />
            </div>
            <p>{detail}</p>
          </div>
        ) : null}
        {warning ? <p className="max-w-md font-num text-xs text-muted-foreground">{warning}</p> : null}
      </div>
    </div>
  );
}

function useElapsed(startedAt: number | null, clock: MediaClock | null): string {
  const [ms, setMs] = useState<number | null>(null);

  useEffect(() => {
    if (!startedAt) return;
    const tick = () => setMs(clock ? clock.elapsedSec(performance.now()) * 1000 : Date.now() - startedAt);
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [startedAt, clock]);

  if (!startedAt || ms === null || ms < 0) return "00:00.0";
  return formatElapsed(ms);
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

function LiveCameraBubble({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    return () => {
      video.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      muted
      playsInline
      aria-label="Camera preview"
      className="absolute bottom-[3.5%] right-[3.5%] aspect-square h-[26%] rounded-full object-cover shadow-[0_8px_24px_rgba(0,0,0,0.5)] ring-2 ring-white/20 [transform:scaleX(-1)]"
    />
  );
}
