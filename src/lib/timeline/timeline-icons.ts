/**
 * Small stroked icons for the timeline canvas, as SVG path data on a 24-unit
 * grid (traced from Lucide, ISC). Path2D objects are built lazily in the browser.
 */

export type TimelineIcon = "scissors" | "mute" | "hourglass" | "retake" | "zoom" | "gauge" | "captions";

const PATHS: Record<TimelineIcon, string> = {
  scissors: "M9 6a3 3 0 1 1-6 0a3 3 0 1 1 6 0M8.12 8.12 12 12M20 4 8.12 15.88M9 18a3 3 0 1 1-6 0a3 3 0 1 1 6 0M14.8 14.8 20 20",
  mute: "M11 4.7v14.6L6 15H3V9h3zM16.5 14.5l5-5M16.5 9.5l5 5",
  hourglass: "M5 22h14M5 2h14M17 22v-4.2a2 2 0 0 0-.6-1.4L12 12l-4.4 4.4a2 2 0 0 0-.6 1.4V22M7 2v4.2a2 2 0 0 0 .6 1.4L12 12l4.4-4.4a2 2 0 0 0 .6-1.4V2",
  retake: "M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8M3 3v5h5",
  zoom: "M19 11a8 8 0 1 1-16 0a8 8 0 1 1 16 0M21 21l-4.35-4.35M11 8v6M8 11h6",
  gauge: "M12 14l4-4M3.34 19a10 10 0 1 1 17.32 0",
  captions: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM7 15h4M15 15h2M7 11h2M13 11h4",
};

const cache = new Map<TimelineIcon, Path2D>();

/** Strokes `icon` at (x, y) with the given size in CSS pixels. */
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  icon: TimelineIcon,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  if (typeof Path2D === "undefined") return;
  let path = cache.get(icon);
  if (!path) {
    path = new Path2D(PATHS[icon]);
    cache.set(icon, path);
  }
  const scale = size / 24;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.1;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke(path);
  ctx.restore();
}
