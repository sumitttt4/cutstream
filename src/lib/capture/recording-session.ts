import { startChunkRecorder, type ChunkRecorder } from "@/lib/capture/chunk-recorder";
import { MediaClock } from "@/lib/capture/media-clock";
import { startLiveDetector, type LiveDetector, type LiveSnapshot } from "@/lib/detectors/live-detector";
import { openSessionWriter, pruneSessions, type SessionWriter } from "@/lib/storage/opfs-store";
import type { ActiveCapture, DetectorRules, SessionData, SessionManifest } from "@/lib/types";

const FLUSH_MS = 2000;
const KEEP_SESSIONS = 3;

export interface RecordingSession {
  readonly id: string;
  /** False when OPFS is unavailable and the take lives in memory only. */
  readonly persistent: boolean;
  /** Wall-clock epoch ms of media t = 0, to align events from other tabs. */
  readonly mediaEpochMs: number;
  /** The take's clock with pauses removed: maps wall-clock events onto the media. */
  readonly clock: MediaClock;
  snapshot: (rules: DetectorRules) => LiveSnapshot;
  markRetake: () => void;
  toggleManual: () => void;
  /** Pause or resume recording. Nothing is captured while paused. Returns whether paused. */
  togglePause: () => boolean;
  /** Stops capture-side work, writes the final manifest, and returns the take. */
  finish: (rules: DetectorRules) => Promise<SessionData>;
  /** Stops everything without finalizing. What is on disk stays recoverable. */
  abort: () => void;
}

/**
 * One take: the raw recorder (untouched media, chunked to OPFS) plus the live
 * detector on the same clock, with envelopes + manifest flushed every 2 s.
 */
export async function startRecordingSession(capture: ActiveCapture, rules: DetectorRules): Promise<RecordingSession> {
  const id = createId();
  await pruneSessions(KEEP_SESSIONS - 1).catch(() => undefined);
  const writer = await openSessionWriter(id);

  const recorder = await startChunkRecorder(capture.stream, writer);
  const clock = new MediaClock(recorder.startedAt);
  let detector: LiveDetector;
  try {
    detector = await startLiveDetector(capture.stream, { clock });
  } catch (error) {
    await recorder.stop().catch(() => undefined);
    throw error;
  }

  const createdAt = new Date().toISOString();
  const manifestFor = (currentRules: DetectorRules, finalized: boolean): SessionManifest => ({
    version: 1,
    id,
    createdAt,
    updatedAt: new Date().toISOString(),
    source: capture.source,
    mimeType: recorder.mimeType,
    hopSec: detector.hopSec,
    rawDurationSec: detector.elapsedSec(),
    finalized,
    chunkCount: recorder.chunkCount(),
    hasAudio: detector.hasAudio,
    hasVideo: detector.hasVideo,
    rules: currentRules,
    manualCuts: detector.edits(),
    disabledCutIds: [],
  });

  let latestRules = rules;
  let flushing: Promise<void> = Promise.resolve();
  const flush = (finalized: boolean) => {
    if (!writer) return Promise.resolve();
    flushing = flushing.then(() => persist(writer, detector, manifestFor(latestRules, finalized)));
    return flushing;
  };

  void flush(false);
  const timer = window.setInterval(() => void flush(false), FLUSH_MS);
  let done = false;

  return {
    id,
    persistent: writer !== null && recorder.persisted(),
    mediaEpochMs: performance.timeOrigin + recorder.startedAt,
    clock,
    snapshot(currentRules) {
      latestRules = currentRules;
      return detector.snapshot(currentRules);
    },
    markRetake: () => detector.markRetake(),
    toggleManual: () => {
      detector.toggleManual();
    },
    togglePause: () => {
      if (done) return clock.paused;
      if (clock.paused) {
        recorder.resume();
        clock.resume(performance.now());
      } else {
        recorder.pause();
        clock.pause(performance.now());
      }
      return clock.paused;
    },
    async finish(currentRules) {
      latestRules = currentRules;
      done = true;
      window.clearInterval(timer);
      detector.stop();
      const media = await stopRecorder(recorder);
      await flush(true).catch(() => undefined);
      const envelopes = detector.envelopes();
      return {
        manifest: { ...manifestFor(currentRules, true), chunkCount: recorder.chunkCount() },
        media,
        audioEnvelope: envelopes.audio,
        motionEnvelope: envelopes.motion,
      };
    },
    abort() {
      if (done) return;
      done = true;
      window.clearInterval(timer);
      detector.stop();
      void flush(false)
        .catch(() => undefined)
        .then(() => recorder.stop())
        .catch(() => undefined);
    },
  };
}

async function persist(writer: SessionWriter, detector: LiveDetector, manifest: SessionManifest) {
  const { audio, motion } = detector.envelopes();
  try {
    await writer.writeEnvelopes(audio, motion);
    await writer.writeManifest(manifest);
  } catch {
    // A failed flush is retried on the next tick; the media chunks are separate.
  }
}

async function stopRecorder(recorder: ChunkRecorder): Promise<Blob> {
  return recorder.stop();
}

function createId(): string {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${stamp}-${random}`;
}
