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
import {
  bakeShadow,
  composeFrame,
  context2d,
  makeCanvas,
  paintWallpaper,
  type FrameDraw,
} from "@/lib/backgrounds/wallpaper-canvas";
import { DEFAULT_EXPORT_LAYOUT, outputSize, type ExportLayout } from "@/lib/export/aspect";
import { viewAt, type ViewPlan } from "@/lib/export/view-plan";
import { outputLength } from "@/lib/edit/speed";
import { drawShortcut, shortcutAt } from "@/lib/zoom/keystrokes";
import { framedCard, tiltAngles, type Card, type FrameStyle, type Rect } from "@/lib/export/frame-layout";
import {
  blurActive,
  croppedSize,
  isFullFrame,
  regionToOutput,
  type BlurRegion,
  type FrameEdits,
} from "@/lib/edit/regions";
import type { KeptSpan } from "@/lib/types";
import { cameraFor, drawPointerOverlay, planRenders, type CameraPlan } from "@/lib/zoom/camera-plan";
import { cueAt, type CaptionCue, type CaptionPosition, type CaptionStyle } from "@/lib/captions/captions";
import { captionFontFamily, drawCaption } from "@/lib/captions/draw-caption";
import { CameraFeed } from "@/lib/camera/camera-feed";
import { bubbleRect, cameraTime, coverCrop, type CameraLayout } from "@/lib/camera/bubble";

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
  /** Webcam bubble: the separate camera recording and where to draw it. */
  webcam?: CameraOverlay | null;
  /** Output shape and how the recording fills it. Absent = the source's shape. */
  layout?: ExportLayout;
  /** Crop and blurred areas. Absent = the whole frame, nothing blurred. */
  edits?: FrameEdits | null;
  /** Free plan: draw the "Made with CutStream" corner pill. */
  watermark?: boolean;
  /** Pro: tilt the card toward the zoom target (needs a background and auto-zoom). */
  tilt?: boolean;
}

export interface CameraOverlay {
  media: Blob;
  offsetSec: number;
  layout: CameraLayout;
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Draws the webcam bubble (cover-cropped, clipped to its shape, with a soft ring). */
function drawBubble(
  ctx: Ctx2D,
  rect: Rect,
  layout: CameraLayout,
  sourceWidth: number,
  sourceHeight: number,
  draw: (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number) => void,
): void {
  if (!(sourceWidth > 0 && sourceHeight > 0)) return;
  const b = bubbleRect(rect, layout);
  const crop = coverCrop(sourceWidth, sourceHeight, b.width, b.height);
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.45)";
  ctx.shadowBlur = b.height * 0.12;
  ctx.shadowOffsetY = b.height * 0.03;
  ctx.fillStyle = "#000";
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.width, b.height, b.radius);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.width, b.height, b.radius);
  ctx.clip();
  draw(crop.sx, crop.sy, crop.sw, crop.sh, b.x, b.y, b.width, b.height);
  ctx.restore();
  ctx.save();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
  ctx.lineWidth = Math.max(1, b.height * 0.012);
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.width, b.height, b.radius);
  ctx.stroke();
  ctx.restore();
}

export interface BurnedCaptions {
  cues: CaptionCue[];
  style: CaptionStyle;
  position: CaptionPosition;
}

