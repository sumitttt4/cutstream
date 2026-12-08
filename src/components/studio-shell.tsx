"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { HeaderBar } from "@/components/header-bar";
import { LiveControlBar } from "@/components/live-control-bar";
import { RecoveryBanner } from "@/components/recovery-banner";
import { ReviewWorkspace } from "@/components/review-workspace";
import { VideoStage } from "@/components/video-stage";
import { startDemoSimulator } from "@/lib/capture/demo-simulator";
import { captureErrorMessage } from "@/lib/capture/errors";
import { startRecordingSession, type RecordingSession } from "@/lib/capture/recording-session";
import { getCaptureResourceSnapshot, subscribeCaptureResources } from "@/lib/capture/resources";
import {
  detectExtension,
  onHudCommand,
  sendHud,
  sendHudToast,
  startPointerCapture,
  type PointerCapture,
} from "@/lib/capture/extension-bridge";
import { hudState } from "@/lib/capture/hud-state";
import { startScreenCapture } from "@/lib/capture/screen-capture";
import { saveCameraMedia, saveManifest } from "@/lib/storage/opfs-store";
import type { MediaClock } from "@/lib/capture/media-clock";
import { startCameraRecorder, type CameraRecorder } from "@/lib/capture/camera-recorder";
import { useCameraStore } from "@/store/use-camera-store";
import { buildPointerTrack } from "@/lib/zoom/pointer-track";
import { deleteSession, listSessions, loadSession } from "@/lib/storage/opfs-store";
import type { ActiveCapture, SessionManifest } from "@/lib/types";
import { useStudioStore } from "@/store/use-studio-store";
import { Button } from "@/components/ui/button";
import { bootLicence } from "@/store/use-licence-store";

