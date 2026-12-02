/**
 * What the free version and a Pro licence include. Pure, no DOM: the UI and
 * the analysis read these rules instead of checking plans inline.
 *
 * Free: record, manual editing (Cut here, Cut last 5 s, Manual cut, trims) and
 * unlimited exports. Pro (one-time licence): automatic edits and premium tools.
 */

import type { CaptureSource } from "@/lib/types";

export type Plan = "free" | "pro";

export type ProFeature =
  /** Silence and idle-screen cuts, live while recording and in review. */
  | "autoCut"
  /** Suggest a silence threshold from the take. */
  | "autoThreshold"
  /** Dithered wallpapers, uploads and framing behind exports. */
  | "backgrounds"
  /** Zoom on clicks and typing, plus a smooth cursor (tab recordings via the extension). */
  | "autoZoom"
  /** On-device captions: burned in, or exported as SRT, VTT and text. */
  | "captions";

export const PRO_FEATURES: Record<ProFeature, string> = {
  autoCut: "Auto-cut silence and idle screens",
  autoThreshold: "Auto threshold",
  backgrounds: "Export backgrounds and framing",
  autoZoom: "Auto-zoom and smooth cursor for tab recordings",
  captions: "Captions from your voice, made on your device",
};

/** Captions apply with Pro; the demo always shows them. */
export function captionsAllowed(plan: Plan, source: CaptureSource | null | undefined): boolean {
  return hasFeature(plan, "captions") || source === "demo";
}

/** Auto-zoom applies with Pro; the demo always shows it, like auto-cut. */
export function autoZoomAllowed(plan: Plan, source: CaptureSource | null | undefined): boolean {
  return hasFeature(plan, "autoZoom") || source === "demo";
}

export function hasFeature(plan: Plan, feature: ProFeature): boolean {
  // Every Pro feature ships with the one licence today; tiers would branch here.
  return plan === "pro" && feature in PRO_FEATURES;
}

/**
 * Whether automatic cuts apply to a take. The scripted demo always shows them,
 * so anyone can see what Pro does before buying.
 */
export function autoCutAllowed(plan: Plan, source: CaptureSource | null | undefined): boolean {
  return hasFeature(plan, "autoCut") || source === "demo";
}

/** A licence check stays trusted offline for this long after the last successful one. */
export const LICENCE_GRACE_MS = 14 * 24 * 60 * 60 * 1000;
/** Re-check with the server at most this often. */
export const LICENCE_RECHECK_MS = 24 * 60 * 60 * 1000;

export interface StoredLicence {
  key: string;
  activationId: string;
  /** Epoch ms of the last successful server validation. */
  validatedAt: number;
}

/** Plan implied by a stored licence at `now`, before (or without) a fresh server check. */
export function planFromStored(licence: StoredLicence | null, now: number): Plan {
  if (!licence) return "free";
  return now - licence.validatedAt <= LICENCE_GRACE_MS ? "pro" : "free";
}

export function needsRecheck(licence: StoredLicence | null, now: number): boolean {
  return licence !== null && now - licence.validatedAt >= LICENCE_RECHECK_MS;
}

/** Trims whitespace and quotes people paste along with a key. */
export function normalizeKey(input: string): string {
  return input
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim();
}

/** Loose shape check before a network call: Polar keys are long, without spaces. */
export function looksLikeKey(input: string): boolean {
  const key = normalizeKey(input);
  return key.length >= 16 && key.length <= 200 && !/\s/.test(key);
}
