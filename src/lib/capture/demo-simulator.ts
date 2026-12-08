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

/** What the demo voice says, word by word (for its captions). */
const NARRATION = (
  "Here is how CutStream keeps only the speech. Each frame we check the level against a threshold. " +
  "Quiet stretches get cut while you record, and frozen screens go too. " +
  "When you stop, the timeline is already trimmed, so you just export."
).split(" ");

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
    throw new CaptureError(error instanceof Error ? error.message : "Could not capture the demo canvas.", "failed");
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
      track(paint(drawing, font, elapsed, kind), kind);
    }
    if (kind === "speak") speak();

    raf = requestAnimationFrame(frame);
  };

  // Synthetic pointer data, as the browser extension would record it, so the
  // demo can show auto-zoom: a click on each new line, typing at the caret,
  // a pointer drifting near the caret, and a save shortcut as each stretch of speech begins.
  const pointer: Array<{ at: number; x: number; y: number; kind: 0 | 1 | 2 | 5; label?: string }> = [];
  let lastCaretX = -1;
  let lastLine = -1;
  let lastEventAt = 0;
  let lastKind: DemoSegmentKind | null = null;
  const track = (caret: { x: number; y: number; line: number }, kind: DemoSegmentKind) => {
    const at = Date.now();
    // A save shortcut as each stretch of speech begins (kept media, so it shows in the edit).
    if (kind === "speak" && lastKind !== "speak") {
      pointer.push({ at, x: caret.x / WIDTH, y: caret.y / HEIGHT, kind: 5, label: "⌘S" });
    }
    lastKind = kind;
    if (at - lastEventAt < 120) return;
    lastEventAt = at;
    const x = caret.x / WIDTH;
    const y = caret.y / HEIGHT;
    pointer.push({ at, x: Math.min(1, x + 0.03), y: Math.min(1, y + 0.05), kind: 0 });
    if (caret.line !== lastLine) {
      pointer.push({ at, x: x + 0.02, y, kind: 1 });
      lastLine = caret.line;
    } else if (kind === "speak" && caret.x !== lastCaretX) {
      pointer.push({ at, x, y, kind: 2 });
    }
    lastCaretX = caret.x;
  };

  // The words the demo voice "says", so captions can be shown without a speech model.
  const spoken: Array<{ at: number; duration: number; text: string }> = [];
  let nextWordAt = 0;
  let wordIndex = 0;
  const speak = () => {
    const at = Date.now();
    if (at < nextWordAt) return;
    const text = NARRATION[wordIndex % NARRATION.length];
    const duration = 0.18 + text.length * 0.035;
    spoken.push({ at, duration, text });
    wordIndex += 1;
    nextWordAt = at + duration * 1000 + 70;
  };

  paint(drawing, font, 0, "speak");
  raf = requestAnimationFrame(frame);

  return {
    source: "demo",
    stream,
    warning: null,
    spokenWords: () => [...spoken],
    pointerEvents: () => (pointer.length ? { events: [...pointer], viewport: { width: WIDTH, height: HEIGHT } } : null),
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
): { x: number; y: number; line: number } {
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

  const shown = (LINES[cursorLine] ?? "").slice(0, cursorColumn);
  const caretX = 84 + ctx.measureText(shown).width + 3;
  const caretY = 112 + cursorLine * 40;
  if (kind !== "idle" && Math.floor(elapsed * 2) % 2 === 0) {
    ctx.fillStyle = "#4f6bff";
    ctx.fillRect(caretX, caretY - 18, 10, 22);
  }

  ctx.fillStyle = "#101012";
  ctx.fillRect(0, 640, WIDTH, 80);
  ctx.font = `16px ${font}`;
  ctx.fillStyle = "#a1a1aa";
  const footer = kind === "idle" ? "screen frozen" : kind === "speak" ? "voice on" : "voice quiet";
  ctx.fillText(footer, 28, 688);
  return { x: caretX, y: caretY - 7, line: cursorLine };
}

function totalChars(): number {
  return LINES.reduce((sum, line) => sum + line.length, 0);
}

function readMonoFont(): string {
  const family = getComputedStyle(document.body).getPropertyValue("--font-geist-mono").trim();
  return family || "ui-monospace, monospace";
}
