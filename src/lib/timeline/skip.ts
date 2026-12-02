import type { CutSpan, KeptSpan } from "@/lib/types";

const EPS = 1e-3;

/** The active cut containing `t` (start inclusive, end exclusive), if any. */
export function activeCutAt(cuts: readonly CutSpan[], t: number): CutSpan | null {
  for (const cut of cuts) {
    if (!cut.active) continue;
    if (t >= cut.start - EPS && t < cut.end - EPS) return cut;
    if (cut.start > t) break;
  }
  return null;
}

/**
 * Where auto-cut playback should jump from `t`: the end of the active cut at `t`,
 * following chains of touching cuts. Null when `t` is already in kept media.
 */
export function skipTarget(cuts: readonly CutSpan[], t: number): { to: number; cut: CutSpan } | null {
  const first = activeCutAt(cuts, t);
  if (!first) return null;
  let to = first.end;
  for (let guard = 0; guard < cuts.length; guard += 1) {
    const next = activeCutAt(cuts, to);
    if (!next) break;
    to = next.end;
  }
  return { to, cut: first };
}

/** Raw time -> position on the edited (final) timeline. Spans with a speed play faster. */
export function rawToFinal(kept: readonly KeptSpan[], t: number): number {
  let final = 0;
  for (const span of kept) {
    if (t <= span.start) break;
    final += (Math.min(t, span.end) - span.start) / (span.speed ?? 1);
    if (t < span.end) break;
  }
  return final;
}

/** Position on the final timeline -> raw time (clamped to the last kept frame). */
export function finalToRaw(kept: readonly KeptSpan[], f: number): number {
  let remaining = Math.max(0, f);
  for (const span of kept) {
    const speed = span.speed ?? 1;
    const length = (span.end - span.start) / speed;
    if (remaining <= length) return span.start + remaining * speed;
    remaining -= length;
  }
  return kept.length ? (kept[kept.length - 1]?.end ?? 0) : 0;
}

/** First kept time at or after `t`, or null when only cuts remain. */
export function nextKeptTime(kept: readonly KeptSpan[], t: number): number | null {
  for (const span of kept) {
    if (t < span.end - EPS) return Math.max(t, span.start);
  }
  return null;
}
