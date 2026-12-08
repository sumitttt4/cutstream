import { watchAudioContext } from "@/lib/capture/resources";
import type { SessionWriter } from "@/lib/storage/opfs-store";

const MIME_CANDIDATES = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];

export interface ChunkRecorder {
  readonly mimeType: string;
  /** performance.now() when recording started: t = 0 of the raw media. */
  readonly startedAt: number;
  chunkCount: () => number;
  /** True while every chunk so far is on disk. */
  persisted: () => boolean;
  /** Stops capturing until resume(); the file has no gap where the pause was. */
  pause: () => void;
  resume: () => void;
  /** Stops, flushes the last chunk, and resolves with the whole take as one Blob. */
  stop: () => Promise<Blob>;
}

export function pickRecorderMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  return MIME_CANDIDATES.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/**
 * Records the capture as-is (never edited) with MediaRecorder, emitting a chunk
 * every second with a key frame requested every second. Each chunk is written to
 * OPFS and dropped from memory; without OPFS, chunks stay in memory.
 */
export async function startChunkRecorder(stream: MediaStream, writer: SessionWriter | null): Promise<ChunkRecorder> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Recording is not supported in this browser.");
  }

  const mimeType = pickRecorderMimeType();
  const extension = mimeType.includes("mp4") ? "mp4" : "webm";
  const { stream: recordStream, release } = mixAudio(stream);

  const options = {
    mimeType: mimeType || undefined,
    videoBitsPerSecond: 6_000_000,
    audioBitsPerSecond: 128_000,
    // Chrome 128+: forces a key frame at least every second so chunks cut cleanly.
    videoKeyFrameIntervalDuration: 1000,
  } as MediaRecorderOptions;

  const recorder = new MediaRecorder(recordStream, options);
  const parts: Array<Blob | null> = [];
  let index = 0;
  let onDisk = writer !== null;
  let queue = Promise.resolve();

  recorder.addEventListener("dataavailable", (event) => {
    if (!event.data || event.data.size === 0) return;
    index += 1;
    const chunkIndex = index;
    const slot = parts.length;
    if (!writer || !onDisk) {
      parts.push(event.data);
      return;
    }
    parts.push(null);
    const data = event.data;
    queue = queue.then(() =>
      writer.writeChunk(chunkIndex, data, extension).catch(() => {
        // Disk full or quota: keep this and later chunks in memory instead.
        onDisk = false;
        parts[slot] = data;
      }),
    );
  });

  const stopped = new Promise<void>((resolve) => {
    recorder.addEventListener("stop", () => resolve(), { once: true });
  });

  recorder.start(1000);
  const startedAt = performance.now();

  return {
    mimeType: recorder.mimeType || mimeType || "video/webm",
    startedAt,
    chunkCount: () => index,
    persisted: () => onDisk,
    pause() {
      if (recorder.state === "recording") recorder.pause();
    },
    resume() {
      if (recorder.state === "paused") recorder.resume();
    },
    async stop() {
      if (recorder.state !== "inactive") recorder.stop();
      await stopped;
      await queue;
      release();

      const blobs: Blob[] = [];
      for (let slot = 0; slot < parts.length; slot += 1) {
        const part = parts[slot];
        if (part) blobs.push(part);
        else if (writer) blobs.push(await writer.readChunk(slot + 1, extension));
      }
      return new Blob(blobs, { type: recorder.mimeType || mimeType || "video/webm" });
    },
  };
}

/**
 * MediaRecorder keeps only one audio track, so screen audio + microphone are
 * mixed into a single track first.
 */
function mixAudio(stream: MediaStream): { stream: MediaStream; release: () => void } {
  const video = stream.getVideoTracks();
  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length <= 1) return { stream: new MediaStream([...video, ...audioTracks]), release: () => {} };

  const audio = new AudioContext();
  watchAudioContext(audio);
  void audio.resume();
  const destination = audio.createMediaStreamDestination();
  const sources = audioTracks.map((track) => {
    const source = audio.createMediaStreamSource(new MediaStream([track]));
    source.connect(destination);
    return source;
  });
  const mixed = destination.stream.getAudioTracks();

  return {
    stream: new MediaStream([...video, ...mixed]),
    release() {
      for (const source of sources) source.disconnect();
      for (const track of mixed) track.stop();
      void audio.close();
    },
  };
}
