/**
 * AudioWorkletProcessor source for the loudness envelope.
 *
 * Off the main thread it folds every input channel to mono, runs a 2nd-order
 * 80 Hz Butterworth high-pass (RBJ biquad, Q = 1/sqrt(2)) to drop rumble and
 * DC, and posts one RMS dBFS value per hop: `{ hop, db }`.
 *
 * Shipped as a string so it loads through a Blob URL with no bundler config.
 */
export const ENVELOPE_PROCESSOR = "cutstream-envelope";

export const ENVELOPE_WORKLET_SOURCE = /* js */ `
class CutstreamEnvelope extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const hopSec = (options && options.processorOptions && options.processorOptions.hopSec) || 0.05;
    this.hopFrames = Math.max(1, Math.round(sampleRate * hopSec));
    this.hop = 0;
    this.count = 0;
    this.sumSquares = 0;

    const w0 = (2 * Math.PI * 80) / sampleRate;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.SQRT1_2);
    const a0 = 1 + alpha;
    this.b0 = (1 + cos) / 2 / a0;
    this.b1 = -(1 + cos) / a0;
    this.b2 = (1 + cos) / 2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
    this.x1 = 0; this.x2 = 0; this.y1 = 0; this.y2 = 0;

    this.stopped = false;
    this.port.onmessage = (event) => {
      if (event.data === "stop") this.stopped = true;
    };
  }

  process(inputs) {
    if (this.stopped) return false;
    const input = inputs[0];
    const channels = input ? input.length : 0;
    const frames = channels > 0 ? input[0].length : 128;

    for (let i = 0; i < frames; i += 1) {
      let x = 0;
      for (let c = 0; c < channels; c += 1) x += input[c][i];
      if (channels > 1) x /= channels;

      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x;
      this.y2 = this.y1; this.y1 = y;

      this.sumSquares += y * y;
      this.count += 1;
      if (this.count >= this.hopFrames) {
        const meanSquare = this.sumSquares / this.count;
        const db = meanSquare > 1e-12 ? 10 * Math.log10(meanSquare) : -120;
        this.port.postMessage({ hop: this.hop, db: Math.max(-120, db) });
        this.hop += 1;
        this.count = 0;
        this.sumSquares = 0;
      }
    }
    return true;
  }
}

registerProcessor("${"cutstream-envelope"}", CutstreamEnvelope);
`;
