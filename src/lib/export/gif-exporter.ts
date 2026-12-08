/**
 * GIF export: samples the edited timeline at a fixed frame rate, composes each
 * frame exactly like the video export (wallpaper, zoom, cursor, webcam,
 * captions), then quantises it to a 256-colour palette and encodes with gifenc.
 * Identical consecutive frames are merged into one longer frame. No audio.
 */

import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from "mediabunny";
import { GIFEncoder, applyPalette, quantize } from "gifenc";
import { CameraFeed } from "@/lib/camera/camera-feed";
import { context2d } from "@/lib/backgrounds/wallpaper-canvas";
import { DEFAULT_EXPORT_LAYOUT, outputSize } from "@/lib/export/aspect";
import { croppedSize } from "@/lib/edit/regions";
import { gifSize, planGifFrames, type GifSettings } from "@/lib/export/gif-plan";
import { ExportCancelled, composeSample, prepareFramer, type ExportRequest } from "@/lib/export/video-exporter";

export interface ExportedGif {
  blob: Blob;
  durationSec: number;
  width: number;
  height: number;
  frames: number;
  clipped: boolean;
}

export async function exportGif(
  {
    media,
    kept,
    onProgress,
    signal,
    frame = null,
    camera = null,
    captions = null,
    webcam = null,
    layout = DEFAULT_EXPORT_LAYOUT,
    edits = null,
    watermark = false,
    tilt = false,
  }: ExportRequest,
  settings: GifSettings,
): Promise<ExportedGif> {
  if (kept.length === 0) throw new Error("Nothing is kept, so there is nothing to export.");
  if (typeof VideoDecoder === "undefined") throw new Error("GIF export needs WebCodecs (Chrome, Edge or Safari 17+).");
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  let cameraFeed: CameraFeed | null = null;
  try {
    const track = await input.getPrimaryVideoTrack();
    if (!track || !(await track.canDecode())) throw new Error("Cannot decode the recorded video.");
    const sourceWidth = await track.getCodedWidth();
    const sourceHeight = await track.getCodedHeight();
    const cropped = croppedSize(sourceWidth, sourceHeight, edits?.crop ?? null);
    const shaped = outputSize(cropped.width, cropped.height, layout.aspect, null);
    const { width, height } = gifSize(shaped.width, shaped.height, settings.width);
    const framer = await prepareFramer({
      frame,
      width,
      height,
      sourceWidth,
      sourceHeight,
      camera,
      captions,
      webcam,
      layout,
      edits,
      watermark,
      tilt,
      always: true,
    });
    if (!framer) throw new Error("Could not prepare the GIF canvas.");
    if (framer.bubble) {
      cameraFeed = new CameraFeed(framer.bubble.media);
      if (!(await cameraFeed.open().catch(() => false))) {
        await cameraFeed.dispose();
        cameraFeed = null;
      }
    }

    const plan = planGifFrames(kept, settings.fps);
    const ctx = context2d(framer.canvas);
    const gif = GIFEncoder();
    const sink = new VideoSampleSink(track);
    let pending: { index: Uint8Array; palette: number[][]; delay: number } | null = null;
    let previous: Uint8ClampedArray | null = null;
    let written = 0;

    const flush = () => {
      if (!pending) return;
      gif.writeFrame(pending.index, width, height, { palette: pending.palette, delay: pending.delay });
      written += 1;
      pending = null;
    };

    let position = 0;
    for await (const sample of sink.samplesAtTimestamps(plan.frames.map((item) => item.raw))) {
      const item = plan.frames[position];
      position += 1;
      if (signal.aborted) {
        sample?.close();
        throw new ExportCancelled();
      }
      if (!item) {
        sample?.close();
        continue;
      }
      if (sample) {
        try {
          await composeSample(framer, ctx, sample, item.raw, cameraFeed);
        } finally {
          sample.close();
        }
      }
      const rgba = ctx.getImageData(0, 0, width, height).data;
      if (pending && previous && sameFrame(previous, rgba)) {
        pending.delay += item.delayMs;
      } else {
        flush();
        const palette = quantize(rgba, 256);
        pending = { index: applyPalette(rgba, palette), palette, delay: item.delayMs };
        previous = rgba;
      }
      onProgress(Math.min(0.99, position / plan.frames.length));
      // Quantising is CPU-bound; give the page a turn so progress and Cancel stay responsive.
      if (position % 4 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
    }
    flush();
    gif.finish();
    if (signal.aborted) throw new ExportCancelled();
    onProgress(1);
    return {
      blob: new Blob([gif.bytesView().slice()], { type: "image/gif" }),
      durationSec: plan.durationSec,
      width,
      height,
      frames: written,
      clipped: plan.clipped,
    };
  } catch (error) {
    if (signal.aborted) throw new ExportCancelled();
    throw error;
  } finally {
    await cameraFeed?.dispose();
    input.dispose();
  }
}

/** Exact pixel match, sampled every few pixels for speed (any change in a sampled pixel counts). */
function sameFrame(a: Uint8ClampedArray, b: Uint8ClampedArray): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 12) {
    if (a[index] !== b[index] || a[index + 1] !== b[index + 1] || a[index + 2] !== b[index + 2]) return false;
  }
  return true;
}
