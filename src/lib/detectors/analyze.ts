import { mergeCuts, type CutList } from "@/lib/detectors/cut-merger";
import { detectSilence } from "@/lib/detectors/silence-gate";
import type { DetectedSpan, DetectorRules } from "@/lib/types";

export interface AnalysisInput {
  audioEnvelope: ArrayLike<number>;
  motionEnvelope: ArrayLike<number>;
  hopSec: number;
  hasAudio: boolean;
  rawDurationSec: number;
}

export interface EditState {
  rules: DetectorRules;
  manualCuts: DetectedSpan[];
  disabledCutIds: string[];
}

/**
 * Pure end-to-end analysis: saved envelopes + rules + user edits -> Cut-List.
 * Re-running it is how sliders "re-cut" without touching media.
 */
export function analyzeSession(input: AnalysisInput, edit: EditState): CutList {
  const detected = detectSilence(input.audioEnvelope, input.motionEnvelope, edit.rules, {
    hopSec: input.hopSec,
    hasAudio: input.hasAudio,
  });
  return mergeCuts([...detected, ...edit.manualCuts], input.rawDurationSec, edit.disabledCutIds);
}
