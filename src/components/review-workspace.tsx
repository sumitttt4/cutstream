"use client";

import { useCallback, useEffect, useRef } from "react";
import { AutoZoomPanel } from "@/components/auto-zoom-panel";
import { CameraPanel } from "@/components/camera-panel";
import { CaptionsPanel } from "@/components/captions-panel";
import { CutListPanel } from "@/components/cut-list-panel";
import { ExportPanel } from "@/components/export-panel";
import { FrameEditsPanel } from "@/components/frame-edits-panel";
import { SpeedPanel } from "@/components/speed-panel";
import { ReviewStage } from "@/components/review-stage";
import { RulesSidebar } from "@/components/rules-sidebar";
import { TimelinePanel } from "@/components/timeline-panel";
import { TransportBar } from "@/components/transport-bar";
import { saveManifest } from "@/lib/storage/opfs-store";
import { PlaybackEngine } from "@/lib/timeline/playback-engine";
import { useStudioStore } from "@/store/use-studio-store";

const SAVE_DEBOUNCE_MS = 400;

/** Review: skip-cut player, transport, timeline, rules, cut list and export. */
export function ReviewWorkspace() {
  const review = useStudioStore((state) => state.review);
  const videoRef = useRef<HTMLVideoElement>(null);
  const engineRef = useRef<PlaybackEngine | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !review) return;
    const store = useStudioStore.getState;
    const engine = new PlaybackEngine(video, {
      rawSec: () => store().cutList?.rawSec ?? review.manifest.rawDurationSec,
      cuts: () => store().cutList?.cuts ?? [],
      mode: () => store().mode,
      onTime: (time) => store().setCurrentTime(time),
      onPlaying: (playing) => store().setPlaying(playing),
      onSkip: (cut, seconds) => store().flashSkip(cut.reason, seconds),
    });
    engineRef.current = engine;
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, [review]);

  // Persist edits (rules, manual cuts, restores) so a reload reopens them.
  useEffect(() => {
    if (!review) return;
    let timer = 0;
    const unsubscribe = useStudioStore.subscribe((state, previous) => {
      if (
        state.rules === previous.rules &&
        state.manualCuts === previous.manualCuts &&
        state.disabledCutIds === previous.disabledCutIds &&
        state.trims === previous.trims &&
        state.zoom === previous.zoom &&
        state.transcript === previous.transcript &&
        state.captions === previous.captions &&
        state.cameraLayout === previous.cameraLayout &&
        state.frameEdits === previous.frameEdits
      ) {
        return;
      }
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const current = useStudioStore.getState();
        if (current.review !== review) return;
        void saveManifest({
          ...review.manifest,
          updatedAt: new Date().toISOString(),
          rules: current.rules,
          manualCuts: current.manualCuts,
          disabledCutIds: current.disabledCutIds,
          trims: current.trims,
          zoom: current.zoom,
          transcript: current.transcript ?? undefined,
          captions: current.captions,
          cameraLayout: current.cameraLayout,
          frameEdits: current.frameEdits,
        }).catch(() => undefined);
      }, SAVE_DEBOUNCE_MS);
    });
    return () => {
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, [review]);

  const toggle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    void Promise.resolve(engine.toggle()).catch(() => {
      useStudioStore.getState().setNotice("Playback was blocked. Press Play again.");
    });
  }, []);

  const seek = useCallback((time: number) => engineRef.current?.seek(time), []);

  const cutHere = useCallback(() => {
    const state = useStudioStore.getState();
    const engine = engineRef.current;
    if (!engine) return;
    const time = engine.time;
    if (state.markIn === null) {
      state.setMarkIn(time);
      return;
    }
    if (Math.abs(time - state.markIn) < 0.05) {
      state.setNotice("Move the playhead to mark where the cut ends.");
      return;
    }
    state.addManualCut(state.markIn, time);
    state.setMarkIn(null);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (useStudioStore.getState().exportState.status === "running") return;
      if (isTypingTarget(event.target)) return;
      const key = event.key.toLowerCase();
      const mod = event.metaKey || event.ctrlKey;
      const state = useStudioStore.getState();

      if (mod && key === "z") {
        event.preventDefault();
        if (event.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (mod && key === "y") {
        event.preventDefault();
        state.redo();
        return;
      }
      if (mod || event.altKey || event.repeat) return;

      if (event.key === " " && !isButton(event.target)) {
        event.preventDefault();
        toggle();
      } else if (key === "s") {
        event.preventDefault();
        cutHere();
      } else if (event.key === "Escape" && state.markIn !== null) {
        event.preventDefault();
        state.setMarkIn(null);
      } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (isRange(event.target)) return;
        event.preventDefault();
        const step = event.shiftKey ? 5 : 1;
        seek((engineRef.current?.time ?? 0) + (event.key === "ArrowLeft" ? -step : step));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cutHere, seek, toggle]);

  if (!review) return null;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_352px] lg:overflow-hidden">
      <div className="min-w-0 px-4 py-5 sm:px-6 lg:overflow-y-auto lg:py-6">
        {/* One column so the stage, transport and timeline share both edges. */}
        <div className="mx-auto flex w-full max-w-[min(100%,calc((100dvh-29rem)*16/9))] min-w-[min(100%,40rem)] flex-col gap-5">
          <ReviewStage videoRef={videoRef} mediaUrl={review.mediaUrl} />
          <TransportBar onToggle={toggle} onCutHere={cutHere} />
          <TimelinePanel
            onSeek={seek}
            onScrub={(time) => engineRef.current?.scrub(time)}
            onScrubStart={() => engineRef.current?.pause()}
          />
        </div>
      </div>
      <aside className="flex min-w-0 flex-col divide-y divide-hairline border-t border-hairline bg-surface/40 lg:overflow-y-auto lg:border-l lg:border-t-0">
        <div className="px-4 py-5 sm:px-6">
          <ExportPanel onBeforeExport={() => engineRef.current?.pause()} />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <FrameEditsPanel />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <SpeedPanel onJump={seek} />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <CaptionsPanel onJump={seek} />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <CameraPanel />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <AutoZoomPanel onJump={seek} />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <RulesSidebar />
        </div>
        <div className="px-4 py-5 sm:px-6">
          <CutListPanel onJump={seek} />
        </div>
      </aside>
    </div>
  );
}

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable || target.tagName === "TEXTAREA" || target.tagName === "SELECT") return true;
  if (target instanceof HTMLInputElement) return !["range", "checkbox", "radio", "button"].includes(target.type);
  return false;
}

function isButton(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.tagName === "BUTTON" || target.tagName === "A");
}

function isRange(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === "range";
}
