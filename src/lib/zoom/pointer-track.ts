/**
 * Pointer data recorded by the CutStream browser extension in the captured tab.
 * Stored compactly in the session manifest: a flat [t, x, y, kind, …] array with
 * t in raw seconds and x/y normalised to the tab viewport (0 … 1).
 */

export const POINTER_KIND = { move: 0, down: 1, key: 2, scroll: 3, hide: 4 } as const;
export type PointerKind = (typeof POINTER_KIND)[keyof typeof POINTER_KIND];

export interface PointerSample {
  t: number;
  x: number;
  y: number;
  kind: PointerKind;
}

export interface PointerTrack {
  version: 1;
  /** Tab viewport in CSS pixels when recording started (aspect for focus maths). */
  viewport: { width: number; height: number };
  samples: number[];
}

/** An event as the extension sends it: wall-clock epoch ms, viewport-normalised position. */
export interface RawPointerEvent {
  at: number;
  x: number;
  y: number;
  kind: PointerKind;
}

/**
 * Builds a track from raw extension events: aligns them to the recording's
 * t = 0, drops anything outside the take, sorts, clamps and rounds.
 */
export function buildPointerTrack(
  events: readonly RawPointerEvent[],
  mediaEpochMs: number,
  durationSec: number,
  viewport: { width: number; height: number },
): PointerTrack | null {
  const samples: PointerSample[] = [];
  for (const event of events) {
    const t = (event.at - mediaEpochMs) / 1000;
    if (!(t >= 0 && t <= durationSec)) continue;
    if (!Number.isFinite(event.x) || !Number.isFinite(event.y)) continue;
    samples.push({ t, x: clamp01(event.x), y: clamp01(event.y), kind: event.kind });
  }
  if (samples.length === 0) return null;
  samples.sort((a, b) => a.t - b.t);
  const flat: number[] = [];
  for (const s of samples) flat.push(round(s.t, 3), round(s.x, 4), round(s.y, 4), s.kind);
  return { version: 1, viewport, samples: flat };
}

export function decodeSamples(track: PointerTrack | null | undefined): PointerSample[] {
  if (!track) return [];
  const out: PointerSample[] = [];
  const s = track.samples;
  for (let i = 0; i + 3 < s.length; i += 4) {
    out.push({ t: s[i], x: s[i + 1], y: s[i + 2], kind: s[i + 3] as PointerKind });
  }
  return out;
}

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function round(value: number, digits: number): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}
