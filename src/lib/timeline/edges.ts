import { MIN_CUT_SEC } from "@/lib/detectors/cut-merger";
import type { CutSpan, CutTrim } from "@/lib/types";

export type EdgeSide = "start" | "end";

export interface EdgeRef {
  id: string;
  side: EdgeSide;
}

/** One video frame at 30 fps: the fine keyboard nudge step. */
export const NUDGE_FRAME_SEC = 1 / 30;
/** Coarse keyboard nudge step (with Shift). */
export const NUDGE_COARSE_SEC = 0.5;

export function edgeTime(cut: Pick<CutSpan, "start" | "end">, side: EdgeSide): number {
  return side === "start" ? cut.start : cut.end;
}

/** Pure: the cut edge closest to `t`, preferring the earlier edge on ties. */
export function nearestEdge(cuts: readonly CutSpan[], t: number): EdgeRef | null {
  let best: (EdgeRef & { distance: number }) | null = null;
  for (const cut of cuts) {
    for (const side of ["start", "end"] as const) {
      const distance = Math.abs(edgeTime(cut, side) - t);
      if (!best || distance < best.distance - 1e-9) best = { id: cut.id, side, distance };
    }
  }
  return best ? { id: best.id, side: best.side } : null;
}

/**
 * Pure: the trim produced by moving one edge by `deltaSec`, keeping at least
 * MIN_CUT_SEC between the edges. Neighbour and take bounds are enforced later
 * by applyTrims, so a nudge into a neighbour simply stops there.
 */
export function nudgeTrim(cut: Pick<CutSpan, "start" | "end">, side: EdgeSide, deltaSec: number): CutTrim {
  if (side === "start") {
    return { start: Math.min(cut.start + deltaSec, cut.end - MIN_CUT_SEC), end: cut.end };
  }
  return { start: cut.start, end: Math.max(cut.end + deltaSec, cut.start + MIN_CUT_SEC) };
}
