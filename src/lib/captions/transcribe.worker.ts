/// <reference lib="webworker" />
/**
 * On-device speech to text: Whisper (base, 8-bit) through transformers.js,
 * running on WebAssembly in this worker so the page never stalls. The model
 * downloads once from Hugging Face and is cached by the browser; audio never
 * leaves the device.
 */

import { pipeline, env } from "@huggingface/transformers";

const MODEL = "onnx-community/whisper-base_timestamped";

env.allowLocalModels = false;
// ONNX Runtime's thread pool needs nested workers, which stall inside this worker;
// one thread is reliable and still several times faster than real time.
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1;

type Request = { type: "transcribe"; audio: Float32Array; language: string | null; modelHost: string | null };

export type WorkerMessage =
  | { type: "progress"; stage: "download"; loaded: number; total: number }
  | { type: "progress"; stage: "transcribe" }
  | {
      type: "result";
      chunks: Array<{ text: string; timestamp: [number | null, number | null] }>;
      language: string | null;
    }
  | { type: "error"; message: string };

const post = (message: WorkerMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(message);

// Aggregate per-file download progress into one number.
const files = new Map<string, { loaded: number; total: number }>();

self.addEventListener("message", async (event: MessageEvent<Request>) => {
  if (event.data?.type !== "transcribe") return;
  // Serve the model from your own storage or CDN instead of Hugging Face if you like:
  // same folder layout (<host>/<model>/resolve/main/…).
  if (event.data.modelHost) env.remoteHost = event.data.modelHost.replace(/\/?$/, "/");
  try {
    const transcriber = await pipeline("automatic-speech-recognition", MODEL, {
      dtype: "q8",
      device: "wasm",
      progress_callback: (info: { status: string; file?: string; loaded?: number; total?: number }) => {
        if (info.status !== "progress" || !info.file) return;
        files.set(info.file, { loaded: info.loaded ?? 0, total: info.total ?? 0 });
        let loaded = 0;
        let total = 0;
        for (const file of files.values()) {
          loaded += file.loaded;
          total += file.total;
        }
        post({ type: "progress", stage: "download", loaded, total });
      },
    });
    post({ type: "progress", stage: "transcribe" });
    const output = (await transcriber(event.data.audio, {
      return_timestamps: "word",
      chunk_length_s: 30,
      stride_length_s: 5,
      ...(event.data.language ? { language: event.data.language } : {}),
    })) as { chunks?: Array<{ text: string; timestamp: [number | null, number | null] }> };
    post({ type: "result", chunks: output.chunks ?? [], language: event.data.language });
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : String(error) });
  }
});
