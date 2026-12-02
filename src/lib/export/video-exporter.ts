import {
  ALL_FORMATS,
  AudioBufferSink,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  VideoSampleSink,
  VideoSampleSource,
  VideoSample,
  WebMOutputFormat,
  getFirstEncodableAudioCodec,
  getFirstEncodableVideoCodec,
  type AudioCodec,
  type VideoCodec,
} from "mediabunny";
import type { BackgroundChoice } from "@/lib/backgrounds/types";
import { bakeShadow, composeFrame, context2d, makeCanvas, paintWallpaper } from "@/lib/backgrounds/wallpaper-canvas";
import { cappedSize } from "@/lib/export/output-size";
import { framedRect, type FrameStyle, type Rect } from "@/lib/export/frame-layout";
import type { KeptSpan } from "@/lib/types";
import { cameraFor, drawPointerOverlay, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";
import { viewRect } from "@/lib/zoom/zoom-planner";
import { cueAt, type CaptionCue, type CaptionPosition, type CaptionStyle } from "@/lib/captions/captions";
import { captionFontFamily, drawCaption } from "@/lib/captions/draw-caption";

export interface ExportRequest {
  media: Blob;
  kept: readonly KeptSpan[];
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
  /** Render no taller than this (free plan: 720). Null or absent = source size. */
  maxHeight?: number | null;
  /** Wallpaper behind the recording (padding, rounded corners, shadow). Absent = the raw frame. */
  frame?: { background: BackgroundChoice; style: FrameStyle } | null;
  /** Auto-zoom and cursor for tab recordings. Absent = no camera moves. */
  camera?: CameraPlan | null;
  /** Captions to burn in (raw-timed cues). Absent = none. */
  captions?: BurnedCaptions | null;
}

export interface BurnedCaptions {
  cues: CaptionCue[];
  style: CaptionStyle;
  position: CaptionPosition;
}

/** A prepared wallpaper plus where the recording goes on it; one per export. */
interface Framer {
  /** Null: no background, the recording fills the frame. */
  wallpaper: OffscreenCanvas | HTMLCanvasElement | null;
  canvas: OffscreenCanvas | HTMLCanvasElement;
  rect: Rect;
  style: FrameStyle;
  camera: CameraPlan | null;
  captions: BurnedCaptions | null;
  captionFont: string;
  sourceWidth: number;
  sourceHeight: number;
}

const FULL_FRAME_STYLE: FrameStyle = { padding: 0, radius: 0, shadow: false };

/**
 * Draws one recording frame at raw time t into the framer's rect: cropped to the
 * auto-zoom camera when there is one, with the cursor overlay on top.
 */
function drawCameraFrame(
  framer: Framer,
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  rect: Rect,
  t: number,
  draw: (sx: number, sy: number, sw: number, sh: number) => void,
): void {
  if (!framer.camera) {
    draw(0, 0, framer.sourceWidth, framer.sourceHeight);
  } else {
    const camera = cameraFor(framer.camera, t);
    const view = viewRect(camera, framer.sourceWidth, framer.sourceHeight);
    draw(view.sx, view.sy, view.sw, view.sh);
    drawPointerOverlay(ctx, framer.camera, t, camera, rect);
  }
  if (framer.captions) {
    const cue = cueAt(framer.captions.cues, t);
    if (cue) drawCaption(ctx, rect, cue.text, framer.captions.style, framer.captions.position, framer.captionFont);
  }
}

async function prepareFramer(
  frame: ExportRequest["frame"],
  width: number,
  height: number,
  sourceWidth: number,
  sourceHeight: number,
  cameraPlan: CameraPlan | null = null,
  captionPlan: BurnedCaptions | null = null,
): Promise<Framer | null> {
  const camera = planRenders(cameraPlan) ? cameraPlan : null;
  const captions = captionPlan && captionPlan.cues.length > 0 ? captionPlan : null;
  const wallpaper =
    frame && frame.background.kind !== "none" ? await paintWallpaper(frame.background, width, height) : null;
  if (!wallpaper && !camera && !captions) return null;
  const style = wallpaper && frame ? frame.style : FULL_FRAME_STYLE;
  const rect = wallpaper
    ? framedRect(width, height, sourceWidth, sourceHeight, style.padding)
    : { x: 0, y: 0, width, height };
  if (wallpaper) bakeShadow(wallpaper, rect, style);
  return {
    wallpaper,
    canvas: makeCanvas(width, height),
    rect,
    style,
    camera,
    captions,
    captionFont: captionFontFamily(),
    sourceWidth,
    sourceHeight,
  };
}

export interface ExportedVideo {
  blob: Blob;
  extension: "mp4" | "webm";
  durationSec: number;
  path: "webcodecs" | "mediarecorder";
  width: number;
  height: number;
}

export class ExportCancelled extends Error {
  constructor() {
    super("Export cancelled.");
    this.name = "ExportCancelled";
  }
}

/**
 * Renders only the kept spans into a new file. Primary path: mediabunny decodes
 * the raw take with WebCodecs and re-encodes each kept span back to back (MP4
 * when an MP4 codec pair is encodable, otherwise WebM). Fallback: real-time
 * canvas + MediaRecorder stitching. The raw take is never modified.
 */
export async function exportTrimmed(request: ExportRequest): Promise<ExportedVideo> {
  if (request.kept.length === 0) throw new Error("Nothing is kept, so there is nothing to export.");
  if (typeof VideoEncoder !== "undefined" && typeof VideoDecoder !== "undefined") {
    try {
      return await exportWithWebCodecs(request);
    } catch (error) {
      if (error instanceof ExportCancelled || request.signal.aborted) throw new ExportCancelled();
      console.warn("WebCodecs export failed; falling back to MediaRecorder.", error);
    }
  }
  return exportWithMediaRecorder(request);
}

async function exportWithWebCodecs({
  media,
  kept,
  onProgress,
  signal,
  maxHeight = null,
  frame = null,
  camera = null,
  captions = null,
}: ExportRequest): Promise<ExportedVideo> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack || !(await videoTrack.canDecode())) throw new Error("Cannot decode the recorded video.");
    const audioTrack = await input.getPrimaryAudioTrack();
    const decodableAudio = audioTrack && (await audioTrack.canDecode()) ? audioTrack : null;

    const source = { width: await videoTrack.getCodedWidth(), height: await videoTrack.getCodedHeight() };
    const { width, height } = cappedSize(source.width, source.height, maxHeight);
    const framer = await prepareFramer(frame, width, height, source.width, source.height, camera, captions);
    // With a wallpaper the frames are composed at output size, so the encoder never resizes.
    const resize = !framer && (width !== source.width || height !== source.height);
    const channels = decodableAudio ? await decodableAudio.getNumberOfChannels() : 0;
    const sampleRate = decodableAudio ? await decodableAudio.getSampleRate() : 0;

    const plan = await chooseContainer(width, height, channels, sampleRate);
    if (!plan) throw new Error("No encodable codec pair.");

    const output = new Output({ format: plan.format, target: new BufferTarget() });
    const videoSource = new VideoSampleSource({
      codec: plan.videoCodec,
      bitrate: QUALITY_HIGH,
      keyFrameInterval: 2,
      // Resize during encode (free-plan cap); no extra pass over the frames.
      // mediabunny requires `fit` when both sides are given; cappedSize already
      // preserves the aspect ratio, so "fill" is an exact scale with no distortion.
      ...(resize ? { transform: { width, height, fit: "fill" as const } } : {}),
    });
    output.addVideoTrack(videoSource, { frameRate: 30 });

    let audioSource: AudioBufferSource | null = null;
    if (decodableAudio && plan.audioCodec) {
      audioSource = new AudioBufferSource({ codec: plan.audioCodec, bitrate: QUALITY_HIGH });
      output.addAudioTrack(audioSource);
    }

    const onAbort = () => void output.cancel();
    signal.addEventListener("abort", onAbort, { once: true });

    try {
      await output.start();
      const total = kept.reduce((sum, span) => sum + (span.end - span.start), 0);
      const videoSink = new VideoSampleSink(videoTrack);
      const audioSink = decodableAudio ? new AudioBufferSink(decodableAudio) : null;
      let cursor = 0;
      let videoDone = 0;
      let audioDone = 0;
      const report = () => {
        const fraction = audioSink ? (videoDone + audioDone) / (2 * total) : videoDone / total;
        onProgress(Math.min(0.99, fraction));
      };

      for (const span of kept) {
        const offset = cursor;
        await Promise.all([
          copyVideo(videoSink, videoSource, span, offset, signal, framer, (done) => {
            videoDone = offset + done;
            report();
          }),
          audioSink && audioSource
            ? copyAudio(audioSink, audioSource, span, sampleRate, channels, signal, (done) => {
                audioDone = offset + done;
                report();
              })
            : Promise.resolve(),
        ]);
        cursor += span.end - span.start;
      }

      if (signal.aborted) throw new ExportCancelled();
      await output.finalize();
      const buffer = output.target.buffer;
      if (!buffer) throw new Error("The export produced no data.");
      onProgress(1);
      return {
        blob: new Blob([buffer], { type: await output.getMimeType() }),
        extension: plan.extension,
        durationSec: cursor,
        path: "webcodecs",
        width,
        height,
      };
    } catch (error) {
      if (output.state !== "canceled" && output.state !== "finalized") await output.cancel().catch(() => undefined);
      if (signal.aborted) throw new ExportCancelled();
      throw error;
    } finally {
      signal.removeEventListener("abort", onAbort);
    }
  } finally {
    input.dispose();
  }
}

