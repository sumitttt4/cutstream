"use client";

import { create } from "zustand";
import type { CaptureSource, StudioPhase } from "@/lib/types";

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
  begin: (input: BeginSessionInput) => void;
  end: () => void;
  setError: (error: string | null) => void;
  setNotice: (notice: string | null) => void;
}

export const useStudioStore = create<StudioState>((set) => ({
  phase: "idle",
  source: null,
  stream: null,
  startedAt: null,
  warning: null,
  error: null,
  notice: null,
  begin: ({ source, stream, warning }) =>
    set({
      phase: "recording",
      source,
      stream,
      startedAt: Date.now(),
      warning,
      error: null,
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
}));
