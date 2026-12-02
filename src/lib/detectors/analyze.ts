import { applyTrims, mergeCuts, type CutList } from "@/lib/detectors/cut-merger";
import { detectSilence } from "@/lib/detectors/silence-gate";
import type { CutTrim, DetectedSpan, DetectorRules } from "@/lib/types";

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
  /** User edge trims by cut id, applied after detection + merge. */
  trims?: Record<string, CutTrim>;
  /**
   * Whether silence and idle detection may cut (Pro, or the demo). False keeps
   * only the user's own cuts; the saved rules are untouched, so unlocking later
   * brings the automatic cuts straight back.
   */
  autoCut?: boolean;
}

/**
 * Pure end-to-end analysis: saved envelopes + rules + user edits -> Cut-List.
 * Re-running it is how sliders "re-cut" without touching media.
 */
export function analyzeSession(input: AnalysisInput, edit: EditState): CutList {
  const detected =
    edit.autoCut === false
      ? []
      : detectSilence(input.audioEnvelope, input.motionEnvelope, edit.rules, {
          hopSec: input.hopSec,
          hasAudio: input.hasAudio,
        });
  const merged = mergeCuts([...detected, ...edit.manualCuts], input.rawDurationSec, edit.disabledCutIds);
  return applyTrims(merged, edit.trims);
}