interface ContainerPlan {
  format: Mp4OutputFormat | WebMOutputFormat;
  extension: "mp4" | "webm";
  videoCodec: VideoCodec;
  audioCodec: AudioCodec | null;
}

async function chooseContainer(
  width: number,
  height: number,
  numberOfChannels: number,
  sampleRate: number,
): Promise<ContainerPlan | null> {
  const audioOptions = numberOfChannels > 0 ? { numberOfChannels, sampleRate } : null;
  const candidates: Array<{
    make: () => Mp4OutputFormat | WebMOutputFormat;
    extension: "mp4" | "webm";
    video: VideoCodec[];
    audio: AudioCodec[];
  }> = [
    {
      make: () => new Mp4OutputFormat({ fastStart: "in-memory" }),
      extension: "mp4",
      video: ["avc", "vp9", "av1", "hevc"],
      audio: ["aac", "opus"],
    },
    { make: () => new WebMOutputFormat(), extension: "webm", video: ["vp9", "vp8", "av1"], audio: ["opus", "vorbis"] },
  ];

  for (const candidate of candidates) {
    const videoCodec = await getFirstEncodableVideoCodec(candidate.video, { width, height });
    if (!videoCodec) continue;
    const audioCodec = audioOptions ? await getFirstEncodableAudioCodec(candidate.audio, audioOptions) : null;
    if (audioOptions && !audioCodec) continue;
    return { format: candidate.make(), extension: candidate.extension, videoCodec, audioCodec };
  }
  return null;
}

