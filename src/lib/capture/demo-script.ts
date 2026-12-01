export const DEMO_CYCLE_SEC = 24;

export type DemoSegmentKind = "speak" | "pause" | "idle";

export interface DemoSegment {
  start: number;
  end: number;
  kind: DemoSegmentKind;
}

/** A looping coding-session script: voice, quiet pauses, and fully frozen screens. */
export const DEMO_SCRIPT: readonly DemoSegment[] = [
  { start: 0, end: 3.6, kind: "speak" },
  { start: 3.6, end: 6.4, kind: "pause" },
  { start: 6.4, end: 10.4, kind: "idle" },
  { start: 10.4, end: 14.2, kind: "speak" },
  { start: 14.2, end: 16.8, kind: "pause" },
  { start: 16.8, end: 18.6, kind: "speak" },
  { start: 18.6, end: 22.4, kind: "idle" },
  { start: 22.4, end: 24, kind: "pause" },
];

const ACTIVE_PER_CYCLE = DEMO_SCRIPT.reduce(
  (total, step) => total + (step.kind === "idle" ? 0 : step.end - step.start),
  0,
);

export function segmentAt(elapsedSec: number): DemoSegmentKind {
  const t = modulo(elapsedSec, DEMO_CYCLE_SEC);
  for (const step of DEMO_SCRIPT) {
    if (t < step.end) return step.kind;
  }
  return "pause";
}

/** Time spent speaking or pausing. Idle spans do not move this clock. */
export function activeSeconds(elapsedSec: number): number {
  if (elapsedSec <= 0) return 0;
  const cycles = Math.floor(elapsedSec / DEMO_CYCLE_SEC);
  return cycles * ACTIVE_PER_CYCLE + activeWithinCycle(modulo(elapsedSec, DEMO_CYCLE_SEC));
}

function activeWithinCycle(t: number): number {
  let active = 0;
  for (const step of DEMO_SCRIPT) {
    if (t <= step.start) break;
    const slice = Math.min(t, step.end) - step.start;
    if (step.kind !== "idle") active += slice;
    if (t <= step.end) break;
  }
  return active;
}

function modulo(value: number, length: number): number {
  if (length === 0) return 0;
  return ((value % length) + length) % length;
}
