import { skipTarget } from "@/lib/timeline/skip";
import type { CutSpan } from "@/lib/types";

export type PlaybackModeName = "auto" | "raw";

/** Exact seek after a scrub drag rests this long. */
export const SCRUB_SETTLE_MS = 120;

export interface PlaybackEngineOptions {
  rawSec: () => number;
  cuts: () => readonly CutSpan[];
  mode: () => PlaybackModeName;
  onTime: (time: number) => void;
  onPlaying: (playing: boolean) => void;
  onSkip: (cut: CutSpan, seconds: number) => void;
}

/**
 * Drives a <video> over the raw take. In auto-cut mode a requestAnimationFrame
 * loop jumps over active cuts as playback reaches them; nothing is re-encoded.
 * Scrubs are coalesced to one seek per frame so dragging stays smooth.
 */
export class PlaybackEngine {
  private raf = 0;
  private pendingSeek: number | null = null;
  private seekRaf = 0;
  private settleTimer = 0;
  private destroyed = false;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly options: PlaybackEngineOptions,
  ) {
    video.addEventListener("play", this.handlePlay);
    video.addEventListener("pause", this.handlePause);
    video.addEventListener("ended", this.handlePause);
    video.addEventListener("seeked", this.handleSeeked);
  }

  /** The playhead, including a seek that is still waiting for the next frame. */
  get time(): number {
    return this.pendingSeek ?? this.video.currentTime;
  }

  async play(): Promise<void> {
    const raw = this.options.rawSec();
    if (this.video.currentTime >= raw - 0.05) this.video.currentTime = 0;
    if (this.options.mode() === "auto") this.skipIfInCut(false);
    try {
      await this.video.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) throw error;
    }
  }

  pause(): void {
    this.video.pause();
  }

  toggle(): Promise<void> | void {
    return this.video.paused ? this.play() : this.pause();
  }

  /** Coalesced seek: many calls per frame produce one media seek. */
  seek(time: number): void {
    window.clearTimeout(this.settleTimer);
    const clamped = Math.max(0, Math.min(this.options.rawSec(), time));
    this.pendingSeek = clamped;
    this.options.onTime(clamped);
    if (this.seekRaf) return;
    this.seekRaf = requestAnimationFrame(() => {
      this.seekRaf = 0;
      if (this.pendingSeek === null) return;
      this.video.currentTime = this.pendingSeek;
      this.pendingSeek = null;
    });
  }

  /**
   * Scrub while dragging: a fast keyframe seek per frame for responsiveness,
   * then one exact seek once the pointer rests for SCRUB_SETTLE_MS.
   */
  scrub(time: number): void {
    const clamped = Math.max(0, Math.min(this.options.rawSec(), time));
    this.pendingSeek = clamped;
    this.options.onTime(clamped);
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      this.pendingSeek = null;
      this.video.currentTime = clamped;
    }, SCRUB_SETTLE_MS);
    if (this.seekRaf) return;
    this.seekRaf = requestAnimationFrame(() => {
      this.seekRaf = 0;
      const target = this.pendingSeek;
      if (target === null) return;
      if (typeof this.video.fastSeek === "function") this.video.fastSeek(target);
      else this.video.currentTime = target;
    });
  }

  destroy(): void {
    this.destroyed = true;
    window.clearTimeout(this.settleTimer);
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.seekRaf);
    this.video.removeEventListener("play", this.handlePlay);
    this.video.removeEventListener("pause", this.handlePause);
    this.video.removeEventListener("ended", this.handlePause);
    this.video.removeEventListener("seeked", this.handleSeeked);
  }

  private handlePlay = () => {
    this.options.onPlaying(true);
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  };

  private handlePause = () => {
    this.options.onPlaying(false);
    cancelAnimationFrame(this.raf);
    this.options.onTime(this.video.currentTime);
  };

  private handleSeeked = () => {
    if (this.pendingSeek === null) this.options.onTime(this.video.currentTime);
  };

  private loop = () => {
    if (this.destroyed || this.video.paused) return;
    if (this.options.mode() === "auto") this.skipIfInCut(true);
    const raw = this.options.rawSec();
    // MediaRecorder WebM often reports an Infinite duration, so end on the known raw length.
    if (this.video.currentTime >= raw - 0.02) {
      this.video.pause();
      this.options.onTime(raw);
      return;
    }
    this.options.onTime(this.video.currentTime);
    this.raf = requestAnimationFrame(this.loop);
  };

  private skipIfInCut(announce: boolean): void {
    const target = skipTarget(this.options.cuts(), this.video.currentTime);
    if (!target) return;
    const from = this.video.currentTime;
    const raw = this.options.rawSec();
    if (target.to >= raw - 0.02) {
      this.video.currentTime = raw;
      this.video.pause();
    } else {
      this.video.currentTime = target.to;
    }
    if (announce) this.options.onSkip(target.cut, target.to - from);
  }
}
