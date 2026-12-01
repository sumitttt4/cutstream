import type { ActiveCapture } from "@/lib/types";
import { activeSeconds, segmentAt, type DemoSegmentKind } from "@/lib/capture/demo-script";
import { CaptureError } from "@/lib/capture/errors";
import { watchAudioContext, watchTrack, releaseTrack } from "@/lib/capture/resources";

const WIDTH = 1280;
const HEIGHT = 720;
const CHARS_PER_SECOND = 18;
const HOLD_CHARS = CHARS_PER_SECOND * 2;

const LINES = [
  "function keepSpeech(levelDb: number) {",
  "  if (levelDb >= threshold) return true;",
  "  return false;",
  "}",
  "",
  "const session = openRecorder();",
  'session.on("silence", (span) => mark(span));',
  'session.on("idle", (span) => mark(span));',
  "session.stop();",
];

export function startDemoSimulator(): ActiveCapture {
  if (typeof document === "undefined") {
    throw new CaptureError("The live demo needs a browser.", "unavailable");
  }

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.position = "fixed";
  canvas.style.left = "-2000px";
  canvas.style.width = "1px";
  canvas.style.height = "1px";
  canvas.style.pointerEvents = "none";
  document.body.appendChild(canvas);

  const drawing = canvas.getContext("2d", { alpha: false });
  if (!drawing) {
    canvas.remove();
    throw new CaptureError("Could not start the demo canvas.", "failed");
  }

  const audio = new AudioContext();
  watchAudioContext(audio);
  void audio.resume();

  const destination = audio.createMediaStreamDestination();
  const voice = createVoice(audio, destination);
  const font = readMonoFont();

  let videoStream: MediaStream;
  try {
    videoStream = canvas.captureStream(30);
  } catch (error) {
    voice.stop();
    canvas.remove();
    void audio.close();
    throw new CaptureError(
      error instanceof Error ? error.message : "Could not capture the demo canvas.",
      "failed",
    );
  }

  const videoTrack = videoStream.getVideoTracks()[0];
  const audioTrack = destination.stream.getAudioTracks()[0];
  if (!videoTrack || !audioTrack) {
    videoTrack?.stop();
    audioTrack?.stop();
    voice.stop();
    canvas.remove();
    void audio.close();
    throw new CaptureError("The live demo did not produce audio and video.", "failed");
  }

  watchTrack(videoTrack);
  watchTrack(audioTrack);

  const stream = new MediaStream([videoTrack, audioTrack]);
  const startedAt = performance.now();
  let stopped = false;
  let raf = 0;
  let idleFrozen = false;

  const frame = (now: number) => {
    if (stopped) return;
    const elapsed = (now - startedAt) / 1000;
    const kind = segmentAt(elapsed);
    voice.setSpeaking(kind === "speak", elapsed);

    if (kind === "idle") {
      if (!idleFrozen) {
        paint(drawing, font, elapsed, kind);
        idleFrozen = true;
      }
    } else {
      idleFrozen = false;
      paint(drawing, font, elapsed, kind);
    }

    raf = requestAnimationFrame(frame);
  };

  paint(drawing, font, 0, "speak");
  raf = requestAnimationFrame(frame);

  return {
    source: "demo",
    stream,
    warning: null,
    stop() {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(raf);
      voice.stop();
      releaseTrack(videoTrack);
      releaseTrack(audioTrack);
      videoTrack.stop();
      audioTrack.stop();
      canvas.remove();
      void audio.close();
    },
  };
}