async function copyVideo(
  sink: VideoSampleSink,
  source: VideoSampleSource,
  span: KeptSpan,
  offset: number,
  signal: AbortSignal,
  framer: Framer | null,
  progress: (seconds: number) => void,
): Promise<void> {
  const length = span.end - span.start;
  const ctx = framer ? context2d(framer.canvas) : null;
  for await (const sample of sink.samples(span.start, span.end)) {
    try {
      if (signal.aborted) throw new ExportCancelled();
      const local = Math.max(0, sample.timestamp - span.start);
      if (local >= length) continue;
      const until = Math.min(length, sample.timestamp + sample.duration - span.start);
      const timestamp = offset + local;
      const duration = Math.max(1 / 240, until - local);
      if (framer && ctx) {
        const rawTime = sample.timestamp;
        composeFrame(ctx, framer.wallpaper, framer.rect, framer.style, (c, r) =>
          drawCameraFrame(framer, c, r, rawTime, (sx, sy, sw, sh) =>
            sample.draw(c, sx, sy, sw, sh, r.x, r.y, r.width, r.height),
          ),
        );
        const framed = new VideoSample(framer.canvas, { timestamp, duration });
        try {
          await source.add(framed);
        } finally {
          framed.close();
        }
      } else {
        sample.setTimestamp(timestamp);
        sample.setDuration(duration);
        await source.add(sample);
      }
      progress(until);
    } finally {
      sample.close();
    }
  }
  progress(length);
}

/**
 * Copies audio for one span, trimmed to the exact sample, then pads with silence
 * if the source ran short so every seam stays in sync with video.
 */
async function copyAudio(
  sink: AudioBufferSink,
  source: AudioBufferSource,
  span: KeptSpan,
  sampleRate: number,
  channels: number,
  signal: AbortSignal,
  progress: (seconds: number) => void,
): Promise<void> {
  const expected = Math.round((span.end - span.start) * sampleRate);
  let written = 0;
  for await (const { buffer, timestamp } of sink.buffers(span.start, span.end)) {
    if (signal.aborted) throw new ExportCancelled();
    const rate = buffer.sampleRate;
    const from = Math.max(0, Math.round((span.start - timestamp) * rate));
    const to = Math.min(buffer.length, Math.round((span.end - timestamp) * rate), from + (expected - written));
    if (to <= from) continue;
    await source.add(sliceBuffer(buffer, from, to));
    written += to - from;
    progress(written / sampleRate);
  }
  if (written < expected && channels > 0) {
    await source.add(new AudioBuffer({ length: expected - written, numberOfChannels: channels, sampleRate }));
  }
  progress(span.end - span.start);
}

