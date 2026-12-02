import type { DetectedSpan, DetectorRules } from "@/lib/types";

export interface GateOptions {
  /** Seconds per envelope hop. Both envelopes share this grid. */
  hopSec: number;
  /**
   * False when the capture has no audio track. Silence cannot be measured then,
   * so frozen-screen stretches alone become idle candidates.
   */
  hasAudio?: boolean;
}

/** Floor used for missing or non-finite audio hops. */
export const SILENCE_FLOOR_DB = -120;

/**
 * Pure detector: audio dBFS envelope + motion-diff envelope -> silence / idle spans.
 *
 * 1. Hysteresis gate: opens at `thresholdDb`, closes below `thresholdDb - hysteresisDb`.
 * 2. Loud runs shorter than `minSoundSec` (clicks, taps) fold back into silence.
 * 3. Quiet runs of at least `minSilenceSec` become candidates.
 * 4. Inside a candidate, frozen sub-runs (motion <= `idleDiffPct`) of at least
 *    `minSilenceSec` are `idle`; the rest is `silence`. Splitting (rather than
 *    averaging the whole stretch) keeps a typing pause that runs into a frozen
 *    screen from being mislabelled. With idle off, the whole stretch is silence.
 * 5. Each candidate shrinks by `paddingSec` on edges that touch sound; the
 *    internal idle/silence boundary is not padded.
 * 6. Pieces whose reason is disabled in `rules` are dropped.
 */
export function detectSilence(
  audioEnvelope: ArrayLike<number>,
  motionEnvelope: ArrayLike<number>,
  rules: DetectorRules,
  options: GateOptions,
): DetectedSpan[] {
  const { hopSec } = options;
  const hasAudio = options.hasAudio ?? true;
  if (!(hopSec > 0)) return [];
  if (!rules.silenceEnabled && !rules.idleEnabled) return [];

  const length = hasAudio ? audioEnvelope.length : motionEnvelope.length;
  if (length === 0) return [];

  const quiet = hasAudio
    ? gateAudio(audioEnvelope, rules)
    : frozenMask(motionEnvelope, length, rules.idleDiffPct);

  foldShortRuns(quiet, Math.round(rules.minSoundSec / hopSec));

  const durationSec = length * hopSec;
  const minHops = Math.max(1, Math.round(rules.minSilenceSec / hopSec));
  const spans: DetectedSpan[] = [];

  for (const [from, to] of runs(quiet, true)) {
    if (to - from < minHops) continue;

    const start = from === 0 ? from * hopSec : from * hopSec + rules.paddingSec;
    const end = to === length ? to * hopSec : to * hopSec - rules.paddingSec;
    if (end - start <= 1e-9) continue;

    const pieces: DetectedSpan[] = [];
    for (const piece of classify(motionEnvelope, from, to, minHops, rules, hasAudio)) {
      const pieceStart = Math.max(start, piece.from * hopSec);
      const pieceEnd = Math.min(end, piece.to * hopSec, durationSec);
      if (pieceEnd - pieceStart <= 1e-9) continue;
      pieces.push({ start: pieceStart, end: pieceEnd, reason: piece.reason });
    }
    for (const piece of absorbSlivers(pieces, rules.minSoundSec)) {
      spans.push({ start: round(piece.start), end: round(piece.end), reason: piece.reason });
    }
  }

  return spans;
}

/**
 * Pieces shorter than `minSec` that touch a neighbour join it, so padding never
 * leaves a few-frame sliver with its own label.
 */
function absorbSlivers(pieces: DetectedSpan[], minSec: number): DetectedSpan[] {
  const out: DetectedSpan[] = [];
  for (const piece of pieces) {
    const previous = out[out.length - 1];
    const touches = previous !== undefined && piece.start - previous.end <= 1e-9;
    if (previous && touches && piece.end - piece.start < minSec) {
      previous.end = piece.end;
    } else if (previous && touches && previous.end - previous.start < minSec) {
      previous.end = piece.end;
      previous.reason = piece.reason;
    } else {
      out.push({ ...piece });
    }
  }
  return out;
}

