import { describe, expect, it } from "vitest";
import { analyzeSession } from "@/lib/detectors/analyze";
import { DEFAULT_RULES } from "@/lib/types";

// 10 s at 50 ms hops: speech, 3 s of silence, speech.
const hopSec = 0.05;
const audio = Float32Array.from({ length: 200 }, (_, i) => (i >= 60 && i < 120 ? -80 : -12));
const motion = new Float32Array(200).fill(5);
const input = { audioEnvelope: audio, motionEnvelope: motion, hopSec, hasAudio: true, rawDurationSec: 10 };
const manual = [{ start: 8, end: 9, reason: "manual" as const }];

describe("analyzeSession auto-cut gate", () => {
  it("cuts silence automatically by default", () => {
    const list = analyzeSession(input, { rules: DEFAULT_RULES, manualCuts: [], disabledCutIds: [] });
    expect(list.cuts.some((cut) => cut.reason === "silence")).toBe(true);
  });

  it("keeps only the user's own cuts when auto-cut is off", () => {
    const list = analyzeSession(input, { rules: DEFAULT_RULES, manualCuts: manual, disabledCutIds: [], autoCut: false });
    expect(list.cuts.map((cut) => cut.reason)).toEqual(["manual"]);
  });
});
