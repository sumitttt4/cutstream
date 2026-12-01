/**
 * Pure multi-resolution peak table. Level 0 holds one 0–1 level per envelope
 * hop; each next level halves the length by keeping the max of each pair.
 * Any time range is then answered by reading at most a few cells, so the
 * waveform redraws at any zoom without walking the envelope.
 */
export interface PeakPyramid {
  levels: Float32Array[];
}

export function buildPeakPyramid(envelope: ArrayLike<number>, floorDb = -60): PeakPyramid {
  const base = new Float32Array(envelope.length);
  for (let hop = 0; hop < envelope.length; hop += 1) {
    const value = envelope[hop];
    base[hop] =
      typeof value === "number" && Number.isFinite(value)
        ? Math.max(0, Math.min(1, (value - floorDb) / -floorDb))
        : 0;
  }
  const levels = [base];
  let current = base;
  while (current.length > 1) {
    const next = new Float32Array(Math.ceil(current.length / 2));
    for (let index = 0; index < next.length; index += 1) {
      next[index] = Math.max(current[index * 2] ?? 0, current[index * 2 + 1] ?? 0);
    }
    levels.push(next);
    current = next;
  }
  return { levels };
}

/** Max level over hops [from, to). */
export function peakRange(pyramid: PeakPyramid, from: number, to: number): number {
  const base = pyramid.levels[0];
  if (!base || base.length === 0) return 0;
  const a = Math.max(0, Math.floor(from));
  const b = Math.min(base.length, Math.max(a + 1, Math.ceil(to)));
  if (a >= base.length) return 0;
  const level = Math.min(pyramid.levels.length - 1, Math.max(0, Math.floor(Math.log2(Math.max(1, b - a))) - 1));
  const cells = pyramid.levels[level]!;
  const size = 2 ** level;
  let peak = 0;
  for (let index = Math.floor(a / size); index < Math.ceil(b / size); index += 1) {
    const value = cells[index] ?? 0;
    if (value > peak) peak = value;
  }
  return peak;
}