function sliceBuffer(buffer: AudioBuffer, from: number, to: number): AudioBuffer {
  const slice = new AudioBuffer({
    length: to - from,
    numberOfChannels: buffer.numberOfChannels,
    sampleRate: buffer.sampleRate,
  });
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    slice.copyToChannel(buffer.getChannelData(channel).subarray(from, to), channel);
  }
  return slice;
}

/**
 * Fallback for browsers without WebCodecs encoding: plays each kept span in real
 * time onto a canvas and records it, pausing the recorder across seeks.
 */
async function exportWithMediaRecorder({
  media,
  kept,
  onProgress,
  signal,
  maxHeight = null,
  frame = null,
  camera = null,
  captions = null,
}: ExportRequest): Promise<ExportedVideo> {
  if (typeof MediaRecorder === "undefined") throw new Error("This browser cannot export video.");
  const url = URL.createObjectURL(media);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.preload = "auto";
  await waitFor(video, "loadeddata", signal);

  const canvas = document.createElement("canvas");
  const size = cappedSize(video.videoWidth || 1280, video.videoHeight || 720, maxHeight);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not create the export canvas.");
  const framer = await prepareFramer(
    frame,
    canvas.width,
    canvas.height,
    video.videoWidth,
    video.videoHeight,
    camera,
    captions,
  );
  const paint = () => {
    if (framer) {
      composeFrame(ctx, framer.wallpaper, framer.rect, framer.style, (c, r) =>
        drawCameraFrame(framer, c, r, video.currentTime, (sx, sy, sw, sh) =>
          c.drawImage(video, sx, sy, sw, sh, r.x, r.y, r.width, r.height),
        ),
      );
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
  };

  const audio = new AudioContext();
  const destination = audio.createMediaStreamDestination();
  audio.createMediaElementSource(video).connect(destination);
  const stream = new MediaStream([
    ...canvas.captureStream(30).getVideoTracks(),
    ...destination.stream.getAudioTracks(),
  ]);
  const mimeType = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 });
  const chunks: Blob[] = [];
  recorder.addEventListener("dataavailable", (event) => {
    if (event.data.size) chunks.push(event.data);
  });

  let drawing = true;
  const draw = () => {
    if (!drawing) return;
    paint();
    requestAnimationFrame(draw);
  };

  const total = kept.reduce((sum, span) => sum + (span.end - span.start), 0);
  let done = 0;
  try {
    await audio.resume();
    draw();
    for (const [index, span] of kept.entries()) {
      video.currentTime = span.start;
      await waitFor(video, "seeked", signal);
      paint();
      if (index === 0) recorder.start(1000);
      else recorder.resume();
      await video.play();
      await new Promise<void>((resolve, reject) => {
        const tick = () => {
          if (signal.aborted) return reject(new ExportCancelled());
          onProgress(Math.min(0.99, (done + Math.max(0, video.currentTime - span.start)) / total));
          if (video.currentTime >= span.end || video.ended) return resolve();
          requestAnimationFrame(tick);
        };
        tick();
      });
      video.pause();
      recorder.pause();
      done += span.end - span.start;
    }
    const stopped = new Promise((resolve) => recorder.addEventListener("stop", resolve, { once: true }));
    recorder.stop();
    await stopped;
    onProgress(1);
    return {
      blob: new Blob(chunks, { type: "video/webm" }),
      extension: "webm",
      durationSec: total,
      path: "mediarecorder",
      width: canvas.width,
      height: canvas.height,
    };
  } catch (error) {
    if (recorder.state !== "inactive") recorder.stop();
    throw signal.aborted ? new ExportCancelled() : error;
  } finally {
    drawing = false;
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    for (const track of stream.getTracks()) track.stop();
    void audio.close();
  }
}

function waitFor(target: HTMLMediaElement, event: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new ExportCancelled());
    const onAbort = () => {
      cleanup();
      reject(new ExportCancelled());
    };
    const onError = () => {
      cleanup();
      reject(new Error("The recording could not be read for export."));
    };
    const onEvent = () => {
      cleanup();
      resolve();
    };
    const cleanup = () => {
      target.removeEventListener(event, onEvent);
      target.removeEventListener("error", onError);
      signal.removeEventListener("abort", onAbort);
    };
    target.addEventListener(event, onEvent, { once: true });
    target.addEventListener("error", onError, { once: true });
    signal.addEventListener("abort", onAbort, { once: true });
  });
}
