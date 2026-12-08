/**
 * Camera frames for export: walks the webcam recording forward in step with
 * the screen frames (decoding once, in order), and jumps when the edit jumps.
 */

import { ALL_FORMATS, BlobSource, Input, VideoSampleSink, type VideoSample } from "mediabunny";

export class CameraFeed {
  private input: Input;
  private sink: VideoSampleSink | null = null;
  private iterator: AsyncGenerator<VideoSample, void, unknown> | null = null;
  private current: VideoSample | null = null;
  private upcoming: VideoSample | null = null;
  private lastTime = -Infinity;
  width = 0;
  height = 0;

  constructor(media: Blob) {
    this.input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  }

  /** False when the camera file can't be decoded here (the export then skips the bubble). */
  async open(): Promise<boolean> {
    const track = await this.input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) return false;
    this.width = await track.getDisplayWidth();
    this.height = await track.getDisplayHeight();
    this.sink = new VideoSampleSink(track);
    return true;
  }

  /** The camera frame showing at camera time t (null before the first frame). */
  async frameAt(t: number): Promise<VideoSample | null> {
    if (!this.sink) return null;
    if (!this.iterator || t < this.lastTime - 0.001 || t - this.lastTime > 1.5) await this.restart(t);
    this.lastTime = t;
    for (;;) {
      if (!this.upcoming) {
        const next = await this.iterator!.next();
        if (next.done) break;
        this.upcoming = next.value;
      }
      if (this.upcoming.timestamp <= t + 1e-3) {
        this.current?.close();
        this.current = this.upcoming;
        this.upcoming = null;
      } else {
        break;
      }
    }
    return this.current;
  }

  private async restart(t: number): Promise<void> {
    await this.iterator?.return(undefined);
    this.current?.close();
    this.upcoming?.close();
    this.current = null;
    this.upcoming = null;
    this.iterator = this.sink!.samples(Math.max(0, t - 0.1));
  }

  async dispose(): Promise<void> {
    await this.iterator?.return(undefined).catch(() => undefined);
    this.current?.close();
    this.upcoming?.close();
    this.input.dispose();
  }
}
