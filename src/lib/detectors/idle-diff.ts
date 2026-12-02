export const DIFF_WIDTH = 64;
export const DIFF_HEIGHT = 36;
export const DIFF_INTERVAL_MS = 250;

/**
 * Mean absolute RGB delta between two RGBA frames, as a percentage of full scale.
 * Pure, so it can be tested without a DOM.
 */
export function frameDiffPct(previous: ArrayLike<number>, next: ArrayLike<number>): number {
  const length = Math.min(previous.length, next.length);
  if (length < 4) return 0;
  let sum = 0;
  let channels = 0;
  for (let index = 0; index + 3 < length; index += 4) {
    sum += Math.abs((next[index] ?? 0) - (previous[index] ?? 0));
    sum += Math.abs((next[index + 1] ?? 0) - (previous[index + 1] ?? 0));
    sum += Math.abs((next[index + 2] ?? 0) - (previous[index + 2] ?? 0));
    channels += 3;
  }
  return (sum / (channels * 255)) * 100;
}

export interface IdleDiffSampler {
  stop: () => void;
}

/**
 * Draws the video track into a 64×36 canvas every 250 ms and reports the
 * frame-diff % against the previous sample. A 64×36 read is ~9 KB, so this
 * stays far below 1% of a main-thread core.
 */
export function startIdleDiff(
  track: MediaStreamTrack,
  onSample: (diffPct: number) => void,
): IdleDiffSampler {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  void video.play().catch(() => {
    // Sampling simply waits for frames if autoplay is held back.
  });

  const context = createContext();
  let previous: Uint8ClampedArray | null = null;
  let stopped = false;

  const timer = window.setInterval(() => {
    if (stopped || !context || video.readyState < 2 || track.readyState !== "live") return;
    context.drawImage(video, 0, 0, DIFF_WIDTH, DIFF_HEIGHT);
    const frame = context.getImageData(0, 0, DIFF_WIDTH, DIFF_HEIGHT).data;
    if (previous) onSample(frameDiffPct(previous, frame));
    previous = frame;
  }, DIFF_INTERVAL_MS);

  return {
    stop() {
      if (stopped) return;
      stopped = true;
      window.clearInterval(timer);
      video.pause();
      video.srcObject = null;
    },
  };
}

type Drawing2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function createContext(): Drawing2D | null {
  if (typeof OffscreenCanvas !== "undefined") {
    const canvas = new OffscreenCanvas(DIFF_WIDTH, DIFF_HEIGHT);
    return canvas.getContext("2d", { willReadFrequently: true });
  }
  const canvas = document.createElement("canvas");
  canvas.width = DIFF_WIDTH;
  canvas.height = DIFF_HEIGHT;
  return canvas.getContext("2d", { willReadFrequently: true });
}