export function StudioShell() {
  const phase = useStudioStore((state) => state.phase);
  const source = useStudioStore((state) => state.source);
  const stream = useStudioStore((state) => state.stream);
  const startedAt = useStudioStore((state) => state.startedAt);
  const warning = useStudioStore((state) => state.warning);
  const error = useStudioStore((state) => state.error);
  const notice = useStudioStore((state) => state.notice);
  const rules = useStudioStore((state) => state.rules);
  const live = useStudioStore((state) => state.live);
  const review = useStudioStore((state) => state.review);
  const begin = useStudioStore((state) => state.begin);
  const end = useStudioStore((state) => state.end);
  const setError = useStudioStore((state) => state.setError);
  const setNotice = useStudioStore((state) => state.setNotice);
  const setLive = useStudioStore((state) => state.setLive);
  const openReview = useStudioStore((state) => state.openReview);
  const closeReview = useStudioStore((state) => state.closeReview);

  const sessionRef = useRef<ActiveCapture | null>(null);
  const recordingRef = useRef<RecordingSession | null>(null);
  const tokenRef = useRef(0);
  const pointerRef = useRef<PointerCapture | null>(null);
  const cameraRef = useRef<CameraRecorder | null>(null);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  // The take's clock (pauses removed), for the on-screen timer.
  const [clock, setClock] = useState<MediaClock | null>(null);
  /** Version of the CutStream extension in this browser, or null. */
  const [extensionVersion, setExtensionVersion] = useState<string | null>(null);
  /** Mirrors extensionVersion for callbacks: whether to update the extension's recording HUD. */
  const extensionRef = useRef(false);
  useEffect(() => {
    extensionRef.current = extensionVersion !== null;
  }, [extensionVersion]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [recoverable, setRecoverable] = useState<SessionManifest | null>(null);
  const [recovering, setRecovering] = useState(false);
  const debug = useSyncExternalStore(subscribeIsolation, readDebug, readDebugDuringRender);
  const resources = useSyncExternalStore(
    subscribeCaptureResources,
    getCaptureResourceSnapshot,
    getCaptureResourceSnapshot,
  );
  const isolated = useSyncExternalStore(subscribeIsolation, readIsolation, readIsolationDuringRender);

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

  /** Stop: finalize the take and open the pre-trimmed review. */
  const stop = useCallback(async () => {
    tokenRef.current += 1;
    const capture = sessionRef.current;
    const recording = recordingRef.current;
    const collected = pointerRef.current?.stop() ?? capture?.pointerEvents?.() ?? null;
    pointerRef.current = null;
    const camera = cameraRef.current;
    cameraRef.current = null;
    setCameraStream(null);
    setClock(null);
    sessionRef.current = null;
    recordingRef.current = null;
    setBusy(false);
    setPlaybackBlocked(false);
    clearPreview();

    if (!recording) {
      capture?.stop();
      void camera?.stop();
      end();
      return;
    }

    setFinishing(true);
    try {
      let data = await recording.finish(useStudioStore.getState().rules);
      capture?.stop();
      // Wall-clock events land on the media timeline; anything from a pause is dropped.
      const toMedia = (epochMs: number) => recording.clock.mediaAtEpoch(epochMs, performance.timeOrigin);
      // Tab recordings with the extension: keep the pointer track for auto-zoom.
      const pointer = collected
        ? buildPointerTrack(collected.events, toMedia, data.manifest.rawDurationSec, collected.viewport)
        : null;
      if (pointer) data = { ...data, manifest: { ...data.manifest, pointer } };
      // The demo's scripted narration doubles as its transcript.
      const spoken = capture?.spokenWords?.() ?? [];
      if (spoken.length) {
        const words = spoken
          .map((word) => ({ start: toMedia(word.at), duration: word.duration, text: word.text }))
          .filter((word): word is { start: number; duration: number; text: string } => word.start !== null)
          .map((word) => ({ start: word.start, end: word.start + word.duration, text: word.text }))
          .filter((word) => word.start >= 0 && word.end <= data.manifest.rawDurationSec + 0.5);
        data = {
          ...data,
          manifest: { ...data.manifest, transcript: { version: 1, model: "script", language: "en", words } },
        };
      }
      // The webcam was recorded as its own file; keep it with the take.
      if (camera) {
        const cameraMedia = await camera.stop().catch(() => null);
        if (cameraMedia && cameraMedia.size > 0) {
          // The camera pauses with the screen, so after its start both share the same gaps.
          const { origin } = recording.clock;
          const info = {
            offsetSec:
              camera.startedAt < origin
                ? (camera.startedAt - origin) / 1000
                : recording.clock.elapsedSec(camera.startedAt),
            mimeType: camera.mimeType,
            width: camera.width,
            height: camera.height,
          };
          data = { ...data, camera: cameraMedia, manifest: { ...data.manifest, camera: info } };
          await saveCameraMedia(data.manifest.id, cameraMedia, camera.extension).catch(() => undefined);
        }
      }
      if (pointer || spoken.length || camera) void saveManifest(data.manifest).catch(() => undefined);
      if (data.media.size === 0) {
        end();
        setNotice("The take was too short to keep.");
        return;
      }
      openReview(data, false);
      setRecoverable(null);
    } catch (finishError) {
      capture?.stop();
      void camera?.stop();
      end();
      setError(`The take could not be finished: ${captureErrorMessage(finishError)}`);
    } finally {
      setFinishing(false);
    }
  }, [clearPreview, end, openReview, setError, setNotice]);

  const adopt = useCallback(
    (capture: ActiveCapture) => {
      sessionRef.current = capture;
      pointerRef.current?.stop();
      pointerRef.current = capture.source === "screen" ? startPointerCapture(capture.stream.getVideoTracks()[0]) : null;
      playPreview(capture);
      begin({
        source: capture.source,
        stream: capture.stream,
        warning: capture.warning,
      });
      if (capture.warning) setNotice(capture.warning);
      setRecoverable(null);

      // Webcam, when switched on: its own recording, on the same clock as the screen.
      if (capture.source === "screen" && useCameraStore.getState().wanted) {
        void startCameraRecorder().then(
          (camera) => {
            if (sessionRef.current !== capture) {
              void camera.stop();
              return;
            }
            cameraRef.current = camera;
            // Paused while the camera was starting: hold it too.
            if (recordingRef.current?.clock.paused) camera.pause();
            setCameraStream(camera.stream);
          },
          () => setNotice("The camera could not start, so this take is screen only."),
        );
      }

      const token = tokenRef.current;
      void startRecordingSession(capture, useStudioStore.getState().rules)
        .then((recording) => {
          if (tokenRef.current !== token || sessionRef.current !== capture) {
            recording.abort();
            return;
          }
          recordingRef.current = recording;
          setClock(recording.clock);
          if (!recording.persistent) {
            setNotice("Session storage is unavailable, so this take is kept in memory only.");
          }
        })
        .catch((recordError: unknown) => {
          if (tokenRef.current !== token) return;
          setError(`Recording could not start: ${captureErrorMessage(recordError)}`);
          tokenRef.current += 1;
          sessionRef.current = null;
          clearPreview();
          capture.stop();
          end();
        });
    },
    [begin, clearPreview, end, playPreview, setError, setNotice],
  );

  const record = useCallback(() => {
    if (busy || finishing) return;
    const token = tokenRef.current + 1;
    tokenRef.current = token;
    setBusy(true);
    setError(null);

    void startScreenCapture({
      preferTab: extensionVersion !== null,
      onScreenShareEnded: () => {
        if (tokenRef.current !== token) return;
        setNotice("Screen sharing ended.");
        void stop();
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
  }, [adopt, busy, extensionVersion, finishing, setError, setNotice, stop]);

  const demo = useCallback(() => {
    if (busy || finishing) return;
    tokenRef.current += 1;
    setError(null);
    try {
      adopt(startDemoSimulator());
    } catch (demoError) {
      setError(captureErrorMessage(demoError));
    }
  }, [adopt, busy, finishing, setError]);

  const resume = useCallback(() => {
    const current = sessionRef.current;
    if (current) playPreview(current);
  }, [playPreview]);

  const retake = useCallback(() => {
    const recording = recordingRef.current;
    if (!recording) return;
    recording.markRetake();
    setLive(recording.snapshot(useStudioStore.getState().rules));
    if (extensionRef.current) sendHudToast("Retake, -5 s");
  }, [setLive]);

  const toggleManual = useCallback(() => {
    const recording = recordingRef.current;
    if (!recording) return;
    recording.toggleManual();
    setLive(recording.snapshot(useStudioStore.getState().rules));
  }, [setLive]);

  const togglePause = useCallback(() => {
    const recording = recordingRef.current;
    if (!recording) return;
    const paused = recording.togglePause();
    // The webcam is its own recording: pause it in step with the screen.
    if (paused) cameraRef.current?.pause();
    else cameraRef.current?.resume();
    setLive(recording.snapshot(useStudioStore.getState().rules));
  }, [setLive]);

  const recover = useCallback(
    (manifest: SessionManifest) => {
      setRecovering(true);
      loadSession(manifest.id)
        .then((data) => {
          openReview(data, true);
          setRecoverable(null);
        })
        .catch((loadError: unknown) => {
          setError(`That session could not be recovered: ${captureErrorMessage(loadError)}`);
        })
        .finally(() => setRecovering(false));
    },
    [openReview, setError],
  );

  // The extension's recording HUD (badge timer, popup buttons, hotkeys) drives the take from any tab.
  useEffect(() => {
    if (phase !== "recording") return;
    const unsubscribe = onHudCommand((command) => {
      if (command === "retake") retake();
      else if (command === "pause") togglePause();
      else if (command === "stop") void stop();
    });
    return () => {
      unsubscribe();
      if (extensionRef.current) sendHud({ recording: false });
    };
  }, [phase, retake, togglePause, stop]);

  // Load this browser's Pro licence (and recheck it once a day).
  useEffect(() => bootLicence(), []);

  // The extension adds auto-zoom to tab recordings; note whether it's here.
  useEffect(() => {
    let cancelled = false;
    void detectExtension().then((version) => {
      if (!cancelled) setExtensionVersion(version);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Offer the newest saved session on load.
  useEffect(() => {
    let cancelled = false;
    listSessions()
      .then((sessions) => {
        const latest = sessions[0];
        if (!cancelled && latest && latest.chunkCount > 0 && useStudioStore.getState().phase === "idle") {
          setRecoverable(latest);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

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
      recordingRef.current?.abort();
      recordingRef.current = null;
      sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (phase !== "recording") return;
    const tick = () => {
      const recording = recordingRef.current;
      if (!recording) return;
      const snapshot = recording.snapshot(rules);
      setLive(snapshot);
      // The extension's floating HUD in the recorded tab mirrors the timer and live cuts.
      if (extensionRef.current) sendHud(hudState(snapshot));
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
        void stop();
      } else if (key === "x") {
        event.preventDefault();
        retake();
      } else if (key === "m") {
        event.preventDefault();
        toggleManual();
      } else if (key === "p") {
        event.preventDefault();
        togglePause();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, retake, stop, toggleManual, togglePause]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(id);
  }, [notice, setNotice]);

  const toast = error
    ? { tone: "error" as const, message: error, dismiss: () => setError(null) }
    : notice
      ? {
          tone: "notice" as const,
          message: notice,
          dismiss: () => setNotice(null),
        }
      : null;

  const reviewing = (phase === "review" || phase === "exporting") && review !== null;

  return (
    <div className="studio relative flex h-dvh min-h-0 flex-col overflow-hidden bg-canvas text-ink">
      <HeaderBar
        phase={phase}
        source={source}
        busy={busy}
        finishing={finishing}
        recovered={review?.recovered ?? false}
        paused={phase === "recording" && live?.paused === true}
        onRecord={record}
        onDemo={demo}
        onStop={() => void stop()}
        onClose={closeReview}
      />
      {recoverable && phase === "idle" ? (
        <RecoveryBanner
          manifest={recoverable}
          busy={recovering}
          onRecover={() => recover(recoverable)}
          onDiscard={() => {
            void deleteSession(recoverable.id);
            setRecoverable(null);
          }}
          onDismiss={() => setRecoverable(null)}
        />
      ) : null}
      <main className="flex min-h-0 flex-1 flex-col">
        {reviewing ? (
          <ReviewWorkspace />
        ) : (
          <>
            <VideoStage
              videoRef={videoRef}
              stream={stream}
              source={source}
              startedAt={startedAt}
              clock={clock}
              warning={warning}
              playbackBlocked={playbackBlocked}
              finishing={finishing}
              onResume={resume}
              onRecord={record}
              onDemo={demo}
              busy={busy}
              cameraStream={cameraStream}
              paused={phase === "recording" && live?.paused === true}
            />
            {phase === "recording" ? (
              <LiveControlBar live={live} onRetake={retake} onManual={toggleManual} onPause={togglePause} />
            ) : null}
          </>
        )}
      </main>
      {/* Developer diagnostics (open the studio with ?debug to see them). */}
      {debug ? (
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-4 py-2.5 font-num text-xs tabular-nums text-muted-foreground sm:px-6">
          <p>
            {resources.liveTracks} live tracks, {resources.audioContexts} audio contexts
          </p>
          <p>{isolated}</p>
        </footer>
      ) : null}
      {toast ? (
        <div
          key={toast.message}
          className="pointer-events-none absolute inset-x-0 bottom-14 z-20 flex justify-center px-4"
        >
          <div
            className={`studio-enter pointer-events-auto flex max-w-md items-center gap-3 rounded-panel border bg-raised py-2 pl-3.5 pr-2 text-sm shadow-[0_12px_32px_rgba(0,0,0,0.55)] ${toast.tone === "error" ? "border-rec/40" : "border-control-line"}`}
            role={toast.tone === "error" ? "alert" : "status"}
          >
            <p className="leading-5">{toast.message}</p>
            <Button size="lg" variant="outline" className="h-8 shrink-0 px-2.5" onClick={toast.dismiss}>
              Dismiss
            </Button>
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

function readDebug() {
  return new URLSearchParams(window.location.search).has("debug");
}

function readDebugDuringRender() {
  return false;
}

function readIsolationDuringRender() {
  return "Checking isolation";
}
