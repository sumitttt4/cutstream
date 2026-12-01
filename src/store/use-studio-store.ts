"use client";

import { create } from "zustand";
import type { LiveSnapshot } from "@/lib/detectors/live-detector";
import { DEFAULT_RULES, type CaptureSource, type DetectorRules, type StudioPhase } from "@/lib/types";

interface BeginSessionInput {
  source: CaptureSource;
  stream: MediaStream;
  warning: string | null;
}

interface StudioState {
  phase: StudioPhase;
  source: CaptureSource | null;
  stream: MediaStream | null;
  startedAt: number | null;
  warning: string | null;
  error: string | null;
  notice: string | null;
  rules: DetectorRules;
  /** Latest live Cut-List; kept after Stop as the last take's summary. */
  live: LiveSnapshot | null;
  begin: (input: BeginSessionInput) => void;
  end: () => void;
  setError: (error: string | null) => void;
  setNotice: (notice: string | null) => void;
  setLive: (live: LiveSnapshot | null) => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  phase: "idle",
  source: null,
  stream: null,
  startedAt: null,
  warning: null,
  error: null,
  notice: null,
  rules: DEFAULT_RULES,
  live: null,
  begin: ({ source, stream, warning }) =>
    set({
      phase: "recording",
      source,
      stream,
      startedAt: Date.now(),
      warning,
      error: null,
      live: null,
    }),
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
  setLive: (live) => set({ live }),
}));
