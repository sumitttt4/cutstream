import { ALL_FORMATS, BlobSource, CanvasSink, Input } from "mediabunny";

/** Thumbnail size (CSS px at 2× for crisp HiDPI tiles). */
export const THUMB_WIDTH = 160;
export const THUMB_HEIGHT = 90;
const MAX_FRAMES = 180;
const MIN_INTERVAL_SEC = 0.5;

export interface Filmstrip {
  /** Seconds between thumbnails; frame i shows time (i + 0.5) * interval. */
  interval: number;
  frames: Array<ImageBitmap | null>;
}

/** Pure: interval and sample times so a take gets at most `maxFrames` thumbnails. */
export function filmstripTimes(rawSec: number, maxFrames = MAX_FRAMES): { interval: number; times: number[] } {
  if (!(rawSec > 0)) return { interval: MIN_INTERVAL_SEC, times: [] };
  const interval = Math.max(MIN_INTERVAL_SEC, rawSec / Math.max(1, maxFrames));
  const count = Math.max(1, Math.ceil(rawSec / interval));
  const times = Array.from({ length: count }, (_, i) => Math.min(rawSec - 1e-3, (i + 0.5) * interval));
  return { interval, times };
}

/**
 * Pure: brightness lift for a thumbnail with mean luma `mean` (0–1). Dark
 * screens (IDEs, terminals) get lifted toward a readable mid-grey; normal
 * frames are left alone.
 */
export function exposureBoost(mean: number): number {
  if (!(mean > 0)) return 2.6;
  return Math.min(2.6, Math.max(1, 0.32 / mean));
}

/** Pure: the loaded frame closest to `t`, or -1 when none has loaded yet. */
export function nearestFrameIndex(loaded: ArrayLike<unknown>, interval: number, t: number): number {
  const count = loaded.length;
  if (count === 0 || !(interval > 0)) return -1;
  const ideal = Math.min(count - 1, Math.max(0, Math.floor(t / interval)));
  for (let offset = 0; offset < count; offset += 1) {
    const before = ideal - offset;
    const after = ideal + offset;
    if (before >= 0 && loaded[before]) return before;
    if (after < count && loaded[after]) return after;
  }
  return -1;
}

/**
 * Decodes thumbnails with WebCodecs (via mediabunny), off the main thread's
 * media element, publishing progressively so the lane fills in as they arrive.
 * Resolves with the finished strip; never throws (returns null if undecodable).
 */
export async function loadFilmstrip(
  media: Blob,
  rawSec: number,
  onProgress: (strip: Filmstrip) => void,
  signal: AbortSignal,
): Promise<Filmstrip | null> {
  if (typeof VideoDecoder === "undefined" || typeof createImageBitmap === "undefined") return null;
  const { interval, times } = filmstripTimes(rawSec);
  if (times.length === 0) return null;

  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  const strip: Filmstrip = { interval, frames: times.map(() => null) };
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return null;
    const sink = new CanvasSink(track, { width: THUMB_WIDTH, height: THUMB_HEIGHT, fit: "cover" });

    let index = 0;
    let lastPublish = 0;
    for await (const wrapped of sink.canvasesAtTimestamps(times)) {
      if (signal.aborted) break;
      // Yield to the browser between thumbnails so zooming or playback that
      // starts while the strip is still loading never waits on decode work.
      await idle();
      if (signal.aborted) break;
      if (wrapped) strip.frames[index] = await enhance(wrapped.canvas);
      index += 1;
      const now = performance.now();
      if (now - lastPublish > 120 || index === times.length) {
        lastPublish = now;
        onProgress({ interval, frames: strip.frames.slice() });
      }
    }
    return signal.aborted ? null : strip;
  } catch {
    // A filmstrip is a nicety; the timeline works without it.
    return strip.frames.some(Boolean) ? strip : null;
  } finally {
    input.dispose();
  }
}

function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => resolve(), { timeout: 100 });
    else setTimeout(resolve, 0);
  });
}

/** Measures a frame's brightness and bakes an exposure lift into the bitmap once. */
async function enhance(source: HTMLCanvasElement | OffscreenCanvas): Promise<ImageBitmap> {
  if (typeof OffscreenCanvas === "undefined") return createImageBitmap(source);
  const probe = new OffscreenCanvas(32, 18).getContext("2d", { willReadFrequently: true });
  if (!probe) return createImageBitmap(source);
  probe.drawImage(source, 0, 0, 32, 18);
  const pixels = probe.getImageData(0, 0, 32, 18).data;
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    sum += 0.2126 * (pixels[i] ?? 0) + 0.7152 * (pixels[i + 1] ?? 0) + 0.0722 * (pixels[i + 2] ?? 0);
  }
  const mean = sum / (pixels.length / 4) / 255;
  const boost = exposureBoost(mean);
  if (boost <= 1.02) return createImageBitmap(source);

  const out = new OffscreenCanvas(THUMB_WIDTH, THUMB_HEIGHT);
  const ctx = out.getContext("2d");
  if (!ctx) return createImageBitmap(source);
  ctx.filter = `brightness(${boost.toFixed(2)}) contrast(1.2) saturate(1.15)`;
  ctx.drawImage(source, 0, 0, THUMB_WIDTH, THUMB_HEIGHT);
  ctx.filter = "none";
  // Multiplying near-black barely helps, so also lift the blacks with a screen
  // blend: very dark screens become a visible slate with their content on top.
  if (mean < 0.2) {
    ctx.globalCompositeOperation = "screen";
    ctx.fillStyle = `rgba(52, 60, 84, ${Math.min(1, (0.2 - mean) * 6).toFixed(2)})`;
    ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    ctx.globalCompositeOperation = "source-over";
  }
  return createImageBitmap(out);
}

export function releaseFilmstrip(strip: Filmstrip | null): void {
  for (const frame of strip?.frames ?? []) frame?.close();
}
