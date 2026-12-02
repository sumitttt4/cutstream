import { watchAudioContext } from "@/lib/capture/resources";
import { analyzeSession } from "@/lib/detectors/analyze";
import type { CutList } from "@/lib/detectors/cut-merger";
import { EnvelopeBuffer } from "@/lib/detectors/envelope-buffer";
import { ENVELOPE_PROCESSOR, ENVELOPE_WORKLET_SOURCE } from "@/lib/detectors/envelope-worklet";
import { startIdleDiff, type IdleDiffSampler } from "@/lib/detectors/idle-diff";
import { SILENCE_FLOOR_DB } from "@/lib/detectors/silence-gate";
import { HOP_SEC, type DetectedSpan, type DetectorRules } from "@/lib/types";

export const RETAKE_SEC = 5;

export interface LiveSnapshot {
  elapsedSec: number;
  cutList: CutList;
  levelDb: number | null;
  diffPct: number | null;
  manualOpenAt: number | null;
  /** Set while paused: when the pause began (the paused stretch becomes a cut). */
  pausedAt: number | null;
  hasAudio: boolean;
  hasVideo: boolean;
}

export interface LiveDetector {
  readonly hopSec: number;
  readonly hasAudio: boolean;
  readonly hasVideo: boolean;
  elapsedSec: () => number;
  /** X: cut the last five seconds. */
  markRetake: () => void;
  /** M: open a manual cut, or close the open one. Returns whether a cut is now open. */
  toggleManual: () => boolean;
  /** P: pause (open a "paused" cut) or resume (close it). Returns whether paused. */
  togglePause: () => boolean;
  /** `autoCut` false keeps only retake/manual cuts (free plan). */
  snapshot: (rules: DetectorRules, disabledCutIds?: string[], autoCut?: boolean) => LiveSnapshot;
  /** Copies of both envelopes, for persistence. */
  envelopes: () => { audio: Float32Array; motion: Float32Array };
  /** Closed retake/manual spans so far. */
  edits: () => DetectedSpan[];
  /** Freezes the clock, closes any open manual cut, and releases audio + video sampling. */
  stop: () => void;
}

/**
 * Taps a capture stream (without touching what is recorded) and keeps two
 * envelopes on a 50 ms grid: audio dBFS from an AudioWorklet and frame-diff %
 * from a 64×36 sampler. Live hotkey edits are kept as raw spans; every
 * snapshot re-runs the pure gate + merger over the envelopes.
 */
export interface LiveDetectorOptions {
  /** performance.now() of media t = 0 (the recorder start). Defaults to now. */
  origin?: number;
}

export async function startLiveDetector(stream: MediaStream, options: LiveDetectorOptions = {}): Promise<LiveDetector> {
  const hopSec = HOP_SEC;
  const audioEnvelope = new EnvelopeBuffer(SILENCE_FLOOR_DB);
  const motionEnvelope = new EnvelopeBuffer(0);
  const edits: DetectedSpan[] = [];
  const audioTracks = stream.getAudioTracks().filter((track) => track.readyState === "live");
  const videoTrack = stream.getVideoTracks().find((track) => track.readyState === "live") ?? null;

  const startedAt = options.origin ?? performance.now();
  let stoppedAt: number | null = null;
  let manualOpenAt: number | null = null;
  let pausedAt: number | null = null;
  let latestDb: number | null = null;
  let latestDiff: number | null = null;

  const elapsedSec = () => ((stoppedAt ?? performance.now()) - startedAt) / 1000;

  const audioTap = audioTracks.length
    ? await startAudioTap(audioTracks, hopSec, startedAt, (hop, db) => {
        audioEnvelope.set(hop, db);
        latestDb = db;
      })
    : null;

  let sampler: IdleDiffSampler | null = null;
  if (videoTrack) {
    sampler = startIdleDiff(videoTrack, (diffPct) => {
      latestDiff = diffPct;
      // A sample describes the change since the previous one, so it covers
      // every hop from where the envelope stopped up to now.
      motionEnvelope.setRange(motionEnvelope.length, Math.ceil(elapsedSec() / hopSec), diffPct);
    });
  }

  const hasAudio = audioTap !== null;
  const hasVideo = videoTrack !== null;

  return {
    hopSec,
    hasAudio,
    hasVideo,
    elapsedSec,
    markRetake() {
      const now = elapsedSec();
      if (now <= 0) return;
      edits.push({ start: Math.max(0, now - RETAKE_SEC), end: now, reason: "retake" });
    },
    toggleManual() {
      const now = elapsedSec();
      if (manualOpenAt === null) {
        manualOpenAt = now;
        return true;
      }
      if (now > manualOpenAt) edits.push({ start: manualOpenAt, end: now, reason: "manual" });
      manualOpenAt = null;
      return false;
    },
    togglePause() {
      const now = elapsedSec();
      if (pausedAt === null) {
        pausedAt = now;
        return true;
      }
      if (now > pausedAt) edits.push({ start: pausedAt, end: now, reason: "paused" });
      pausedAt = null;
      return false;
    },
    snapshot(rules, disabledCutIds = [], autoCut = true) {
      const now = elapsedSec();
      const open: DetectedSpan[] = [];
      if (manualOpenAt !== null && now > manualOpenAt) open.push({ start: manualOpenAt, end: now, reason: "manual" });
      if (pausedAt !== null && now > pausedAt) open.push({ start: pausedAt, end: now, reason: "paused" });
      const cutList = analyzeSession(
        {
          audioEnvelope: audioEnvelope.view(),
          motionEnvelope: motionEnvelope.view(),
          hopSec,
          hasAudio,
          rawDurationSec: now,
        },
        { rules, manualCuts: [...edits, ...open], disabledCutIds, autoCut },
      );
      return {
        elapsedSec: now,
        cutList,
        levelDb: latestDb,
        diffPct: latestDiff,
        manualOpenAt,
        pausedAt,
        hasAudio,
        hasVideo,
      };
    },
    envelopes() {
      return { audio: audioEnvelope.view().slice(), motion: motionEnvelope.view().slice() };
    },
    edits() {
      return edits.map((span) => ({ ...span }));
    },
    stop() {
      if (stoppedAt !== null) return;
      stoppedAt = performance.now();
      const end = elapsedSec();
      if (manualOpenAt !== null && end > manualOpenAt) {
        edits.push({ start: manualOpenAt, end, reason: "manual" });
      }
      manualOpenAt = null;
      if (pausedAt !== null && end > pausedAt) edits.push({ start: pausedAt, end, reason: "paused" });
      pausedAt = null;
      sampler?.stop();
      audioTap?.stop();
    },
  };
}

