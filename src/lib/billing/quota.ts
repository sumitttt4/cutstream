/**
 * Pure billing rules for exports. The server enforces these (a browser counter
 * is trivially reset); the client only uses them to explain limits.
 */
export type Plan = "free" | "lifetime";

/** Trimmed-video exports included with a free account, in total (not per month). */
export const FREE_EXPORTS = 3;
/** Free exports are rendered at most this tall; lifetime renders at source size. */
export const FREE_MAX_HEIGHT = 720;

export interface ExportAllowance {
  allowed: boolean;
  /** Free exports left after this check; null for unlimited plans. */
  remaining: number | null;
  /** Height cap for the render, or null for source resolution. */
  maxHeight: number | null;
}

export function exportAllowance(plan: Plan, usedCount: number): ExportAllowance {
  if (plan === "lifetime") return { allowed: true, remaining: null, maxHeight: null };
  const used = Math.max(0, Math.floor(usedCount));
  const remaining = Math.max(0, FREE_EXPORTS - used);
  return { allowed: remaining > 0, remaining, maxHeight: FREE_MAX_HEIGHT };
}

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
