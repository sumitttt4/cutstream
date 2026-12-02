/**
 * Speed sections (pure): stretches of the take that play faster in the export,
 * for installs, builds and long scrolls. Sped-up stretches are muted in the
 * export rather than pitch-shifted. Times are raw take seconds.
 */

import type { KeptSpan } from "@/lib/types";

export interface SpeedSection {
  id: string;
  start: number;
  end: number;
  speed: number;
}

export const SPEEDS = [1.5, 2, 4, 8] as const;
export const DEFAULT_SPEED = 2;
/** Shortest section worth keeping, in raw seconds. */
const MIN_SECTION = 0.1;

/** Sorted, non-overlapping sections (a later one is clipped to start where the earlier ends). */
export function normaliseSections(sections: readonly SpeedSection[]): SpeedSection[] {
  const sorted = [...sections]
    .filter((section) => section.speed > 0 && Number.isFinite(section.start) && Number.isFinite(section.end))
    .sort((a, b) => a.start - b.start);
  const result: SpeedSection[] = [];
  let lastEnd = -Infinity;
  for (const section of sorted) {
    const start = Math.max(section.start, lastEnd);
    if (section.end - start < MIN_SECTION) continue;
    result.push({ ...section, start });
    lastEnd = section.end;
  }
  return result;
}

/**
 * Splits the kept spans where speed sections begin and end, tagging the sped-up
 * parts with their speed. The result maps raw time to the export's timeline via
 * rawToFinal / finalToRaw.
 */
export function applySpeed(kept: readonly KeptSpan[], sections: readonly SpeedSection[]): KeptSpan[] {
  const ordered = normaliseSections(sections).filter((section) => section.speed !== 1);
  if (ordered.length === 0) return kept.map(({ start, end }) => ({ start, end }));
  const result: KeptSpan[] = [];
  for (const span of kept) {
    let cursor = span.start;
    for (const section of ordered) {
      if (section.end <= cursor || section.start >= span.end) continue;
      if (section.start > cursor) result.push({ start: cursor, end: section.start });
      const end = Math.min(span.end, section.end);
      result.push({ start: Math.max(cursor, section.start), end, speed: section.speed });
      cursor = end;
      if (cursor >= span.end) break;
    }
    if (cursor < span.end) result.push({ start: cursor, end: span.end });
  }
  return result.filter((span) => span.end - span.start > 1e-6);
}

/** Length of the export's timeline in seconds. */
export function outputLength(spans: readonly KeptSpan[]): number {
  return spans.reduce((sum, span) => sum + (span.end - span.start) / (span.speed ?? 1), 0);
}

/** Speed at raw time t (1 outside every section). */
export function speedAt(sections: readonly SpeedSection[], t: number): number {
  for (const section of sections) if (t >= section.start && t < section.end) return section.speed;
  return 1;
}

export function newSpeedSection(id: string, start: number, takeLength: number): SpeedSection {
  const s = Math.max(0, Math.min(start, Math.max(0, takeLength - 1)));
  return { id, start: s, end: Math.min(takeLength, s + 5), speed: DEFAULT_SPEED };
}
