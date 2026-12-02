import type { CutList } from "@/lib/detectors/cut-merger";
import type { CutReason, DetectorRules, SessionManifest } from "@/lib/types";

export interface EdlSpan {
  start: number;
  end: number;
}

export interface CutstreamEdl {
  format: "cutstream.edl.v1";
  sessionId: string;
  createdAt: string;
  exportedAt: string;
  mimeType: string;
  rawDurationSec: number;
  finalDurationSec: number;
  savedSec: number;
  rules: DetectorRules;
  keptSpans: EdlSpan[];
  removedSpans: Array<EdlSpan & { reason: CutReason }>;
  restoredSpans: Array<EdlSpan & { reason: CutReason }>;
}

const ms = (value: number) => Math.round(value * 1000) / 1000;

/** Pure: builds the machine-readable edit decision list for a session. */
export function buildEdl(
  manifest: SessionManifest,
  rules: DetectorRules,
  cutList: CutList,
  exportedAt = new Date(),
): CutstreamEdl {
  return {
    format: "cutstream.edl.v1",
    sessionId: manifest.id,
    createdAt: manifest.createdAt,
    exportedAt: exportedAt.toISOString(),
    mimeType: manifest.mimeType,
    rawDurationSec: ms(cutList.rawSec),
    finalDurationSec: ms(cutList.finalSec),
    savedSec: ms(cutList.savedSec),
    rules,
    keptSpans: cutList.kept.map((span) => ({ start: ms(span.start), end: ms(span.end) })),
    removedSpans: cutList.cuts
      .filter((cut) => cut.active)
      .map((cut) => ({ start: ms(cut.start), end: ms(cut.end), reason: cut.reason })),
    restoredSpans: cutList.cuts
      .filter((cut) => !cut.active)
      .map((cut) => ({ start: ms(cut.start), end: ms(cut.end), reason: cut.reason })),
  };
}

export function edlFileName(manifest: SessionManifest): string {
  return `cutstream-${manifest.id}.edl.json`;
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function downloadEdl(edl: CutstreamEdl, fileName: string): void {
  downloadBlob(new Blob([JSON.stringify(edl, null, 2)], { type: "application/json" }), fileName);
}

export async function copyEdl(edl: CutstreamEdl): Promise<void> {
  await navigator.clipboard.writeText(JSON.stringify(edl, null, 2));
}
