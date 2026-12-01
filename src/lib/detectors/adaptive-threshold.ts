/**
 * Suggests a gate threshold from a recording's own envelope: halfway (in dB)
 * between the noise floor (20th percentile) and the speech level (90th
 * percentile), clamped to a sane range. Pure and DOM-free.
 */
export function suggestThresholdDb(audioEnvelope: ArrayLike<number>): number | null {
  const values: number[] = [];
  for (let index = 0; index < audioEnvelope.length; index += 1) {
    const value = audioEnvelope[index];
    if (typeof value === "number" && Number.isFinite(value) && value > -119) values.push(value);
  }
  if (values.length < 20) return null;
  values.sort((a, b) => a - b);
  const floor = percentile(values, 0.2);
  const speech = percentile(values, 0.9);
  if (speech - floor < 6) return null;
  const midpoint = floor + (speech - floor) / 2;
  return Math.round(Math.min(-12, Math.max(-70, midpoint)));
}

function percentile(sorted: number[], p: number): number {
  const index = Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))));
  return sorted[index] ?? 0;
}
