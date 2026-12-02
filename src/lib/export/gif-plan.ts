/**
 * GIF export planning (pure): which raw moments become frames, how long each
 * frame shows, and the output size. GIF delays are whole centiseconds, so they
 * are rounded cumulatively to keep the clip's total length exact.
 */

import { finalToRaw } from "@/lib/timeline/skip";
import type { KeptSpan } from "@/lib/types";

export type GifFps = 10 | 15;
export type GifWidth = 480 | 640 | 800;

export interface GifSettings {
  fps: GifFps;
  width: GifWidth;
}

export const DEFAULT_GIF: GifSettings = { fps: 15, width: 640 };
export const GIF_FPS: GifFps[] = [10, 15];
export const GIF_WIDTHS: GifWidth[] = [480, 640, 800];
/** GIFs past this length get huge and stop being GIFs; longer edits are clipped. */
export const GIF_MAX_SECONDS = 30;

export interface GifFrame {
  /** Raw take time to draw. */
  raw: number;
  /** How long the frame shows, in milliseconds (a multiple of 10). */
  delayMs: number;
}

export interface GifPlan {
  frames: GifFrame[];
  /** Length of the GIF on the final timeline, in seconds. */
  durationSec: number;
  /** True when the edit is longer than GIF_MAX_SECONDS and was clipped. */
  clipped: boolean;
}

export function planGifFrames(kept: readonly KeptSpan[], fps: number, maxSeconds = GIF_MAX_SECONDS): GifPlan {
  const total = kept.reduce((sum, span) => sum + Math.max(0, span.end - span.start), 0);
  const durationSec = Math.min(total, maxSeconds);
  const safeFps = Math.max(1, fps);
  const count = durationSec > 0 ? Math.max(1, Math.ceil(durationSec * safeFps - 1e-6)) : 0;
  const frames: GifFrame[] = [];
  const centis = (seconds: number) => Math.round(seconds * 100);
  for (let index = 0; index < count; index += 1) {
    const start = index / safeFps;
    const end = Math.min(durationSec, (index + 1) / safeFps);
    // Sample mid-frame so a frame never lands exactly on a cut seam.
    const raw = finalToRaw(kept, Math.min((start + end) / 2, Math.max(0, durationSec - 1e-4)));
    const delay = centis(end) - centis(start);
    frames.push({ raw, delayMs: Math.max(1, delay) * 10 });
  }
  return { frames, durationSec, clipped: total > maxSeconds + 1e-6 };
}

/** GIF size: the output's shape, no wider (or, for tall outputs, no taller) than `limit`, never upscaled. */
export function gifSize(width: number, height: number, limit: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 2, height: 2 };
  const long = Math.max(width, height);
  const scale = Math.min(1, limit / long);
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  return { width: even(width * scale), height: even(height * scale) };
}

/** A rough size estimate (bytes) to warn before a very large GIF. */
export function estimateGifBytes(width: number, height: number, frames: number): number {
  // Screen recordings compress to roughly 0.12 bytes per pixel per frame with LZW.
  return Math.round(width * height * frames * 0.12);
}
