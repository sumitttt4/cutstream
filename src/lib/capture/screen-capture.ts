import type { ActiveCapture } from "@/lib/types";
import { CaptureError } from "@/lib/capture/errors";
import { watchTrack, releaseTrack } from "@/lib/capture/resources";

export interface ScreenCaptureOptions {
  onScreenShareEnded?: () => void;
  /** Open Chrome's picker on the tab list (the extension can auto-zoom tabs). */
  preferTab?: boolean;
}

export async function startScreenCapture(options: ScreenCaptureOptions = {}): Promise<ActiveCapture> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) {
    throw new CaptureError("Screen capture is not available in this browser.", "unavailable");
  }

  let display: MediaStream | null = null;
  let microphone: MediaStream | null = null;

  try {
    display = await requestDisplay(options.preferTab ?? false);
    const videoTrack = display.getVideoTracks()[0];
    if (!videoTrack) {
      throw new CaptureError("The screen share did not include video.", "failed");
    }

    let warning: string | null = null;
    try {
      microphone = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
        video: false,
      });
    } catch (error) {
      warning = microphoneWarning(error, display.getAudioTracks().length > 0);
    }

    const audioTracks = [...display.getAudioTracks(), ...(microphone?.getAudioTracks() ?? [])];
    for (const track of [videoTrack, ...audioTracks]) watchTrack(track);

    try {
      videoTrack.contentHint = "detail";
    } catch {
      // contentHint is a hint, not a requirement.
    }

    const stream = new MediaStream([videoTrack, ...audioTracks]);
    let stopped = false;

    const stop = () => {
      if (stopped) return;
      stopped = true;
      videoTrack.removeEventListener("ended", onTrackEnded);
      for (const track of [videoTrack, ...audioTracks]) releaseTrack(track);
      stopStream(display);
      stopStream(microphone);
      stopStream(stream);
    };

    const onTrackEnded = () => {
      stop();
      options.onScreenShareEnded?.();
    };

    videoTrack.addEventListener("ended", onTrackEnded);

    return {
      source: "screen",
      stream,
      warning,
      stop,
    };
  } catch (error) {
    stopStream(display);
    stopStream(microphone);
    if (error instanceof CaptureError) throw error;
    throw new CaptureError(screenErrorMessage(error), screenErrorCode(error));
  }
}

async function requestDisplay(preferTab: boolean): Promise<MediaStream> {
  const video: MediaTrackConstraints & { displaySurface?: string } = {
    frameRate: { ideal: 30, max: 30 },
    width: { ideal: 1920 },
    height: { ideal: 1080 },
    ...(preferTab ? { displaySurface: "browser" } : {}),
  };
  // Chrome-only hints: never offer the studio tab itself, let people switch tabs mid-take.
  const hints = preferTab ? { selfBrowserSurface: "exclude", surfaceSwitching: "include" } : {};

  try {
    return await navigator.mediaDevices.getDisplayMedia({ video, audio: true, ...hints } as DisplayMediaStreamOptions);
  } catch (error) {
    if (!shouldRetryWithoutAudio(error)) throw error;
    return navigator.mediaDevices.getDisplayMedia({ video, audio: false, ...hints } as DisplayMediaStreamOptions);
  }
}

function shouldRetryWithoutAudio(error: unknown): boolean {
  return error instanceof DOMException && (error.name === "NotSupportedError" || error.name === "OverconstrainedError");
}

function microphoneWarning(error: unknown, hasSystemAudio: boolean): string {
  const reason =
    error instanceof DOMException && error.name === "NotFoundError"
      ? "No microphone was found."
      : error instanceof DOMException && error.name === "NotAllowedError"
        ? "Microphone permission was denied."
        : "The microphone could not be opened.";
  return hasSystemAudio ? `${reason} Screen audio is still on.` : `${reason} This recording has no microphone.`;
}

function screenErrorMessage(error: unknown): string {
  if (!(error instanceof DOMException)) {
    return error instanceof Error && error.message ? error.message : "Screen capture failed.";
  }

  switch (error.name) {
    case "AbortError":
      return "Screen sharing was dismissed. Choose a screen or window to record.";
    case "NotAllowedError":
      return "Screen sharing permission was denied.";
    case "NotFoundError":
      return "No screen was available to capture.";
    case "NotReadableError":
      return "The screen could not be read. Another app may be using it.";
    case "SecurityError":
      return "Screen capture needs localhost or https.";
    default:
      return error.message || "Screen capture failed.";
  }
}

function screenErrorCode(error: unknown): CaptureError["code"] {
  if (!(error instanceof DOMException)) return "failed";
  switch (error.name) {
    case "AbortError":
      return "dismissed";
    case "NotAllowedError":
      return "denied";
    case "NotFoundError":
    case "NotSupportedError":
    case "SecurityError":
      return "unavailable";
    default:
      return "failed";
  }
}

function stopStream(stream: MediaStream | null): void {
  stream?.getTracks().forEach((track) => {
    releaseTrack(track);
    track.stop();
  });
}