/** A prepared wallpaper plus where the recording goes on it; one per export. */
export interface Framer {
  /** Null: no background, the recording fills the frame. */
  wallpaper: OffscreenCanvas | HTMLCanvasElement | null;
  canvas: OffscreenCanvas | HTMLCanvasElement;
  /** The card (window bar + recording) on the output. */
  layout: Card;
  style: FrameStyle;
  /** Tilt the card toward the zoom target. */
  tilt: boolean;
  /** Transparent canvas the tilted card is drawn into first. */
  cardCanvas: OffscreenCanvas | HTMLCanvasElement | null;
  watermark: boolean;
  camera: CameraPlan | null;
  /** Which part of the source shows at each moment (zoom and fill cropping). */
  view: ViewPlan;
  captions: BurnedCaptions | null;
  captionFont: string;
  /** Webcam overlay; the frame source is filled in per path (decoder or video element). */
  bubble: { layout: CameraLayout; offsetSec: number; media: Blob } | null;
  sourceWidth: number;
  sourceHeight: number;
  /** Areas to blur (raw-timed, source-normalised). */
  blurs: BlurRegion[];
  /** Small canvas the blur passes through. */
  scratch: OffscreenCanvas | HTMLCanvasElement | null;
}

const FULL_FRAME_STYLE: FrameStyle = { padding: 0, radius: 0, shadow: false, chrome: false, tilt: false };

/** What composeFrame needs for raw time t: the tilt follows the zoom camera. */
export function frameDrawAt(framer: Framer, t: number): FrameDraw {
  const camera = framer.tilt && framer.camera && framer.camera.active.length > 0 ? cameraFor(framer.camera, t) : null;
  return {
    wallpaper: framer.wallpaper,
    layout: framer.layout,
    style: framer.style,
    tilt: camera ? tiltAngles(camera) : null,
    cardCanvas: framer.cardCanvas,
    watermark: framer.watermark,
    font: framer.captionFont,
  };
}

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
  bubbleDraw?: (ctx: Ctx2D, rect: Rect) => void,
): void {
  const view = viewAt(framer.view, t);
  draw(
    view.x * framer.sourceWidth,
    view.y * framer.sourceHeight,
    view.w * framer.sourceWidth,
    view.h * framer.sourceHeight,
  );
  if (framer.scratch) {
    for (const region of framer.blurs) {
      if (!blurActive(region, t)) continue;
      const area = regionToOutput(region.rect, view, rect);
      if (area) blurArea(ctx, framer.scratch, area);
    }
  }
  if (framer.camera) drawPointerOverlay(ctx, framer.camera, t, view, rect);
  bubbleDraw?.(ctx, rect);
  const press = framer.camera?.shortcuts ? shortcutAt(framer.camera.shortcuts, t) : null;
  if (press) {
    // Opposite the captions when they sit at the bottom.
    const position = framer.captions?.position === "bottom" ? "top" : "bottom";
    drawShortcut(ctx, rect, press.label, press.opacity, position, framer.captionFont);
  }
  if (framer.captions) {
    const cue = cueAt(framer.captions.cues, t);
    if (cue) drawCaption(ctx, rect, cue.text, framer.captions.style, framer.captions.position, framer.captionFont);
  }
}

/** Composes one screen frame (wallpaper, view, cursor, webcam bubble, caption) onto the framer's canvas. */
export async function composeSample(
  framer: Framer,
  ctx: Ctx2D,
  sample: VideoSample,
  rawTime: number,
  cameraFeed: CameraFeed | null,
): Promise<void> {
  const bubble = framer.bubble;
  const cameraFrame = cameraFeed && bubble ? await cameraFeed.frameAt(cameraTime(rawTime, bubble.offsetSec)) : null;
  composeFrame(ctx, frameDrawAt(framer, rawTime), (c, r) =>
    drawCameraFrame(
      framer,
      c,
      r,
      rawTime,
      (sx, sy, sw, sh) => sample.draw(c, sx, sy, sw, sh, r.x, r.y, r.width, r.height),
      cameraFrame && bubble && cameraFeed
        ? (bc, br) =>
            drawBubble(bc, br, bubble.layout, cameraFeed.width, cameraFeed.height, (sx, sy, sw, sh, dx, dy, dw, dh) =>
              cameraFrame.draw(bc, sx, sy, sw, sh, dx, dy, dw, dh),
            )
        : undefined,
    ),
  );
}

