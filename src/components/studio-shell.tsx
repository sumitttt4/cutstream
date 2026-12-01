"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HeaderBar } from "@/components/header-bar";
import { LiveControlBar } from "@/components/live-control-bar";
import { VideoStage } from "@/components/video-stage";
import { startDemoSimulator } from "@/lib/capture/demo-simulator";
import { captureErrorMessage } from "@/lib/capture/errors";
import {
  getCaptureResourceSnapshot,
  subscribeCaptureResources,
} from "@/lib/capture/resources";
import { startScreenCapture } from "@/lib/capture/screen-capture";
import { startLiveDetector, type LiveDetector } from "@/lib/detectors/live-detector";
import type { ActiveCapture } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";

export function StudioShell() {
  const phase = useStudioStore((state) => state.phase);
  const source = useStudioStore((state) => state.source);
  const stream = useStudioStore((state) => state.stream);
  const startedAt = useStudioStore((state) => state.startedAt);
  const warning = useStudioStore((state) => state.warning);
  const error = useStudioStore((state) => state.error);
  const notice = useStudioStore((state) => state.notice);
  const begin = useStudioStore((state) => state.begin);
  const end = useStudioStore((state) => state.end);
  const setError = useStudioStore((state) => state.setError);
  const setNotice = useStudioStore((state) => state.setNotice);
  const rules = useStudioStore((state) => state.rules);
  const live = useStudioStore((state) => state.live);
  const setLive = useStudioStore((state) => state.setLive);

  const sessionRef = useRef<ActiveCapture | null>(null);
  const detectorRef = useRef<LiveDetector | null>(null);
  const tokenRef = useRef(0);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [busy, setBusy] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const resources = useSyncExternalStore(
    subscribeCaptureResources,
    getCaptureResourceSnapshot,
    getCaptureResourceSnapshot,
  );
  const isolated = useSyncExternalStore(
    subscribeIsolation,
    readIsolation,
    readIsolationDuringRender,
  );

  const clearPreview = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    video.pause();
    video.srcObject = null;
  }, []);

  const playPreview = useCallback((capture: ActiveCapture) => {
    const video = videoRef.current;
    if (!video) {
      setPlaybackBlocked(true);
      return;
    }
    setPlaybackBlocked(false);
    video.muted = capture.source !== "demo";
    video.srcObject = capture.stream;
    void video.play().catch((playError: unknown) => {
      if (playError instanceof DOMException && playError.name === "AbortError") return;
      setPlaybackBlocked(true);
    });
  }, []);

  /** Freezes the live Cut-List into the last-take summary and releases the taps. */
  const finishDetection = useCallback(() => {
    const detector = detectorRef.current;
    detectorRef.current = null;
    if (!detector) return;
    detector.stop();
    setLive(detector.snapshot(useStudioStore.getState().rules));
  }, [setLive]);

  const startDetection = useCallback(
    (capture: ActiveCapture) => {
      const token = tokenRef.current;
      void startLiveDetector(capture.stream)
        .then((detector) => {
          if (tokenRef.current !== token || sessionRef.current !== capture) {
            detector.stop();
            return;
          }
          detectorRef.current = detector;
        })
        .catch(() => {
          if (tokenRef.current === token) setNotice("Live cut detection could not start.");
        });
    },
    [setNotice],
  );

  const stop = useCallback(() => {
    tokenRef.current += 1;
    const current = sessionRef.current;
    sessionRef.current = null;
    setBusy(false);
    setPlaybackBlocked(false);
    clearPreview();
    finishDetection();
    current?.stop();
    end();
  }, [clearPreview, end, finishDetection]);

  const retake = useCallback(() => {
    const detector = detectorRef.current;
    if (!detector) return;
    detector.markRetake();
    setLive(detector.snapshot(useStudioStore.getState().rules));
  }, [setLive]);

  const toggleManual = useCallback(() => {
    const detector = detectorRef.current;
    if (!detector) return;
    detector.toggleManual();
    setLive(detector.snapshot(useStudioStore.getState().rules));
  }, [setLive]);

  const adopt = useCallback(
    (capture: ActiveCapture) => {
      const previous = sessionRef.current;
      finishDetection();
      sessionRef.current = capture;
      if (previous && previous !== capture) previous.stop();
      playPreview(capture);
      begin({
        source: capture.source,
        stream: capture.stream,
        warning: capture.warning,
      });
      startDetection(capture);
      if (capture.warning) setNotice(capture.warning);
    },
    [begin, finishDetection, playPreview, setNotice, startDetection],
  );

  const record = useCallback(() => {
    if (busy) return;
    const token = tokenRef.current + 1;
    tokenRef.current = token;
    setBusy(true);
    setError(null);

    void startScreenCapture({
      onScreenShareEnded: () => {
        if (tokenRef.current !== token) return;
        if (sessionRef.current) sessionRef.current = null;
        setPlaybackBlocked(false);
        clearPreview();
        finishDetection();
        end();
        setNotice("Screen sharing ended.");
      },
    })
      .then((capture) => {
        if (tokenRef.current !== token) {
          capture.stop();
          return;
        }
        adopt(capture);
      })
      .catch((captureError: unknown) => {
        if (tokenRef.current !== token) return;
        setError(captureErrorMessage(captureError));
      })
      .finally(() => {
        if (tokenRef.current === token) setBusy(false);
      });
  }, [adopt, busy, clearPreview, end, finishDetection, setError, setNotice]);

  const demo = useCallback(() => {
    if (busy) return;
    tokenRef.current += 1;
    setError(null);
    try {
      adopt(startDemoSimulator());
    } catch (demoError) {
      setError(captureErrorMessage(demoError));
    }
  }, [adopt, busy, setError]);

  const resume = useCallback(() => {
    const current = sessionRef.current;
    if (current) playPreview(current);
  }, [playPreview]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!stream) {
      video.pause();
      video.srcObject = null;
      return;
    }
    video.muted = source !== "demo";
    if (video.srcObject !== stream) video.srcObject = stream;
    if (video.paused) {
      void video.play().catch((playError: unknown) => {
        if (playError instanceof DOMException && playError.name === "AbortError") return;
        setPlaybackBlocked(true);
      });
    }
  }, [source, stream]);

  useEffect(() => {
    return () => {
      detectorRef.current?.stop();
      detectorRef.current = null;
      sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const tick = () => {
      const detector = detectorRef.current;
      if (detector) setLive(detector.snapshot(rules));
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [phase, rules, setLive]);

  useEffect(() => {
    if (phase !== "recording") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      if (event.key === "Escape") {
        event.preventDefault();
        stop();
      } else if (key === "x") {
        event.preventDefault();
        retake();
      } else if (key === "m") {
        event.preventDefault();
        toggleManual();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, retake, stop, toggleManual]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(id);
  }, [notice, setNotice]);

  const toast = error
    ? { tone: "error" as const, message: error, dismiss: () => setError(null) }
    : notice
      ? { tone: "notice" as const, message: notice, dismiss: () => setNotice(null) }
      : null;

  return (
    <div className="studio relative flex h-dvh min-h-0 flex-col overflow-hidden bg-canvas text-ink">
      <HeaderBar
        phase={phase}
        source={source}
        busy={busy}
        onRecord={record}
        onDemo={demo}
        onStop={stop}
      />
      <VideoStage
        videoRef={videoRef}
        stream={stream}
        source={source}
        startedAt={startedAt}
        warning={warning}
        playbackBlocked={playbackBlocked}
        onResume={resume}
      />
      <LiveControlBar
        live={live}
        recording={phase === "recording"}
        onRetake={retake}
        onManual={toggleManual}
      />
      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-2.5 font-mono text-xs tabular-nums text-muted sm:px-5">
        <p>
          {resources.liveTracks} live tracks · {resources.audioContexts} audio contexts
        </p>
        <p>{isolated}</p>
      </footer>
      {toast ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-14 flex justify-center px-4">
          <div
            className="pointer-events-auto flex max-w-md items-start gap-3 border border-hairline bg-surface px-3 py-2 text-sm"
            role={toast.tone === "error" ? "alert" : "status"}
          >
            <p className="leading-5">{toast.message}</p>
            <button
              type="button"
              className="studio-button studio-button-secondary h-8 px-2"
              onClick={toast.dismiss}
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

function subscribeIsolation() {
  return () => {};
}

function readIsolation() {
  return window.crossOriginIsolated ? "Cross-origin isolated" : "Isolation missing";
}

function readIsolationDuringRender() {
  return "Checking isolation";
}
