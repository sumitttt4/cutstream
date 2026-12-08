/**
 * What the extension's floating recording HUD shows in the recorded tab: the
 * timer, whether the take is being cut right now (silence or idle screen), and
 * the seconds removed so far. Pure, no DOM: built from the live detector's
 * snapshot and sent to the extension a few times a second.
 */

import type { CutReason } from "@/lib/types";

export type HudStatus = "live" | "paused" | "silence" | "idle" | "manual";

export interface HudState {
  recording: true;
  elapsedSec: number;
  status: HudStatus;
  /** Seconds removed from the take so far. */
  cutSec: number;
}

/** A cut counts as "now" when it reaches this close to the end of the take. */
const NOW_TOLERANCE_SEC = 0.35;

export function hudState(snapshot: {
  elapsedSec: number;
  paused: boolean;
  manualOpenAt: number | null;
  cutList: { cuts: ReadonlyArray<{ start: number; end: number; reason: CutReason }> };
}): HudState {
  const now = snapshot.elapsedSec;
  let cutSec = 0;
  let current: CutReason | null = null;
  for (const cut of snapshot.cutList.cuts) {
    cutSec += Math.max(0, Math.min(cut.end, now) - cut.start);
    if (cut.start <= now && cut.end >= now - NOW_TOLERANCE_SEC) current = cut.reason;
  }
  const status: HudStatus = snapshot.paused
    ? "paused"
    : snapshot.manualOpenAt !== null
      ? "manual"
      : current === "silence" || current === "idle"
        ? current
        : "live";
  return { recording: true, elapsedSec: round1(now), status, cutSec: round1(cutSec) };
}

function round1(value: number): number {
  return Math.round(Math.max(0, value) * 10) / 10;
}