function createVoice(audio: AudioContext, destination: MediaStreamAudioDestinationNode) {
  const sampleRate = audio.sampleRate;
  const noiseBuffer = audio.createBuffer(1, sampleRate * 2, sampleRate);
  const samples = noiseBuffer.getChannelData(0);
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] = Math.random() * 2 - 1;
  }

  const noise = audio.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const tone = audio.createOscillator();
  tone.type = "sawtooth";
  tone.frequency.value = 140;

  const toneGain = audio.createGain();
  toneGain.gain.value = 0.45;

  const highpass = audio.createBiquadFilter();
  highpass.type = "highpass";
  highpass.frequency.value = 140;

  const band = audio.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1400;
  band.Q.value = 0.45;

  const voiceGain = audio.createGain();
  voiceGain.gain.value = 0;

  noise.connect(highpass);
  tone.connect(toneGain);
  toneGain.connect(highpass);
  highpass.connect(band);
  band.connect(voiceGain);
  voiceGain.connect(destination);

  noise.start();
  tone.start();

  return {
    setSpeaking(speaking: boolean, elapsed: number) {
      const syllable = Math.sin(elapsed * Math.PI * 8);
      const shaped = speaking ? Math.max(0, syllable) ** 1.4 : 0;
      // Speech peaks land around -24 dBFS, well above the -38 dBFS gate.
      const level = shaped * 3.6;
      voiceGain.gain.setTargetAtTime(level, audio.currentTime, 0.03);
      if (speaking) {
        const pitch = 128 + Math.sin(elapsed * 3.1) * 18;
        tone.frequency.setTargetAtTime(pitch, audio.currentTime, 0.05);
        band.frequency.setTargetAtTime(1100 + shaped * 900, audio.currentTime, 0.04);
      }
    },
    stop() {
      try {
        noise.stop();
      } catch {
        // Already stopped.
      }
      try {
        tone.stop();
      } catch {
        // Already stopped.
      }
      noise.disconnect();
      tone.disconnect();
      voiceGain.disconnect();
    },
  };
}

function paint(
  ctx: CanvasRenderingContext2D,
  font: string,
  elapsed: number,
  kind: DemoSegmentKind,
) {
  ctx.fillStyle = "#0c0c0e";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.fillStyle = "#161618";
  ctx.fillRect(0, 0, WIDTH, 52);

  ctx.font = `15px ${font}`;
  ctx.fillStyle = "#a1a1aa";
  ctx.fillText("session.ts", 28, 32);

  const label = kind === "speak" ? "speaking" : kind === "idle" ? "screen idle" : "pause";
  ctx.fillStyle = kind === "speak" ? "#4f6bff" : "#71717a";
  ctx.textAlign = "right";
  ctx.fillText(label, WIDTH - 28, 32);
  ctx.textAlign = "left";

  // Typing restarts after a short hold so long demos keep producing motion.
  const typed = Math.floor(activeSeconds(elapsed) * CHARS_PER_SECOND);
  const budget = Math.min(totalChars(), typed % (totalChars() + HOLD_CHARS));
  let remaining = budget;
  let cursorLine = 0;
  let cursorColumn = 0;
  let y = 112;

  ctx.font = `22px ${font}`;
  for (let index = 0; index < LINES.length; index += 1) {
    const line = LINES[index] ?? "";
    const take = Math.max(0, Math.min(line.length, remaining));
    remaining -= line.length;

    ctx.fillStyle = "#3f3f46";
    ctx.fillText(String(index + 1).padStart(2, "0"), 28, y);
    ctx.fillStyle = "#e4e4e7";
    ctx.fillText(line.slice(0, take), 84, y);

    cursorLine = index;
    cursorColumn = take;
    y += 40;
    if (take < line.length) break;
  }

  if (kind !== "idle" && Math.floor(elapsed * 2) % 2 === 0) {
    const shown = (LINES[cursorLine] ?? "").slice(0, cursorColumn);
    const caretX = 84 + ctx.measureText(shown).width + 3;
    const caretY = 112 + cursorLine * 40;
    ctx.fillStyle = "#4f6bff";
    ctx.fillRect(caretX, caretY - 18, 10, 22);
  }

  ctx.fillStyle = "#101012";
  ctx.fillRect(0, 640, WIDTH, 80);
  ctx.font = `16px ${font}`;
  ctx.fillStyle = "#a1a1aa";
  const footer =
    kind === "idle"
      ? "screen frozen"
      : kind === "speak"
        ? "voice on"
        : "voice quiet";
  ctx.fillText(footer, 28, 688);
}

function totalChars(): number {
  return LINES.reduce((sum, line) => sum + line.length, 0);
}

function readMonoFont(): string {
  const family = getComputedStyle(document.body).getPropertyValue("--font-geist-mono").trim();
  return family || "ui-monospace, monospace";
}
