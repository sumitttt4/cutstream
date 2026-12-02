/**
 * Draws one caption over the recording. Shared by the review preview and both
 * export paths, so what you see is what gets burned in.
 */

import type { CaptionPosition, CaptionStyle } from "@/lib/captions/captions";

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export interface CaptionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The UI font (Manrope via next/font), falling back to the system sans. */
export function captionFontFamily(): string {
  if (typeof document === "undefined") return "ui-sans-serif, system-ui, sans-serif";
  const family = getComputedStyle(document.body).fontFamily;
  return family || "ui-sans-serif, system-ui, sans-serif";
}

function wrap(ctx: Ctx, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

export function drawCaption(
  ctx: Ctx,
  rect: CaptionRect,
  text: string,
  style: CaptionStyle,
  position: CaptionPosition,
  family = captionFontFamily(),
): void {
  if (!text.trim()) return;
  const base = Math.min(rect.width, (rect.height * 16) / 9) / 1280;
  const size = Math.max(12, Math.round((style === "bold" ? 46 : style === "minimal" ? 32 : 36) * base));
  const weight = style === "bold" ? 800 : style === "minimal" ? 500 : 600;
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrap(ctx, text, rect.width * 0.8);
  const lineHeight = size * 1.25;
  const blockHeight = lines.length * lineHeight;
  const margin = rect.height * 0.07;
  const top = position === "top" ? rect.y + margin : rect.y + rect.height - margin - blockHeight;
  const cx = rect.x + rect.width / 2;

  lines.forEach((line, i) => {
    const y = top + lineHeight * (i + 0.5);
    if (style === "clean") {
      const width = ctx.measureText(line).width + size * 0.9;
      const height = lineHeight * 0.98;
      ctx.fillStyle = "rgba(0, 0, 0, 0.72)";
      ctx.beginPath();
      if ("roundRect" in ctx) ctx.roundRect(cx - width / 2, y - height / 2, width, height, size * 0.28);
      else (ctx as CanvasRenderingContext2D).rect(cx - width / 2, y - height / 2, width, height);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.fillText(line, cx, y);
    } else if (style === "bold") {
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(3, size * 0.16);
      ctx.strokeStyle = "#000000";
      ctx.strokeText(line, cx, y);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(line, cx, y);
    } else {
      ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
      ctx.shadowBlur = size * 0.35;
      ctx.shadowOffsetY = size * 0.05;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(line, cx, y);
    }
  });
  ctx.restore();
}
