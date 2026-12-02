import type { CutReason, CutSpan, CutTrim, DetectedSpan, KeptSpan } from "@/lib/types";

/** Shortest a trimmed cut may become. */
export const MIN_CUT_SEC = 0.05;

/** When spans overlap, the merged cut takes the highest-priority reason. */
export const REASON_PRIORITY: Record<CutReason, number> = {
  paused: 4,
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

/**
 * Pure: applies user edge trims (by cut id) on top of a merged Cut-List. Each
 * trimmed cut keeps its id; its edges are clamped inside the recording, between
 * its neighbours, and to at least MIN_CUT_SEC. Unknown ids are ignored (a rule
 * change can retire a cut). Kept spans and totals are recomputed.
 */
export function applyTrims(list: CutList, trims: Readonly<Record<string, CutTrim>> | undefined): CutList {
  if (!trims || Object.keys(trims).length === 0) return list;
  const raw = list.rawSec;
  const source = list.cuts;
  const cuts: CutSpan[] = source.map((cut) => {
    const trim = trims[cut.id];
    return trim ? { ...cut, start: trim.start, end: trim.end, trimmed: true } : { ...cut };
  });

  for (let index = 0; index < cuts.length; index += 1) {
    const cut = cuts[index]!;
    const previousEnd = index > 0 ? cuts[index - 1]!.end : 0;
    const nextStart = index + 1 < cuts.length ? cuts[index + 1]!.start : raw;
    const lo = Math.max(0, previousEnd);
    const hi = Math.min(raw, Math.max(lo, nextStart));
    let start = Math.min(Math.max(cut.start, lo), hi);
    let end = Math.min(Math.max(cut.end, lo), hi);
    if (end - start < MIN_CUT_SEC) {
      // Grow away from whichever side the user was not dragging, inside the gap.
      end = Math.min(hi, start + MIN_CUT_SEC);
      start = Math.max(lo, end - MIN_CUT_SEC);
    }
    cut.start = start;
    cut.end = end;
  }

  const kept = keptSpans(cuts, raw);
  const finalSec = kept.reduce((total, span) => total + (span.end - span.start), 0);
  return { cuts, kept, rawSec: raw, finalSec, savedSec: Math.max(0, raw - finalSec) };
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