export interface FramerOptions {
  frame?: ExportRequest["frame"];
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
  camera?: CameraPlan | null;
  captions?: BurnedCaptions | null;
  webcam?: CameraOverlay | null;
  layout?: ExportLayout;
  edits?: FrameEdits | null;
  /** Always return a framer (GIF), even when frames could be copied untouched. */
  always?: boolean;
  watermark?: boolean;
  tilt?: boolean;
}

export async function prepareFramer({
  frame = null,
  width,
  height,
  sourceWidth,
  sourceHeight,
  camera: cameraPlan = null,
  captions: captionPlan = null,
  webcam: cameraOverlay = null,
  layout = DEFAULT_EXPORT_LAYOUT,
  edits = null,
  always = false,
  watermark = false,
  tilt: tiltWanted = false,
}: FramerOptions): Promise<Framer | null> {
  const crop = edits?.crop && !isFullFrame(edits.crop) ? edits.crop : null;
  const blurs = edits?.blurs ?? [];
  const shaped = croppedSize(sourceWidth, sourceHeight, crop);
  const outputRatio = width / height;
  const reshaped = Math.abs(outputRatio - shaped.width / Math.max(1, shaped.height)) > 0.01;
  const fill = reshaped && layout.fit === "fill";
  const bubble = cameraOverlay && cameraOverlay.layout.enabled ? cameraOverlay : null;
  const camera = planRenders(cameraPlan) ? cameraPlan : null;
  const captions = captionPlan && captionPlan.cues.length > 0 ? captionPlan : null;
  const wallpaper =
    frame && frame.background.kind !== "none" ? await paintWallpaper(frame.background, width, height) : null;
  const plain = !wallpaper && !camera && !captions && !bubble && !reshaped && !crop && blurs.length === 0;
  if (!always && !watermark && plain) return null;
  const style = wallpaper && frame ? frame.style : FULL_FRAME_STYLE;
  // Fill: the recording takes the output's shape. Fit: its own (cropped) shape, letterboxed.
  const shapeWidth = fill ? width : shaped.width;
  const shapeHeight = fill ? height : shaped.height;
  const layoutCard = framedCard(
    width,
    height,
    shapeWidth,
    shapeHeight,
    wallpaper ? style.padding : 0,
    Boolean(wallpaper && style.chrome),
  );
  if (wallpaper) bakeShadow(wallpaper, layoutCard.card, style);
  const tilt = Boolean(tiltWanted && wallpaper && camera);
  return {
    wallpaper,
    canvas: makeCanvas(width, height),
    layout: layoutCard,
    style,
    tilt,
    cardCanvas: tilt ? makeCanvas(layoutCard.card.width, layoutCard.card.height) : null,
    watermark,
    camera,
    view: { camera, fill: fill ? { ratio: outputRatio, sourceWidth, sourceHeight } : null, crop },
    captions,
    captionFont: captionFontFamily(),
    bubble: bubble ? { layout: bubble.layout, offsetSec: bubble.offsetSec, media: bubble.media } : null,
    sourceWidth,
    sourceHeight,
    blurs,
    scratch: blurs.length > 0 ? makeCanvas(64, 64) : null,
  };
}

/**
 * Blurs an output area in place: shrink it into a small canvas, then stretch it
 * back with smoothing. Strong enough that text underneath can't be read, and
 * works in every browser (no canvas filter support needed).
 */
