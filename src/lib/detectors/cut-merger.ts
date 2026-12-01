import type { CutReason, CutSpan, DetectedSpan, KeptSpan } from "@/lib/types";

/** When spans overlap, the merged cut takes the highest-priority reason. */
export const REASON_PRIORITY: Record<CutReason, number> = {
  manual: 3,
  retake: 2,
  idle: 1,
  silence: 0,
};

export interface CutList {
  cuts: CutSpan[];
  kept: KeptSpan[];
  rawSec: number;
  finalSec: number;
  savedSec: number;
}

/** Deterministic key: `${reason}:${startTenths}-${endTenths}`. */
export function cutId(span: Pick<DetectedSpan, "reason" | "start" | "end">): string {
  return `${span.reason}:${Math.round(span.start * 10)}-${Math.round(span.end * 10)}`;
}

/**
 * Pure merge of detector spans and user edits into the non-destructive Cut-List.
 * Spans are clamped to [0, durationSec]. Overlapping spans fuse into one cut
 * carrying the highest-priority reason; spans that only touch fuse when they share
 * a reason, so an idle cut next to a silence cut can still be restored on its own. Cuts whose ids appear in
 * `disabledCutIds` stay listed but inactive, and do not remove time.
 */
export function mergeCuts(
  spans: readonly DetectedSpan[],
  durationSec: number,
  disabledCutIds: Iterable<string> = [],
): CutList {
  const rawSec = Math.max(0, Number.isFinite(durationSec) ? durationSec : 0);
  const disabled = new Set(disabledCutIds);

  const clamped = spans
    .map((span) => ({
      reason: span.reason,
      start: Math.max(0, Math.min(rawSec, span.start)),
      end: Math.max(0, Math.min(rawSec, span.end)),
    }))
    .filter((span) => span.end - span.start > 1e-9)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: DetectedSpan[] = [];
  for (const span of clamped) {
    const last = merged[merged.length - 1];
    const overlaps = last !== undefined && span.start < last.end - 1e-9;
    const touchesSame =
      last !== undefined && span.reason === last.reason && span.start <= last.end + 1e-9;
    if (last && (overlaps || touchesSame)) {
      last.end = Math.max(last.end, span.end);
      if (REASON_PRIORITY[span.reason] > REASON_PRIORITY[last.reason]) last.reason = span.reason;
    } else {
      merged.push({ ...span });
    }
  }

  const cuts: CutSpan[] = merged.map((span) => {
    const id = cutId(span);
    return { id, start: span.start, end: span.end, reason: span.reason, active: !disabled.has(id) };
  });

  const kept = keptSpans(cuts, rawSec);
  const finalSec = kept.reduce((total, span) => total + (span.end - span.start), 0);
  return { cuts, kept, rawSec, finalSec, savedSec: Math.max(0, rawSec - finalSec) };
}

/** Inverts the active cuts over [0, durationSec]. Input cuts must be sorted and disjoint. */
export function keptSpans(cuts: readonly CutSpan[], durationSec: number): KeptSpan[] {
  const kept: KeptSpan[] = [];
  let cursor = 0;
  for (const cut of cuts) {
    if (!cut.active) continue;
    if (cut.start - cursor > 1e-9) kept.push({ start: cursor, end: cut.start });
    cursor = Math.max(cursor, cut.end);
  }
  if (durationSec - cursor > 1e-9) kept.push({ start: cursor, end: durationSec });
  return kept;
}
