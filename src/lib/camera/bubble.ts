/**
 * The webcam bubble: where the camera sits over the recording, and how it is
 * cropped. Pure geometry, shared by the review preview and the exporter.
 */

export type BubbleShape = "circle" | "rounded" | "square";
export type BubbleCorner = "bottom-right" | "bottom-left" | "top-right" | "top-left";

export interface CameraLayout {
  /** Show the camera in the preview and the export. */
  enabled: boolean;
  shape: BubbleShape;
  /** Bubble height as a fraction of the recording's height. */
  size: number;
  corner: BubbleCorner;
}

export const DEFAULT_CAMERA_LAYOUT: CameraLayout = {
  enabled: true,
  shape: "circle",
  size: 0.26,
  corner: "bottom-right",
};
export const BUBBLE_SIZE_LIMITS = [0.12, 0.45] as const;

export interface BubbleRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

/** Bubble rectangle inside `rect` (where the recording is drawn), with its corner radius. */
export function bubbleRect(
  rect: { x: number; y: number; width: number; height: number },
  layout: CameraLayout,
): BubbleRect {
  const size = Math.round(rect.height * clamp(layout.size, BUBBLE_SIZE_LIMITS[0], BUBBLE_SIZE_LIMITS[1]));
  const width = layout.shape === "circle" ? size : Math.round(size * (4 / 3));
  const height = size;
  const margin = Math.round(Math.min(rect.width, rect.height) * 0.035);
  const right = layout.corner.endsWith("right");
  const bottom = layout.corner.startsWith("bottom");
  return {
    x: right ? rect.x + rect.width - margin - width : rect.x + margin,
    y: bottom ? rect.y + rect.height - margin - height : rect.y + margin,
    width,
    height,
    radius:
      layout.shape === "circle"
        ? size / 2
        : layout.shape === "rounded"
          ? Math.round(size * 0.18)
          : Math.round(size * 0.04),
  };
}

/** Source crop that fills the bubble without stretching (centred cover). */
export function coverCrop(
  sourceWidth: number,
  sourceHeight: number,
  targetWidth: number,
  targetHeight: number,
): { sx: number; sy: number; sw: number; sh: number } {
  const target = targetWidth / targetHeight;
  const source = sourceWidth / sourceHeight;
  if (source > target) {
    const sw = sourceHeight * target;
    return { sx: (sourceWidth - sw) / 2, sy: 0, sw, sh: sourceHeight };
  }
  const sh = sourceWidth / target;
  return { sx: 0, sy: (sourceHeight - sh) / 2, sw: sourceWidth, sh };
}

/** Camera media time for a raw take time (the camera starts slightly after the screen). */
export function cameraTime(rawSec: number, offsetSec: number): number {
  return Math.max(0, rawSec - offsetSec);
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