function blurArea(ctx: Ctx2D, scratch: OffscreenCanvas | HTMLCanvasElement, area: Rect): void {
  const small = context2d(scratch);
  const w = Math.max(2, Math.round(area.width / 14));
  const h = Math.max(2, Math.round(area.height / 14));
  if (scratch.width < w || scratch.height < h) {
    scratch.width = Math.max(scratch.width, w);
    scratch.height = Math.max(scratch.height, h);
  }
  small.imageSmoothingEnabled = true;
  small.imageSmoothingQuality = "low";
  small.clearRect(0, 0, w, h);
  small.drawImage(ctx.canvas, area.x, area.y, area.width, area.height, 0, 0, w, h);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(scratch, 0, 0, w, h, area.x, area.y, area.width, area.height);
  ctx.restore();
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
  webcam = null,
  layout = DEFAULT_EXPORT_LAYOUT,
  edits = null,
  watermark = false,
  tilt = false,
}: ExportRequest): Promise<ExportedVideo> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  try {
    const videoTrack = await input.getPrimaryVideoTrack();
    if (!videoTrack || !(await videoTrack.canDecode())) throw new Error("Cannot decode the recorded video.");
    const audioTrack = await input.getPrimaryAudioTrack();
    const decodableAudio = audioTrack && (await audioTrack.canDecode()) ? audioTrack : null;

    const source = { width: await videoTrack.getCodedWidth(), height: await videoTrack.getCodedHeight() };
    const shaped = croppedSize(source.width, source.height, edits?.crop ?? null);
    const { width, height } = outputSize(shaped.width, shaped.height, layout.aspect, maxHeight);
    const framer = await prepareFramer({
      frame,
      width,
      height,
      sourceWidth: source.width,
      sourceHeight: source.height,
      camera,
      captions,
      webcam,
      layout,
      edits,
      watermark,
      tilt,
    });
    // Webcam frames come from their own decoder, stepped along with the screen frames.
    let cameraFeed: CameraFeed | null = null;
    if (framer?.bubble) {
      cameraFeed = new CameraFeed(framer.bubble.media);
      if (!(await cameraFeed.open().catch(() => false))) {
        await cameraFeed.dispose();
        cameraFeed = null;
      }
    }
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
      const total = outputLength(kept);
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
          copyVideo(videoSink, videoSource, span, offset, signal, framer, cameraFeed, (done) => {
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
        cursor += (span.end - span.start) / (span.speed ?? 1);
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
      await cameraFeed?.dispose();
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
  cameraFeed: CameraFeed | null,
  progress: (seconds: number) => void,
): Promise<void> {
  const length = span.end - span.start;
  const speed = span.speed ?? 1;
  const ctx = framer ? context2d(framer.canvas) : null;
  // Sped-up spans would otherwise pack 2-8x the frames into the output; keep at most 60 fps.
  let lastOut = -Infinity;
  for await (const sample of sink.samples(span.start, span.end)) {
    try {
      if (signal.aborted) throw new ExportCancelled();
      const local = Math.max(0, sample.timestamp - span.start);
      if (local >= length) continue;
      const until = Math.min(length, sample.timestamp + sample.duration - span.start);
      const timestamp = offset + local / speed;
      if (speed !== 1 && timestamp - lastOut < 1 / 60 - 1e-6) {
        progress(until / speed);
        continue;
      }
      lastOut = timestamp;
      const duration = Math.max(1 / 240, (until - local) / speed);
      if (framer && ctx) {
        await composeSample(framer, ctx, sample, sample.timestamp, cameraFeed);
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
      progress(until / speed);
    } finally {
      sample.close();
    }
  }
  progress(length / speed);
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
  const speed = span.speed ?? 1;
  if (speed !== 1) {
    // Sped-up stretches are silent (no chipmunk audio); keep the track in sync.
    const length = Math.round(((span.end - span.start) / speed) * sampleRate);
    if (channels > 0 && length > 0) {
      await source.add(new AudioBuffer({ length, numberOfChannels: channels, sampleRate }));
    }
    progress((span.end - span.start) / speed);
    return;
  }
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
  webcam = null,
  layout = DEFAULT_EXPORT_LAYOUT,
  edits = null,
  watermark = false,
  tilt = false,
}: ExportRequest): Promise<ExportedVideo> {
  if (typeof MediaRecorder === "undefined") throw new Error("This browser cannot export video.");
  const url = URL.createObjectURL(media);
  const video = document.createElement("video");
  video.src = url;
  video.playsInline = true;
  video.preload = "auto";
  await waitFor(video, "loadeddata", signal);

  const canvas = document.createElement("canvas");
  const shaped = croppedSize(video.videoWidth || 1280, video.videoHeight || 720, edits?.crop ?? null);
  const size = outputSize(shaped.width, shaped.height, layout.aspect, maxHeight);
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Could not create the export canvas.");
  const framer = await prepareFramer({
    frame,
    width: canvas.width,
    height: canvas.height,
    sourceWidth: video.videoWidth,
    sourceHeight: video.videoHeight,
    camera,
    captions,
    webcam,
    layout,
    edits,
    watermark,
    tilt,
  });
  // Webcam: a second element kept on the take's clock (this path plays in real time).
  let cameraVideo: HTMLVideoElement | null = null;
  let cameraUrl: string | null = null;
  if (framer?.bubble) {
    cameraUrl = URL.createObjectURL(framer.bubble.media);
    cameraVideo = document.createElement("video");
    cameraVideo.src = cameraUrl;
    cameraVideo.muted = true;
    cameraVideo.playsInline = true;
    cameraVideo.preload = "auto";
    await waitFor(cameraVideo, "loadeddata", signal).catch(() => {
      cameraVideo = null;
    });
  }
  const syncCamera = () => {
    if (!cameraVideo || !framer?.bubble) return;
    const target = cameraTime(video.currentTime, framer.bubble.offsetSec);
    if (Math.abs(cameraVideo.currentTime - target) > 0.25) cameraVideo.currentTime = target;
    if (video.paused && !cameraVideo.paused) cameraVideo.pause();
    if (!video.paused && cameraVideo.paused) void cameraVideo.play().catch(() => undefined);
  };
  const paint = () => {
    if (framer) {
      syncCamera();
      const cam = cameraVideo;
      const bubble = framer.bubble;
      composeFrame(ctx, frameDrawAt(framer, video.currentTime), (c, r) =>
        drawCameraFrame(
          framer,
          c,
          r,
          video.currentTime,
          (sx, sy, sw, sh) => c.drawImage(video, sx, sy, sw, sh, r.x, r.y, r.width, r.height),
          cam && bubble
            ? (bc, br) =>
                drawBubble(bc, br, bubble.layout, cam.videoWidth, cam.videoHeight, (sx, sy, sw, sh, dx, dy, dw, dh) =>
                  bc.drawImage(cam, sx, sy, sw, sh, dx, dy, dw, dh),
                )
            : undefined,
        ),
      );
    } else {
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    }
  };

  const audio = new AudioContext();
  const destination = audio.createMediaStreamDestination();
  // A gain node mutes sped-up spans (they play faster, silently, like the WebCodecs path).
  const gain = audio.createGain();
  audio.createMediaElementSource(video).connect(gain).connect(destination);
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

  const total = outputLength(kept);
  let done = 0;
  try {
    await audio.resume();
    draw();
    for (const [index, span] of kept.entries()) {
      const speed = span.speed ?? 1;
      video.currentTime = span.start;
      await waitFor(video, "seeked", signal);
      video.playbackRate = speed;
      gain.gain.value = speed === 1 ? 1 : 0;
      paint();
      if (index === 0) recorder.start(1000);
      else recorder.resume();
      await video.play();
      await new Promise<void>((resolve, reject) => {
        const tick = () => {
          if (signal.aborted) return reject(new ExportCancelled());
          onProgress(Math.min(0.99, (done + Math.max(0, video.currentTime - span.start) / speed) / total));
          if (video.currentTime >= span.end || video.ended) return resolve();
          requestAnimationFrame(tick);
        };
        tick();
      });
      video.pause();
      recorder.pause();
      done += (span.end - span.start) / speed;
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
    cameraVideo?.pause();
    if (cameraUrl) URL.revokeObjectURL(cameraUrl);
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
