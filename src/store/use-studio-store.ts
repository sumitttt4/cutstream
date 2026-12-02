"use client";

import { DEFAULT_FRAME_EDITS, type FrameEdits } from "@/lib/edit/regions";
import { create } from "zustand";
import { analyzeSession, type EditState } from "@/lib/detectors/analyze";
import { autoCutAllowed } from "@/lib/licence/plan";
import { DEFAULT_ZOOM, type ZoomSettings } from "@/lib/zoom/zoom-planner";
import { DEFAULT_CAPTIONS, type CaptionSettings, type Transcript } from "@/lib/captions/captions";
import { DEFAULT_CAMERA_LAYOUT, type CameraLayout } from "@/lib/camera/bubble";
import { useLicenceStore } from "@/store/use-licence-store";
import type { CutList } from "@/lib/detectors/cut-merger";
import type { LiveSnapshot } from "@/lib/detectors/live-detector";
import type { EdgeRef } from "@/lib/timeline/edges";
import {
  DEFAULT_RULES,
  type CaptureSource,
  type CutReason,
  type CutTrim,
  type DetectedSpan,
  type DetectorRules,
  type SessionData,
  type StudioPhase,
} from "@/lib/types";

interface BeginSessionInput {
  source: CaptureSource;
  stream: MediaStream;
  warning: string | null;
}

export interface ReviewSession extends SessionData {
  mediaUrl: string;
  /** Object URL of the webcam recording, when there is one. */
  cameraUrl: string | null;
  recovered: boolean;
}

export type PlaybackMode = "auto" | "raw";

export interface SkipFlash {
  reason: CutReason;
  seconds: number;
  key: number;
}

export interface ExportResult {
  url: string;
  fileName: string;
  sizeBytes: number;
  durationSec: number;
  path: "webcodecs" | "mediarecorder" | "gif";
  /** Extra facts for the result line (GIF size, clipping). */
  detail?: string;
}

export interface ExportState {
  status: "idle" | "running" | "done" | "error";
  progress: number;
  message: string | null;
  result: ExportResult | null;
}

const HISTORY_LIMIT = 100;
const IDLE_EXPORT: ExportState = { status: "idle", progress: 0, message: null, result: null };

interface StudioState {
  phase: StudioPhase;
  source: CaptureSource | null;
  stream: MediaStream | null;
  startedAt: number | null;
  warning: string | null;
  error: string | null;
  notice: string | null;
  rules: DetectorRules;
  /** Latest live Cut-List while recording. */
  live: LiveSnapshot | null;

  review: ReviewSession | null;
  manualCuts: DetectedSpan[];
  disabledCutIds: string[];
  trims: Record<string, CutTrim>;
  cutList: CutList | null;
  past: EditState[];
  future: EditState[];

  mode: PlaybackMode;
  currentTime: number;
  playing: boolean;
  markIn: number | null;
  /** The cut edge keyboard nudges act on. UI state, not part of undo history. */
  selectedEdge: EdgeRef | null;
  skipFlash: SkipFlash | null;
  exportState: ExportState;

  begin: (input: BeginSessionInput) => void;
  end: () => void;
  setError: (error: string | null) => void;
  setNotice: (notice: string | null) => void;
  setLive: (live: LiveSnapshot | null) => void;

  openReview: (data: SessionData, recovered: boolean) => void;
  closeReview: () => void;
  /** Records the current edit state for undo. Repeated identical checkpoints collapse. */
  checkpoint: () => void;
  setRules: (patch: Partial<DetectorRules>) => void;
  toggleCut: (id: string) => void;
  setAllCuts: (active: boolean) => void;
  addManualCut: (start: number, end: number) => void;
  /**
   * Sets (or with null, clears) one cut's trimmed bounds. Drags call it per
   * move without recording; call checkpoint() once when the drag starts.
   */
  setTrim: (id: string, trim: CutTrim | null, record?: boolean) => void;
  undo: () => void;
  redo: () => void;

  setMode: (mode: PlaybackMode) => void;
  setCurrentTime: (time: number) => void;
  setPlaying: (playing: boolean) => void;
  setMarkIn: (time: number | null) => void;
  setSelectedEdge: (edge: EdgeRef | null) => void;
  flashSkip: (reason: CutReason, seconds: number) => void;
  setExportState: (patch: Partial<ExportState>) => void;
  /** Re-runs the analysis with the current edits (e.g. after the licence changes). */
  refreshCutList: () => void;
  /** Auto-zoom choices for the open take (saved with it). */
  zoom: ZoomSettings;
  setZoom: (patch: Partial<ZoomSettings>) => void;
  /** Speech for the open take, once transcribed. */
  transcript: Transcript | null;
  setTranscript: (transcript: Transcript | null) => void;
  captions: CaptionSettings;
  setCaptions: (patch: Partial<CaptionSettings>) => void;
  /** Webcam bubble placement for the open take. */
  cameraLayout: CameraLayout;
  setCameraLayout: (patch: Partial<CameraLayout>) => void;
  /** Crop and blurred areas for the open take. */
  frameEdits: FrameEdits;
  setFrameEdits: (patch: Partial<FrameEdits>) => void;
  /** Which rectangle is being dragged on the player (not saved). */
  regionEdit: RegionEdit | null;
  setRegionEdit: (edit: RegionEdit | null) => void;
}

