/**
 * The take's clock with pauses squeezed out (pure, no DOM). Recording pauses
 * stop the recorders, so the saved media has no paused stretch; everything
 * timed by wall clock (detector samples, extension pointer events, demo
 * narration, the camera start) is mapped through this to land on the media's
 * own timeline. Times are performance.now() milliseconds unless noted.
 */

export interface PauseSpan {
  start: number;
  /** Null while still paused. */
  end: number | null;
}

export class MediaClock {
  readonly origin: number;
  private pauses: PauseSpan[] = [];

  constructor(origin: number) {
    this.origin = origin;
  }

  get paused(): boolean {
    const last = this.pauses[this.pauses.length - 1];
    return last !== undefined && last.end === null;
  }

  pause(now: number): void {
    if (!this.paused && now >= this.origin) this.pauses.push({ start: now, end: null });
  }

  resume(now: number): void {
    const last = this.pauses[this.pauses.length - 1];
    if (last && last.end === null) last.end = Math.max(last.start, now);
  }

  /** Media seconds at `now`; frozen while paused. */
  elapsedSec(now: number): number {
    return mediaSecondsAt(this.origin, this.pauses, now, true) ?? 0;
  }

  /** Media seconds at performance time `at`, or null if it fell before the start or inside a pause. */
  mediaAt(at: number): number | null {
    return mediaSecondsAt(this.origin, this.pauses, at, false);
  }

  /** Same, for a wall-clock epoch time in ms (Date.now()-style), e.g. extension events. */
  mediaAtEpoch(epochMs: number, timeOrigin: number): number | null {
    return this.mediaAt(epochMs - timeOrigin);
  }

  spans(): readonly PauseSpan[] {
    return this.pauses;
  }
}

/**
 * Media seconds for time `at`, removing every pause before it. Inside a pause
 * this returns null, or the pause's start when `clampInPause` (a frozen clock).
 */
export function mediaSecondsAt(
  origin: number,
  pauses: readonly PauseSpan[],
  at: number,
  clampInPause: boolean,
): number | null {
  if (at < origin) return clampInPause ? 0 : null;
  let removed = 0;
  for (const pause of pauses) {
    if (at < pause.start) break;
    const end = pause.end ?? Infinity;
    if (at < end) {
      return clampInPause ? (pause.start - origin - removed) / 1000 : null;
    }
    removed += end - pause.start;
  }
  return (at - origin - removed) / 1000;
}