interface Piece {
  from: number;
  to: number;
  reason: "silence" | "idle";
}

/** Splits a quiet stretch [from, to) into idle and silence pieces, honouring the rules. */
function classify(
  motionEnvelope: ArrayLike<number>,
  from: number,
  to: number,
  minHops: number,
  rules: DetectorRules,
  hasAudio: boolean,
): Piece[] {
  // Without audio, the quiet mask already is the frozen mask.
  if (!hasAudio) return rules.idleEnabled ? [{ from, to, reason: "idle" }] : [];
  if (!rules.idleEnabled) return rules.silenceEnabled ? [{ from, to, reason: "silence" }] : [];

  const frozen: boolean[] = [];
  for (let index = from; index < to; index += 1) {
    frozen.push(motionAt(motionEnvelope, index) <= rules.idleDiffPct);
  }

  const pieces: Piece[] = [];
  let cursor = from;
  for (const [a, b] of runs(frozen, true)) {
    if (b - a < minHops) continue;
    if (rules.silenceEnabled && from + a > cursor) {
      pieces.push({ from: cursor, to: from + a, reason: "silence" });
    }
    pieces.push({ from: from + a, to: from + b, reason: "idle" });
    cursor = from + b;
  }
  if (rules.silenceEnabled && cursor < to) pieces.push({ from: cursor, to, reason: "silence" });
  return pieces;
}

/** Hysteresis gate. Returns `true` for hops judged quiet. */
export function gateAudio(audioEnvelope: ArrayLike<number>, rules: DetectorRules): boolean[] {
  const openAt = rules.thresholdDb;
  const closeBelow = rules.thresholdDb - Math.max(0, rules.hysteresisDb);
  const quiet = new Array<boolean>(audioEnvelope.length);
  let open = false;

  for (let index = 0; index < audioEnvelope.length; index += 1) {
    const raw = audioEnvelope[index];
    const db = typeof raw === "number" && Number.isFinite(raw) ? raw : SILENCE_FLOOR_DB;
    if (open) {
      if (db < closeBelow) open = false;
    } else if (db >= openAt) {
      open = true;
    }
    quiet[index] = !open;
  }

  return quiet;
}

function frozenMask(
  motionEnvelope: ArrayLike<number>,
  length: number,
  idleDiffPct: number,
): boolean[] {
  const frozen = new Array<boolean>(length);
  for (let index = 0; index < length; index += 1) {
    frozen[index] = motionAt(motionEnvelope, index) <= idleDiffPct;
  }
  return frozen;
}

/** Turns loud runs shorter than `minHops` into quiet hops, in place. */
function foldShortRuns(quiet: boolean[], minHops: number): void {
  if (minHops <= 1) return;
  for (const [from, to] of runs(quiet, false)) {
    if (to - from >= minHops) continue;
    for (let index = from; index < to; index += 1) quiet[index] = true;
  }
}

/** Half-open [from, to) runs where `mask[i] === value`. */
function runs(mask: readonly boolean[], value: boolean): Array<[number, number]> {
  const result: Array<[number, number]> = [];
  let from = -1;
  for (let index = 0; index <= mask.length; index += 1) {
    const hit = index < mask.length && mask[index] === value;
    if (hit && from < 0) from = index;
    if (!hit && from >= 0) {
      result.push([from, index]);
      from = -1;
    }
  }
  return result;
}

/**
 * Motion for a hop. Hops past the end of the envelope reuse its last value;
 * an empty envelope means "unknown", which never counts as idle.
 */
function motionAt(motionEnvelope: ArrayLike<number>, index: number): number {
  if (motionEnvelope.length === 0) return Number.POSITIVE_INFINITY;
  const clamped = Math.min(index, motionEnvelope.length - 1);
  const value = motionEnvelope[clamped];
  return typeof value === "number" && Number.isFinite(value) ? value : Number.POSITIVE_INFINITY;
}

function round(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}
