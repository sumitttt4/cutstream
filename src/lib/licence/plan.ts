/**
 * What the free version and a Pro licence include. Pure, no DOM: the UI and
 * the exporter read these rules instead of checking plans inline.
 *
 * Free: recording, auto-cut, auto-zoom, captions, every editing tool and
 * unlimited exports up to 720p with a small "Made with CutStream" corner pill.
 * Pro (one-time licence key, no account): no watermark, 1080p and 4K, 3D tilt
 * and your own background images.
 */

import type { CaptureSource } from "@/lib/types";

export type Plan = "free" | "pro";

export type ProFeature =
  /** Exports without the "Made with CutStream" corner pill. */
  | "noWatermark"
  /** Exports above 720p: 1080p and 4K (never upscaled past the recording). */
  | "hdExport"
  /** Perspective tilt toward the zoom target during click zooms. */
  | "tilt"
  /** Your own image as the export background. */
  | "customBackgrounds";

export const PRO_FEATURES: Record<ProFeature, string> = {
  noWatermark: "No watermark",
  hdExport: "1080p and 4K exports",
  tilt: "3D tilt on click zooms",
  customBackgrounds: "Your own background images",
};

/** Tallest free export. */
export const FREE_MAX_HEIGHT = 720;
/** Tallest Pro export (4K UHD). */
export const PRO_MAX_HEIGHT = 2160;

export function hasFeature(plan: Plan, feature: ProFeature): boolean {
  // Every Pro feature ships with the one licence today; tiers would branch here.
  return plan === "pro" && feature in PRO_FEATURES;
}

/** Height cap for an export: 720p free, 4K with Pro. */
export function exportMaxHeight(plan: Plan): number {
  return hasFeature(plan, "hdExport") ? PRO_MAX_HEIGHT : FREE_MAX_HEIGHT;
}

/** Free exports carry the corner pill. */
export function watermarkRequired(plan: Plan): boolean {
  return !hasFeature(plan, "noWatermark");
}

/** Tilt applies with Pro; the scripted demo always shows it so anyone can see it. */
export function tiltAllowed(plan: Plan, source: CaptureSource | null | undefined): boolean {
  return hasFeature(plan, "tilt") || source === "demo";
}

/** Uploaded background images are Pro; the built-in scenes and shaders are free. */
export function customBackgroundAllowed(plan: Plan): boolean {
  return hasFeature(plan, "customBackgrounds");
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

/**
 * Pure: the licence key in a Dodo Payments checkout redirect
 * (`?payment_id=…&status=succeeded&license_key=KEY[,KEY2]`), or null when the
 * payment didn't succeed or no usable key is present. Only the first key counts.
 */
export function keyFromReturnUrl(search: string): string | null {
  const params = new URLSearchParams(search);
  const status = params.get("status");
  if (status && status !== "succeeded") return null;
  const key = normalizeKey((params.get("license_key") ?? "").split(",")[0] ?? "");
  return looksLikeKey(key) ? key : null;
}

/** Loose shape check before a network call: Dodo keys are long, without spaces. */
export function looksLikeKey(input: string): boolean {
  const key = normalizeKey(input);
  return key.length >= 16 && key.length <= 200 && !/\s/.test(key);
}
