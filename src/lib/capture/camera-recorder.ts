/**
 * Records the webcam as its own file alongside the screen take, so the screen
 * media is never altered and the bubble stays editable until export.
 */

import { watchTrack, releaseTrack } from "@/lib/capture/resources";

export interface CameraRecorder {
  stream: MediaStream;
  /** performance.now() when the camera recording started. */
  startedAt: number;
  width: number;
  height: number;
  mimeType: string;
  extension: string;
  /** Pauses and resumes in step with the screen recorder. */
  pause: () => void;
  resume: () => void;
  /** Stops recording and releases the camera; resolves with the camera video. */
  stop: () => Promise<Blob>;
}

const MIME_CANDIDATES = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm", "video/mp4"];

export async function startCameraRecorder(): Promise<CameraRecorder> {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30, max: 30 }, facingMode: "user" },
    audio: false,
  });
  const track = stream.getVideoTracks()[0];
  if (!track) throw new Error("The camera gave no video.");
  watchTrack(track);
  const settings = track.getSettings();
  const mimeType = MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
  const recorder = new MediaRecorder(stream, { mimeType: mimeType || undefined, videoBitsPerSecond: 2_500_000 });
  const parts: Blob[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size) parts.push(event.data);
  });
  recorder.start(1000);
  const startedAt = performance.now();
  const type = recorder.mimeType || mimeType || "video/webm";
  return {
    stream,
    startedAt,
    width: settings.width ?? 1280,
    height: settings.height ?? 720,
    mimeType: type,
    extension: type.includes("mp4") ? "mp4" : "webm",
    pause: () => {
      if (recorder.state === "recording") recorder.pause();
    },
    resume: () => {
      if (recorder.state === "paused") recorder.resume();
    },
    stop: () =>
      new Promise<Blob>((resolve) => {
        const finish = () => {
          releaseTrack(track);
          track.stop();
          resolve(new Blob(parts, { type }));
        };
        if (recorder.state === "inactive") return finish();
        recorder.addEventListener("stop", finish, { once: true });
        recorder.stop();
      }),
  };
}
