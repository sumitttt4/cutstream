export type StudioPhase = "idle" | "recording" | "review" | "exporting";
export type CaptureSource = "screen" | "demo";
export type CutReason = "silence" | "idle" | "retake" | "manual";

export interface DetectorRules {
  silenceEnabled: boolean;
  idleEnabled: boolean;
  thresholdDb: number;
  hysteresisDb: number;
  minSilenceSec: number;
  minSoundSec: number;
  paddingSec: number;
  idleDiffPct: number;
}

export const DEFAULT_RULES: DetectorRules = {
  silenceEnabled: true,
  idleEnabled: true,
  thresholdDb: -38,
  hysteresisDb: 4,
  minSilenceSec: 0.5,
  minSoundSec: 0.1,
  paddingSec: 0.12,
  idleDiffPct: 1.5,
};

export interface CutSpan {
  id: string;
  start: number;
  end: number;
  reason: CutReason;
  active: boolean;
}

export interface KeptSpan {
  start: number;
  end: number;
}

export interface SessionManifest {
  id: string;
  createdAt: string;
  mimeType: string;
  hopSec: number;
  rawDurationSec: number;
  rules: DetectorRules;
  manualCuts: Omit<CutSpan, "id" | "active">[];
  disabledCutIds: string[];
}

export interface ActiveCapture {
  source: CaptureSource;
  stream: MediaStream;
  warning: string | null;
  stop: () => void;
}
