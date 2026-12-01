import { describe, expect, it } from "vitest";
import { mergeCuts } from "@/lib/detectors/cut-merger";
import { buildEdl } from "@/lib/export/edl-exporter";
import { DEFAULT_RULES, type SessionManifest } from "@/lib/types";

const manifest: SessionManifest = {
  version: 1,
  id: "s1",
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:10.000Z",
  source: "demo",
  mimeType: "video/webm",
  hopSec: 0.05,
  rawDurationSec: 10,
  finalized: true,
  chunkCount: 10,
  hasAudio: true,
  hasVideo: true,
  rules: DEFAULT_RULES,
  manualCuts: [],
  disabledCutIds: [],
};

describe("buildEdl", () => {
  it("lists kept, removed and restored spans with consistent totals", () => {
    const spans = [
      { start: 1, end: 2, reason: "silence" as const },
      { start: 4, end: 5.5, reason: "manual" as const },
    ];
    const cutList = mergeCuts(spans, 10, ["manual:40-55"]);
    const edl = buildEdl(manifest, DEFAULT_RULES, cutList, new Date("2026-12-01T01:00:00Z"));
    expect(edl.format).toBe("cutstream.edl.v1");
    expect(edl.keptSpans).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 10 },
    ]);
    expect(edl.removedSpans).toEqual([{ start: 1, end: 2, reason: "silence" }]);
    expect(edl.restoredSpans).toEqual([{ start: 4, end: 5.5, reason: "manual" }]);
    expect(edl.finalDurationSec + edl.savedSec).toBeCloseTo(edl.rawDurationSec);
    expect(edl.exportedAt).toBe("2026-12-01T01:00:00.000Z");
  });
});
