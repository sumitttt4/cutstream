/**
 * Output shape for exports: the source's own, landscape, vertical, square or
 * portrait. "Fit" shows the whole recording on the background; "fill" crops it
 * to the shape and follows the action. Pure geometry, shared by the review
 * preview and the exporter.
 */

import { cappedSize } from "@/lib/export/output-size";

export type OutputAspect = "source" | "16:9" | "9:16" | "1:1" | "4:5";
export type FitMode = "fit" | "fill";

export interface ExportLayout {
  aspect: OutputAspect;
  fit: FitMode;
}

export const DEFAULT_EXPORT_LAYOUT: ExportLayout = { aspect: "source", fit: "fill" };

export const OUTPUT_ASPECTS: Array<{ id: OutputAspect; label: string }> = [
  { id: "source", label: "Original" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
  { id: "1:1", label: "1:1" },
  { id: "4:5", label: "4:5" },
];

/** Width ÷ height of the output. */
export function aspectRatio(aspect: OutputAspect, sourceWidth: number, sourceHeight: number): number {
  if (aspect === "source") return sourceHeight > 0 ? sourceWidth / sourceHeight : 16 / 9;
  const [w, h] = aspect.split(":").map(Number);
  return w / h;
}

/**
 * Output pixel size: the source size for "source"; otherwise the shape with its
 * short side matching the source's (at most 1080), then the plan's height cap.
 */
export function outputSize(
  sourceWidth: number,
  sourceHeight: number,
  aspect: OutputAspect,
  maxHeight: number | null,
): { width: number; height: number } {
  if (aspect === "source") return cappedSize(sourceWidth, sourceHeight, maxHeight);
  const ratio = aspectRatio(aspect, sourceWidth, sourceHeight);
  const short = Math.min(Math.max(2, Math.min(sourceWidth, sourceHeight)), 1080);
  const width = ratio >= 1 ? short * ratio : short;
  const height = ratio >= 1 ? short : short / ratio;
  return cappedSize(width, height, maxHeight);
}

export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The part of the source to show for "fill": the largest window with the
 * output's shape inside `view` (the auto-zoom view, or the whole frame),
 * centred on the focus point as far as the view allows. Normalised 0 … 1.
 */
export function fillWindow(
  view: NormRect,
  sourceWidth: number,
  sourceHeight: number,
  outputRatio: number,
  focus: { x: number; y: number },
): NormRect {
  const viewRatio = (view.w * sourceWidth) / Math.max(1e-9, view.h * sourceHeight);
  if (Math.abs(viewRatio - outputRatio) < 1e-6) return view;
  if (viewRatio > outputRatio) {
    const w = (view.h * sourceHeight * outputRatio) / sourceWidth;
    const x = clamp(focus.x - w / 2, view.x, view.x + view.w - w);
    return { x, y: view.y, w, h: view.h };
  }
  const h = (view.w * sourceWidth) / (outputRatio * sourceHeight);
  const y = clamp(focus.y - h / 2, view.y, view.y + view.h - h);
  return { x: view.x, y, w: view.w, h };
}

export const FULL_VIEW: NormRect = { x: 0, y: 0, w: 1, h: 1 };

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}