export type RegionEdit = { kind: "crop" } | { kind: "blur"; id: string };

export const useStudioStore = create<StudioState>((set, get) => {
  const editState = (): EditState => {
    const state = get();
    return {
      rules: state.rules,
      manualCuts: state.manualCuts,
      disabledCutIds: state.disabledCutIds,
      trims: state.trims,
    };
  };

  const recompute = (edit: EditState): CutList | null => {
    const review = get().review;
    if (!review) return null;
    return analyzeSession(
      {
        audioEnvelope: review.audioEnvelope,
        motionEnvelope: review.motionEnvelope,
        hopSec: review.manifest.hopSec,
        hasAudio: review.manifest.hasAudio,
        rawDurationSec: review.manifest.rawDurationSec,
      },
      { ...edit, autoCut: autoCutAllowed(useLicenceStore.getState().plan, review.manifest.source) },
    );
  };

  /** Applies an edit, optionally recording the previous state for undo. */
  const applyEdit = (next: EditState, record: boolean) => {
    const previous = editState();
    set((state) => ({
      ...next,
      cutList: recompute(next),
      past: record ? pushHistory(state.past, previous) : state.past,
      future: record ? [] : state.future,
    }));
  };

  return {
    phase: "idle",
    source: null,
    stream: null,
    startedAt: null,
    warning: null,
    error: null,
    notice: null,
    rules: DEFAULT_RULES,
    live: null,

    review: null,
    manualCuts: [],
    disabledCutIds: [],
    trims: {},
    cutList: null,
    past: [],
    future: [],

    mode: "auto",
    currentTime: 0,
    playing: false,
    markIn: null,
    selectedEdge: null,
    skipFlash: null,
    exportState: IDLE_EXPORT,

    begin: ({ source, stream, warning }) => {
      releaseReview(get().review);
      set({
        phase: "recording",
        source,
        stream,
        startedAt: Date.now(),
        warning,
        error: null,
        live: null,
        review: null,
        cutList: null,
        manualCuts: [],
        disabledCutIds: [],
        trims: {},
        past: [],
        future: [],
        exportState: IDLE_EXPORT,
        selectedEdge: null,
      });
    },
    end: () =>
      set({
        phase: "idle",
        source: null,
        stream: null,
        startedAt: null,
        warning: null,
      }),
    setError: (error) => set({ error }),
    setNotice: (notice) => set({ notice }),
    refreshCutList: () => set({ cutList: recompute(editState()) }),
    zoom: DEFAULT_ZOOM,
    setZoom: (patch) => set({ zoom: { ...get().zoom, ...patch } }),
    transcript: null,
    setTranscript: (transcript) => set({ transcript }),
    captions: DEFAULT_CAPTIONS,
    setCaptions: (patch) => set({ captions: { ...get().captions, ...patch } }),
    cameraLayout: DEFAULT_CAMERA_LAYOUT,
    setCameraLayout: (patch) => set({ cameraLayout: { ...get().cameraLayout, ...patch } }),
    frameEdits: DEFAULT_FRAME_EDITS,
    setFrameEdits: (patch) => set({ frameEdits: { ...get().frameEdits, ...patch } }),
    regionEdit: null,
    setRegionEdit: (regionEdit) => set({ regionEdit }),
    setLive: (live) => set({ live }),

    openReview: (data, recovered) => {
      releaseReview(get().review);
      const review: ReviewSession = {
        ...data,
        mediaUrl: URL.createObjectURL(data.media),
        cameraUrl: data.camera ? URL.createObjectURL(data.camera) : null,
        recovered,
      };
      const edit: EditState = {
        rules: { ...DEFAULT_RULES, ...data.manifest.rules },
        manualCuts: data.manifest.manualCuts,
        disabledCutIds: data.manifest.disabledCutIds,
        trims: data.manifest.trims ?? {},
      };
      set({
        phase: "review",
        source: null,
        stream: null,
        startedAt: null,
        warning: null,
        live: null,
        review,
        ...edit,
        zoom: { ...DEFAULT_ZOOM, ...data.manifest.zoom },
        transcript: data.manifest.transcript ?? null,
        captions: { ...DEFAULT_CAPTIONS, ...data.manifest.captions },
        cameraLayout: { ...DEFAULT_CAMERA_LAYOUT, ...data.manifest.cameraLayout },
        frameEdits: { ...DEFAULT_FRAME_EDITS, ...data.manifest.frameEdits },
        regionEdit: null,
        past: [],
        future: [],
        mode: "auto",
        currentTime: 0,
        playing: false,
        markIn: null,
        selectedEdge: null,
        skipFlash: null,
        exportState: IDLE_EXPORT,
      });
      set({ cutList: recompute(edit) });
    },
    closeReview: () => {
      releaseReview(get().review);
      set({
        phase: "idle",
        review: null,
        cutList: null,
        manualCuts: [],
        disabledCutIds: [],
        trims: {},
        past: [],
        future: [],
        playing: false,
        currentTime: 0,
        markIn: null,
        selectedEdge: null,
        exportState: IDLE_EXPORT,
      });
    },
    checkpoint: () => {
      const current = editState();
      set((state) => ({ past: pushHistory(state.past, current), future: [] }));
    },
    setRules: (patch) => applyEdit({ ...editState(), rules: { ...get().rules, ...patch } }, false),
    toggleCut: (id) => {
      const disabled = new Set(get().disabledCutIds);
      if (disabled.has(id)) disabled.delete(id);
      else disabled.add(id);
      applyEdit({ ...editState(), disabledCutIds: [...disabled] }, true);
    },
    setAllCuts: (active) => {
      const ids = get().cutList?.cuts.map((cut) => cut.id) ?? [];
      applyEdit({ ...editState(), disabledCutIds: active ? [] : ids }, true);
    },
    addManualCut: (start, end) => {
      const from = Math.max(0, Math.min(start, end));
      const to = Math.max(start, end);
      if (to - from < 0.05) return;
      applyEdit(
        { ...editState(), manualCuts: [...get().manualCuts, { start: from, end: to, reason: "manual" }] },
        true,
      );
    },
    setTrim: (id, trim, record = false) => {
      const trims = { ...get().trims };
      if (trim) trims[id] = { start: trim.start, end: trim.end };
      else delete trims[id];
      applyEdit({ ...editState(), trims }, record);
    },
    undo: () => {
      const { past, future } = get();
      const previous = past[past.length - 1];
      if (!previous) return;
      const current = editState();
      set({
        ...previous,
        cutList: recompute(previous),
        past: past.slice(0, -1),
        future: [current, ...future].slice(0, HISTORY_LIMIT),
      });
    },
    redo: () => {
      const { past, future } = get();
      const next = future[0];
      if (!next) return;
      const current = editState();
      set({
        ...next,
        cutList: recompute(next),
        past: pushHistory(past, current),
        future: future.slice(1),
      });
    },

    setMode: (mode) => set({ mode }),
    setCurrentTime: (currentTime) => set({ currentTime }),
    setPlaying: (playing) => set({ playing }),
    setMarkIn: (markIn) => set({ markIn }),
    setSelectedEdge: (selectedEdge) => set({ selectedEdge }),
    flashSkip: (reason, seconds) =>
      set((state) => ({ skipFlash: { reason, seconds, key: (state.skipFlash?.key ?? 0) + 1 } })),
    setExportState: (patch) =>
      set((state) => {
        const next = { ...state.exportState, ...patch };
        if (state.exportState.result && state.exportState.result !== next.result) {
          URL.revokeObjectURL(state.exportState.result.url);
        }
        return {
          exportState: next,
          phase: next.status === "running" ? "exporting" : state.phase === "exporting" ? "review" : state.phase,
        };
      }),
  };
});

// Unlocking (or losing) Pro re-cuts the open take: auto cuts appear or go.
useLicenceStore.subscribe((state, previous) => {
  if (state.plan !== previous.plan) useStudioStore.getState().refreshCutList();
});

function pushHistory(past: EditState[], entry: EditState): EditState[] {
  const last = past[past.length - 1];
  if (last && sameEdit(last, entry)) return past;
  return [...past, entry].slice(-HISTORY_LIMIT);
}

function sameEdit(a: EditState, b: EditState): boolean {
  return (
    a.rules === b.rules && a.manualCuts === b.manualCuts && a.disabledCutIds === b.disabledCutIds && a.trims === b.trims
  );
}

function releaseReview(review: ReviewSession | null): void {
  if (!review) return;
  URL.revokeObjectURL(review.mediaUrl);
  if (review.cameraUrl) URL.revokeObjectURL(review.cameraUrl);
}