interface AudioTap {
  stop: () => void;
}

async function startAudioTap(
  tracks: MediaStreamTrack[],
  hopSec: number,
  origin: number,
  onHop: (hop: number, db: number) => void,
): Promise<AudioTap | null> {
  const audio = new AudioContext();
  watchAudioContext(audio);
  void audio.resume();

  const sources = tracks.map((track) => audio.createMediaStreamSource(new MediaStream([track])));
  // A silent sink keeps the graph pulled without playing anything.
  const sink = audio.createGain();
  sink.gain.value = 0;
  sink.connect(audio.destination);

  const close = () => {
    for (const source of sources) source.disconnect();
    sink.disconnect();
    void audio.close();
  };

  try {
    if (!audio.audioWorklet) throw new Error("AudioWorklet unavailable");
    const url = URL.createObjectURL(new Blob([ENVELOPE_WORKLET_SOURCE], { type: "text/javascript" }));
    try {
      await audio.audioWorklet.addModule(url);
    } finally {
      URL.revokeObjectURL(url);
    }

    const node = new AudioWorkletNode(audio, ENVELOPE_PROCESSOR, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCountMode: "max",
      processorOptions: { hopSec },
    });
    // The worklet counts hops from its own start; shift them onto the media clock.
    const hopOffset = Math.max(0, Math.round((performance.now() - origin) / 1000 / hopSec));
    node.port.onmessage = (event: MessageEvent<{ hop: number; db: number }>) => {
      onHop(event.data.hop + hopOffset, event.data.db);
    };
    for (const source of sources) source.connect(node);
    node.connect(sink);

    return {
      stop() {
        node.port.postMessage("stop");
        node.port.onmessage = null;
        node.disconnect();
        close();
      },
    };
  } catch {
    return startAnalyserFallback(audio, sources, sink, hopSec, origin, onHop, close);
  }
}

/** Main-thread fallback for browsers without AudioWorklet. No high-pass. */
function startAnalyserFallback(
  audio: AudioContext,
  sources: MediaStreamAudioSourceNode[],
  sink: GainNode,
  hopSec: number,
  origin: number,
  onHop: (hop: number, db: number) => void,
  close: () => void,
): AudioTap {
  const analyser = audio.createAnalyser();
  analyser.fftSize = 2048;
  for (const source of sources) source.connect(analyser);
  analyser.connect(sink);
  const samples = new Float32Array(analyser.fftSize);
  const timer = window.setInterval(() => {
    analyser.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const value of samples) sum += value * value;
    const meanSquare = sum / samples.length;
    const db = meanSquare > 1e-12 ? Math.max(-120, 10 * Math.log10(meanSquare)) : -120;
    onHop(Math.floor((performance.now() - origin) / 1000 / hopSec), db);
  }, hopSec * 1000);

  return {
    stop() {
      window.clearInterval(timer);
      analyser.disconnect();
      close();
    },
  };
}
