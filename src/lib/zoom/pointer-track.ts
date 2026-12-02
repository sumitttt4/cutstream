/**
 * Pointer data recorded by the CutStream browser extension in the captured tab.
 * Stored compactly in the session manifest: a flat [t, x, y, kind, …] array with
 * t in raw seconds and x/y normalised to the tab viewport (0 … 1).
 */

import { isShortcutLabel, type ShortcutPress } from "@/lib/zoom/keystrokes";

export const POINTER_KIND = { move: 0, down: 1, key: 2, scroll: 3, hide: 4, shortcut: 5 } as const;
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
  /** Keyboard shortcuts pressed (combos only, never typed text): [t, label] pairs. */
  shortcuts?: Array<[number, string]>;
}

/** An event as the extension sends it: wall-clock epoch ms, viewport-normalised position. */
export interface RawPointerEvent {
  at: number;
  x: number;
  y: number;
  kind: PointerKind;
  /** Shortcut events only: the combo, e.g. "⌘S" or "Ctrl+Shift+P". */
  label?: string;
}

/**
 * Builds a track from raw extension events: aligns them to the recording's
 * t = 0, drops anything outside the take (or inside a pause), sorts, clamps
 * and rounds. `toMedia` is the epoch ms of media t = 0, or a function that maps
 * an event's epoch ms to media seconds (null = not recorded).
 */
export function buildPointerTrack(
  events: readonly RawPointerEvent[],
  toMedia: number | ((epochMs: number) => number | null),
  durationSec: number,
  viewport: { width: number; height: number },
): PointerTrack | null {
  const samples: PointerSample[] = [];
  const shortcuts: Array<[number, string]> = [];
  for (const event of events) {
    const t = typeof toMedia === "number" ? (event.at - toMedia) / 1000 : toMedia(event.at);
    if (t === null || !(t >= 0 && t <= durationSec)) continue;
    if (event.kind === POINTER_KIND.shortcut) {
      if (isShortcutLabel(event.label)) shortcuts.push([round(t, 3), event.label]);
      continue;
    }
    if (!Number.isFinite(event.x) || !Number.isFinite(event.y)) continue;
    samples.push({ t, x: clamp01(event.x), y: clamp01(event.y), kind: event.kind });
  }
  if (samples.length === 0 && shortcuts.length === 0) return null;
  samples.sort((a, b) => a.t - b.t);
  shortcuts.sort((a, b) => a[0] - b[0]);
  const flat: number[] = [];
  for (const s of samples) flat.push(round(s.t, 3), round(s.x, 4), round(s.y, 4), s.kind);
  return { version: 1, viewport, samples: flat, ...(shortcuts.length ? { shortcuts } : {}) };
}

/** Shortcut presses from a saved track (re-validated: manifests can be old or edited). */
export function decodeShortcuts(track: PointerTrack | null | undefined): ShortcutPress[] {
  if (!track?.shortcuts) return [];
  return track.shortcuts
    .filter(([t, label]) => Number.isFinite(t) && isShortcutLabel(label))
    .map(([t, label]) => ({ t, label }));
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
