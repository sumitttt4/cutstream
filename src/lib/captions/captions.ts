/**
 * Captions: words with raw-time stamps become caption cues on the edited
 * timeline. Pure and tested; transcription, drawing and UI live elsewhere.
 *
 * Words inside cuts are dropped, a cue never spans a cut, and subtitle files
 * are timed on the final (edited) timeline so they match the exported video.
 */

import { rawToFinal } from "@/lib/timeline/skip";
import type { KeptSpan } from "@/lib/types";

export interface CaptionWord {
  /** Raw seconds. */
  start: number;
  end: number;
  text: string;
}

export interface Transcript {
  version: 1;
  /** "whisper-base" for on-device transcription, "script" for the demo. */
  model: string;
  language: string | null;
  words: CaptionWord[];
}

export type CaptionStyle = "clean" | "bold" | "minimal";
export type CaptionPosition = "bottom" | "top";

export interface CaptionSettings {
  /** Burn captions into the exported video (and show them in the preview). */
  enabled: boolean;
  style: CaptionStyle;
  position: CaptionPosition;
  /** Text the user typed over a cue, by cue id. */
  edits: Record<string, string>;
}

export const DEFAULT_CAPTIONS: CaptionSettings = { enabled: true, style: "clean", position: "bottom", edits: {} };

export const CAPTION_STYLES: Array<{ id: CaptionStyle; label: string }> = [
  { id: "clean", label: "Clean" },
  { id: "bold", label: "Bold" },
  { id: "minimal", label: "Minimal" },
];

export interface CaptionCue {
  id: string;
  /** Raw seconds. */
  start: number;
  end: number;
  text: string;
}

export interface CueOptions {
  maxChars: number;
  maxSeconds: number;
  /** A pause longer than this starts a new cue. */
  breakGap: number;
}

export const DEFAULT_CUE_OPTIONS: CueOptions = { maxChars: 42, maxSeconds: 4.5, breakGap: 0.7 };

/**
 * The kept span a word belongs to, or -1 when it was cut. Whisper's word times
 * often run into the pause after a word, so a word is kept when enough of it
 * overlaps kept media (not when its midpoint does).
 */
function keptIndex(kept: readonly KeptSpan[], word: CaptionWord): number {
  const length = Math.max(0.01, word.end - word.start);
  let best = -1;
  let bestOverlap = 0;
  for (let i = 0; i < kept.length; i += 1) {
    const overlap = Math.min(word.end, kept[i].end) - Math.max(word.start, kept[i].start);
    if (overlap > bestOverlap) {
      bestOverlap = overlap;
      best = i;
    }
  }
  return bestOverlap >= Math.min(0.12, length * 0.4) ? best : -1;
}

/** Groups words into short, readable cues, skipping words that were cut. */
export function buildCues(
  words: readonly CaptionWord[],
  kept: readonly KeptSpan[],
  edits: Readonly<Record<string, string>> = {},
  options: CueOptions = DEFAULT_CUE_OPTIONS,
): CaptionCue[] {
  const cues: CaptionCue[] = [];
  let current: { words: CaptionWord[]; span: number } | null = null;

  const flush = () => {
    if (!current || current.words.length === 0) return;
    const first = current.words[0];
    const last = current.words[current.words.length - 1];
    const span = kept[current.span];
    const start = Math.max(first.start, span.start);
    const end = Math.min(Math.max(last.end, start + 0.3), span.end);
    const id = `cue:${Math.round(start * 100)}`;
    const text = joinWords(current.words.map((word) => word.text));
    cues.push({ id, start, end, text: edits[id] ?? text });
    current = null;
  };

  for (const word of words) {
    const text = word.text.trim();
    if (!text) continue;
    const span = keptIndex(kept, word);
    if (span < 0) {
      flush();
      continue;
    }
    if (current) {
      const last = current.words[current.words.length - 1];
      const candidate = joinWords([...current.words.map((w) => w.text), text]);
      const tooLong = candidate.length > options.maxChars;
      const tooSlow = word.end - current.words[0].start > options.maxSeconds;
      const paused = word.start - last.end > options.breakGap;
      const sentenceEnded = /[.!?]$/.test(last.text.trim()) && candidate.length > options.maxChars * 0.5;
      if (span !== current.span || tooLong || tooSlow || paused || sentenceEnded) flush();
    }
    if (!current) current = { words: [], span };
    current.words.push({ ...word, text });
  }
  flush();
  return cues;
}

/** Whisper emits words with their leading space; join so punctuation hugs its word. */
export function joinWords(words: readonly string[]): string {
  return words
    .map((word) => word.trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+([,.!?;:%)\]])/g, "$1")
    .replace(/([(\[])\s+/g, "$1");
}

export function cueAt(cues: readonly CaptionCue[], t: number): CaptionCue | null {
  for (const cue of cues) {
    if (t < cue.start) return null;
    if (t < cue.end) return cue;
  }
  return null;
}

function stamp(seconds: number, separator: "," | "."): string {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  const rest = ms % 1000;
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(rest, 3)}`;
}

/** Cue times on the exported (final) timeline. */
function finalTimes(cue: CaptionCue, kept: readonly KeptSpan[]): { start: number; end: number } {
  return { start: rawToFinal(kept, cue.start), end: rawToFinal(kept, cue.end) };
}

export function toSrt(cues: readonly CaptionCue[], kept: readonly KeptSpan[]): string {
  return cues
    .map((cue, index) => {
      const { start, end } = finalTimes(cue, kept);
      return `${index + 1}\n${stamp(start, ",")} --> ${stamp(end, ",")}\n${cue.text}\n`;
    })
    .join("\n");
}

export function toVtt(cues: readonly CaptionCue[], kept: readonly KeptSpan[]): string {
  const body = cues
    .map((cue) => {
      const { start, end } = finalTimes(cue, kept);
      return `${stamp(start, ".")} --> ${stamp(end, ".")}\n${cue.text}\n`;
    })
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

/** Plain transcript with [m:ss] marks on the final timeline, one cue per line. */
export function toText(cues: readonly CaptionCue[], kept: readonly KeptSpan[]): string {
  return cues
    .map((cue) => {
      const start = Math.round(rawToFinal(kept, cue.start));
      return `[${Math.floor(start / 60)}:${String(start % 60).padStart(2, "0")}] ${cue.text}`;
    })
    .join("\n");
}

/** Whisper's word chunks ({ text, timestamp: [start, end] }) → caption words. */
export function wordsFromChunks(
  chunks: ReadonlyArray<{ text: string; timestamp: [number | null, number | null] }>,
  durationSec: number,
): CaptionWord[] {
  const words: CaptionWord[] = [];
  for (const chunk of chunks) {
    const text = chunk.text.trim();
    const [start, end] = chunk.timestamp;
    if (!text || start === null) continue;
    const s = Math.max(0, Math.min(durationSec, start));
    const e = Math.max(s + 0.05, Math.min(durationSec, end ?? s + 0.3));
    words.push({ start: s, end: e, text });
  }
  return words;
}
