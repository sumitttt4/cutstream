import type { FrameEdits } from "@/lib/edit/regions";
import type { CaptionSettings, Transcript } from "@/lib/captions/captions";
import type { CameraLayout } from "@/lib/camera/bubble";
import type { PointerTrack, RawPointerEvent } from "@/lib/zoom/pointer-track";
import type { ZoomSettings } from "@/lib/zoom/zoom-planner";
export type StudioPhase = "idle" | "recording" | "review" | "exporting";
export type CaptureSource = "screen" | "demo";
export type CutReason = "silence" | "idle" | "retake" | "manual" | "paused";

export interface DetectorRules {
  silenceEnabled: boolean;
  idleEnabled: boolean;
  thresholdDb: number;
  hysteresisDb: number;
  minSilenceSec: number;
  minSoundSec: number;
  paddingSec: number;
  idleDiffPct: number;
}

export const DEFAULT_RULES: DetectorRules = {
  silenceEnabled: true,
  idleEnabled: true,
  thresholdDb: -38,
  hysteresisDb: 4,
  minSilenceSec: 0.5,
  minSoundSec: 0.1,
  paddingSec: 0.12,
  // Mean absolute RGB delta % at 64×36 per 250 ms. Measured on the demo:
  // typing reads 0.01–0.04 %, a frozen screen 0.00 %. 1.5 % would only see scrolls.
  idleDiffPct: 0.01,
};

/** Envelope hop shared by the audio and motion envelopes (50 ms = 20 Hz). */
export const HOP_SEC = 0.05;

/** A raw span from a detector or a live hotkey, before merging. */
export interface DetectedSpan {
  start: number;
  end: number;
  reason: CutReason;
}

export interface CutSpan {
  id: string;
  start: number;
  end: number;
  reason: CutReason;
  active: boolean;
  /** True when the user dragged an edge; start/end are the trimmed bounds. */
  trimmed?: boolean;
}

/** User-dragged bounds for one cut, keyed by the cut's id. */
export interface CutTrim {
  start: number;
  end: number;
}

export interface KeptSpan {
  start: number;
  end: number;
  /** Playback speed in the output (speed sections); absent = 1. */
  speed?: number;
}

export interface SessionManifest {
  version: 1;
  id: string;
  createdAt: string;
  updatedAt: string;
  source: CaptureSource;
  mimeType: string;
  hopSec: number;
  rawDurationSec: number;
  /** False until Stop completes; an unfinalized session on load is a crash to recover. */
  finalized: boolean;
  chunkCount: number;
  hasAudio: boolean;
  hasVideo: boolean;
  rules: DetectorRules;
  /** Retake (X), live manual (M) and review "Cut here" (S) spans, in raw seconds. */
  manualCuts: DetectedSpan[];
  disabledCutIds: string[];
  /** Edge trims by cut id. Optional so older manifests still load. */
  trims?: Record<string, CutTrim>;
  /** Pointer data from the browser extension (tab recordings only). */
  pointer?: PointerTrack;
  /** Auto-zoom choices for this take. */
  zoom?: ZoomSettings;
  /** Word-timed speech, made on this device (or scripted for the demo). */
  transcript?: Transcript;
  /** Caption choices: on/off, style, position and edited cue text. */
  captions?: CaptionSettings;
  /** The separate webcam recording, when the camera was on. */
  camera?: CameraTrackInfo;
  /** Where and how the webcam bubble is drawn. */
  cameraLayout?: CameraLayout;
  /** Crop and blurred areas. */
  frameEdits?: FrameEdits;
}

/** Everything needed to open a session in review: media plus the saved envelopes. */
export interface CameraTrackInfo {
  /** Seconds into the take when the camera recording started. */
  offsetSec: number;
  mimeType: string;
  width: number;
  height: number;
}

export interface SessionData {
  manifest: SessionManifest;
  media: Blob;
  /** The webcam recording, if any (separate file; the screen media is untouched). */
  camera?: Blob | null;
  audioEnvelope: Float32Array;
  motionEnvelope: Float32Array;
}

export interface ActiveCapture {
  source: CaptureSource;
  stream: MediaStream;
  warning: string | null;
  stop: () => void;
  /** Pointer events captured alongside (the demo's synthetic ones). */
  pointerEvents?: () => { events: RawPointerEvent[]; viewport: { width: number; height: number } } | null;
  /** Scripted words the demo "spoke", with wall-clock times (epoch ms). */
  spokenWords?: () => Array<{ at: number; duration: number; text: string }>;
}
