import { describe, expect, it } from "vitest";
import { detectSilence, gateAudio } from "@/lib/detectors/silence-gate";
import { DEFAULT_RULES, type DetectorRules } from "@/lib/types";

const HOP = 0.05;
const LOUD = -20;
const QUIET = -60;

/** Builds an envelope from [seconds, dB] segments. */
function env(...segments: Array<[number, number]>): number[] {
  const out: number[] = [];
  for (const [sec, value] of segments) {
    for (let i = 0; i < Math.round(sec / HOP); i += 1) out.push(value);
  }
  return out;
}

const MOVING = 5;
const FROZEN = 0;
const rules = (overrides: Partial<DetectorRules> = {}): DetectorRules => ({
  ...DEFAULT_RULES,
  idleDiffPct: 0.5,
  ...overrides,
});

describe("gateAudio hysteresis", () => {
  it("does not chatter when the level hovers just under the threshold", () => {
    // Opens at -38; closes only below -42. Dips to -40 must stay open.
    const levels = [-60, -30, -40, -39, -41, -40, -30, -43, -60];
    const quiet = gateAudio(levels, rules());
    expect(quiet).toEqual([true, false, false, false, false, false, false, true, true]);
  });

  it("does not open on levels between the close and open thresholds", () => {
    const quiet = gateAudio([-41, -39, -40, -38.5], rules());
    expect(quiet.every(Boolean)).toBe(true);
  });

  it("treats non-finite hops as silence", () => {
    expect(gateAudio([Number.NEGATIVE_INFINITY, Number.NaN], rules())).toEqual([true, true]);
  });
});

describe("detectSilence", () => {
  it("flags silence >= minSilenceSec and pads edges that touch speech", () => {
    const audio = env([1, LOUD], [1, QUIET], [1, LOUD]);
    const motion = env([3, MOVING]);
    expect(detectSilence(audio, motion, rules(), { hopSec: HOP })).toEqual([
      { start: 1.12, end: 1.88, reason: "silence" },
    ]);
  });

  it("ignores quiet stretches shorter than minSilenceSec", () => {
    const audio = env([1, LOUD], [0.4, QUIET], [1, LOUD]);
    expect(detectSilence(audio, env([2.4, MOVING]), rules(), { hopSec: HOP })).toEqual([]);
  });

  it("folds micro-clicks shorter than minSoundSec into the surrounding silence", () => {
    const audio = env([1, LOUD], [0.5, QUIET], [0.05, LOUD], [0.5, QUIET], [1, LOUD]);
    const spans = detectSilence(audio, env([3.05, MOVING]), rules(), { hopSec: HOP });
    expect(spans).toHaveLength(1);
    expect(spans[0]?.start).toBeCloseTo(1.12);
    expect(spans[0]?.end).toBeCloseTo(2.05 - 0.12);
  });

  it("keeps sounds at least minSoundSec long", () => {
    const audio = env([1, LOUD], [0.6, QUIET], [0.15, LOUD], [0.6, QUIET], [1, LOUD]);
    expect(detectSilence(audio, env([3.35, MOVING]), rules(), { hopSec: HOP })).toHaveLength(2);
  });

  it("does not pad the recording's outer edges", () => {
    const audio = env([1, QUIET], [1, LOUD], [1, QUIET]);
    const spans = detectSilence(audio, env([3, MOVING]), rules(), { hopSec: HOP });
    expect(spans).toEqual([
      { start: 0, end: 0.88, reason: "silence" },
      { start: 2.12, end: 3, reason: "silence" },
    ]);
  });

  it("classifies silent stretches with a frozen screen as idle", () => {
    const audio = env([1, LOUD], [1, QUIET], [1, LOUD], [1, QUIET], [1, LOUD]);
    const motion = env([2, FROZEN], [2, MOVING], [1, FROZEN]);
    const reasons = detectSilence(audio, motion, rules(), { hopSec: HOP }).map((s) => s.reason);
    expect(reasons).toEqual(["idle", "silence"]);
  });

  it("splits a stretch that runs from a typing pause into a frozen screen", () => {
    // Speech, then 1 s quiet with typing, then 2 s quiet + frozen, then speech.
    const audio = env([1, LOUD], [3, QUIET], [1, LOUD]);
    const motion = env([2, MOVING], [2, FROZEN], [1, MOVING]);
    expect(detectSilence(audio, motion, rules(), { hopSec: HOP })).toEqual([
      { start: 1.12, end: 2, reason: "silence" },
      { start: 2, end: 3.88, reason: "idle" },
    ]);
  });

  it("folds a padding sliver into its neighbour instead of labelling it", () => {
    // Frozen until 0.1 s before speech: padding (0.12 s) would leave a 0.0x s silence piece.
    const audio = env([1, LOUD], [2, QUIET], [1, LOUD]);
    const motion = env([2.9, FROZEN], [1.1, MOVING]);
    expect(detectSilence(audio, motion, rules(), { hopSec: HOP })).toEqual([
      { start: 1.12, end: 2.88, reason: "idle" },
    ]);
  });

  it("does not split off frozen blips shorter than minSilenceSec", () => {
    const audio = env([1, LOUD], [2, QUIET], [1, LOUD]);
    const motion = env([1.5, MOVING], [0.3, FROZEN], [2.2, MOVING]);
    const spans = detectSilence(audio, motion, rules(), { hopSec: HOP });
    expect(spans.map((s) => s.reason)).toEqual(["silence"]);
  });

  it("with idle disabled, a frozen silent stretch is still cut as silence", () => {
    const audio = env([1, LOUD], [1, QUIET], [1, LOUD]);
    const motion = env([3, FROZEN]);
    const spans = detectSilence(audio, motion, rules({ idleEnabled: false }), { hopSec: HOP });
    expect(spans).toEqual([{ start: 1.12, end: 1.88, reason: "silence" }]);
  });

  it("drops reasons whose rule is disabled", () => {
    const audio = env([1, LOUD], [1, QUIET], [1, LOUD], [1, QUIET], [1, LOUD]);
    const motion = env([2, FROZEN], [2, MOVING], [1, FROZEN]);
    const onlyIdle = detectSilence(audio, motion, rules({ silenceEnabled: false }), { hopSec: HOP });
    expect(onlyIdle.map((s) => s.reason)).toEqual(["idle"]);
    const none = detectSilence(
      audio,
      motion,
      rules({ silenceEnabled: false, idleEnabled: false }),
      { hopSec: HOP },
    );
    expect(none).toEqual([]);
  });

  it("treats an empty motion envelope as moving, never idle", () => {
    const audio = env([1, LOUD], [1, QUIET], [1, LOUD]);
    const spans = detectSilence(audio, [], rules(), { hopSec: HOP });
    expect(spans.map((s) => s.reason)).toEqual(["silence"]);
  });

  it("without audio, cuts only frozen stretches", () => {
    const motion = env([1, MOVING], [1, FROZEN], [1, MOVING]);
    expect(detectSilence([], motion, rules(), { hopSec: HOP, hasAudio: false })).toEqual([
      { start: 1.12, end: 1.88, reason: "idle" },
    ]);
  });

  it("is deterministic and accepts Float32Array input", () => {
    const audio = Float32Array.from(env([1, LOUD], [1, QUIET], [1, LOUD]));
    const motion = Float32Array.from(env([3, MOVING]));
    const a = detectSilence(audio, motion, rules(), { hopSec: HOP });
    const b = detectSilence(audio, motion, rules(), { hopSec: HOP });
    expect(a).toEqual(b);
    expect(a).toHaveLength(1);
  });
});
