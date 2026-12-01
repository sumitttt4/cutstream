/**
 * Pure: reduces a dB envelope to one 0–1 peak per drawn column in a single pass,
 * so drawing never walks the whole envelope per frame. Cached by the caller.
 */
export function computePeaks(
  envelope: ArrayLike<number>,
  hopSec: number,
  rawSec: number,
  columns: number,
  floorDb = -60,
): Float32Array {
  const count = Math.max(0, Math.floor(columns));
  const peaks = new Float32Array(count);
  if (count === 0 || !(rawSec > 0) || !(hopSec > 0)) return peaks;
  peaks.fill(floorDb);
  const scale = (hopSec / rawSec) * count;
  for (let hop = 0; hop < envelope.length; hop += 1) {
    const value = envelope[hop];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    // A hop can span several columns when zoomed in; cover them all.
    const first = Math.min(count - 1, Math.floor(hop * scale));
    const last = Math.min(count - 1, Math.max(first, Math.ceil((hop + 1) * scale) - 1));
    for (let column = first; column <= last; column += 1) {
      if (value > (peaks[column] ?? floorDb)) peaks[column] = value;
    }
  }
  for (let column = 0; column < count; column += 1) {
    peaks[column] = Math.max(0, Math.min(1, ((peaks[column] ?? floorDb) - floorDb) / -floorDb));
  }
  return peaks;
}
