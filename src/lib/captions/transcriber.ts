/**
 * Browser glue for captions: pulls the take's audio out as 16 kHz mono and
 * runs the transcription worker. Nothing is uploaded; only the speech model
 * is downloaded (once).
 */

import { ALL_FORMATS, AudioBufferSink, BlobSource, Input } from "mediabunny";
import { wordsFromChunks, type Transcript } from "@/lib/captions/captions";
import type { WorkerMessage } from "@/lib/captions/transcribe.worker";

const SAMPLE_RATE = 16_000;
/** Where the speech model is downloaded from; Hugging Face when unset. */
const MODEL_HOST = process.env.NEXT_PUBLIC_SPEECH_MODEL_HOST || null;

export type TranscribeProgress = { stage: "audio" } | { stage: "download"; fraction: number } | { stage: "transcribe" };

/** Decodes the whole take's audio and resamples it to 16 kHz mono for Whisper. */
export async function extractSpeechAudio(media: Blob, durationSec: number): Promise<Float32Array | null> {
  const input = new Input({ formats: ALL_FORMATS, source: new BlobSource(media) });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track || !(await track.canDecode())) return null;
    // Recorded WebM often reports no duration, so size the buffer from the take's known length.
    const length = Math.max(1, Math.ceil(durationSec * SAMPLE_RATE));
    const offline = new OfflineAudioContext(1, length, SAMPLE_RATE);
    const sink = new AudioBufferSink(track);
    for await (const { buffer, timestamp } of sink.buffers()) {
      const node = offline.createBufferSource();
      node.buffer = buffer;
      node.connect(offline.destination);
      if (timestamp >= durationSec) break;
      node.start(Math.max(0, timestamp));
    }
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0).slice();
  } finally {
    input.dispose();
  }
}

/** Transcribes a take on this device. Resolves with word-timed text in raw seconds. */
export async function transcribeTake(
  media: Blob,
  durationSec: number,
  onProgress: (progress: TranscribeProgress) => void,
  signal?: AbortSignal,
): Promise<Transcript> {
  onProgress({ stage: "audio" });
  const audio = await extractSpeechAudio(media, durationSec);
  if (!audio) throw new Error("This take has no audio to caption.");
  if (signal?.aborted) throw new DOMException("Cancelled", "AbortError");

  const worker = new Worker(new URL("./transcribe.worker.ts", import.meta.url), { type: "module" });
  try {
    return await new Promise<Transcript>((resolve, reject) => {
      signal?.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true });
      worker.addEventListener("error", (event) =>
        reject(new Error(event.message || "The speech model failed to start.")),
      );
      worker.addEventListener("message", (event: MessageEvent<WorkerMessage>) => {
        const message = event.data;
        if (message.type === "progress") {
          onProgress(
            message.stage === "download"
              ? { stage: "download", fraction: message.total > 0 ? message.loaded / message.total : 0 }
              : { stage: "transcribe" },
          );
        } else if (message.type === "result") {
          resolve({
            version: 1,
            model: "whisper-base",
            language: message.language,
            words: wordsFromChunks(message.chunks, durationSec),
          });
        } else {
          reject(new Error(message.message));
        }
      });
      worker.postMessage({ type: "transcribe", audio, language: null, modelHost: MODEL_HOST }, [audio.buffer]);
    });
  } finally {
    worker.terminate();
  }
}
