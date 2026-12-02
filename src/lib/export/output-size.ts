/**
 * Output size for a source frame under an optional height cap: never upscales,
 * keeps the aspect ratio, and rounds to even numbers (required by most encoders).
 */
export function cappedSize(width: number, height: number, maxHeight: number | null): { width: number; height: number } {
  const even = (value: number) => Math.max(2, Math.round(value / 2) * 2);
  if (!(width > 0) || !(height > 0)) return { width: 2, height: 2 };
  if (maxHeight === null || height <= maxHeight) return { width: even(width), height: even(height) };
  return { width: even((width * maxHeight) / height), height: even(maxHeight) };
}
