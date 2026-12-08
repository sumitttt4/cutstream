/**
 * Keyboard-shortcut overlays (pure timing + one renderer for preview and
 * export). The extension reports only shortcut combos that include Ctrl or ⌘
 * (for example "⌘⇧P" or "Ctrl+S"), never plain keys or typed text; labels are
 * validated again here because they arrive from another page.
 */

export interface ShortcutPress {
  /** Raw take seconds. */
  t: number;
  label: string;
}

/** How long a shortcut stays on screen, and its fades. */
export const SHORTCUT_HOLD_SEC = 1.1;
const FADE_IN_SEC = 0.12;
const FADE_OUT_SEC = 0.25;

const MODS = "⌘⌃⌥⇧";
const KEY = "(?:[A-Z0-9]|F(?:[1-9]|1[0-2])|Space|Tab|Esc|Del|[↵⌫←→↑↓/\\\\,.;'\\[\\]\\-=`])";
const MAC = new RegExp(`^[${MODS}]{1,4}${KEY}$`);
const PC = new RegExp(`^(?:(?:Ctrl|Alt|Shift|Win)\\+){1,4}${KEY}$`);

/** True for a label the extension could have produced: modifiers + one key, nothing else. */
export function isShortcutLabel(label: unknown): label is string {
  if (typeof label !== "string" || label.length > 24) return false;
  if (MAC.test(label)) return label.includes("⌘") || label.includes("⌃");
  if (PC.test(label)) return label.includes("Ctrl+") || label.includes("Win+");
  return false;
}

/** The shortcut showing at raw time t (the latest press within the hold), with its opacity. */
export function shortcutAt(presses: readonly ShortcutPress[], t: number): { label: string; opacity: number } | null {
  let latest: ShortcutPress | null = null;
  for (const press of presses) {
    if (press.t > t) break;
    latest = press;
  }
  if (!latest) return null;
  const age = t - latest.t;
  if (age > SHORTCUT_HOLD_SEC) return null;
  const fadeIn = Math.min(1, age / FADE_IN_SEC);
  const fadeOut = Math.min(1, (SHORTCUT_HOLD_SEC - age) / FADE_OUT_SEC);
  return { label: latest.label, opacity: Math.max(0, Math.min(fadeIn, fadeOut)) };
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Draws the shortcut as a key-cap pill, centred at the bottom (or top, when captions sit at the bottom). */
export function drawShortcut(
  ctx: Ctx,
  rect: { x: number; y: number; width: number; height: number },
  label: string,
  opacity: number,
  position: "top" | "bottom",
  family = "ui-sans-serif, system-ui, sans-serif",
): void {
  if (opacity <= 0.01) return;
  const base = Math.min(rect.width, (rect.height * 16) / 9) / 1280;
  const size = Math.max(12, Math.round(34 * base));
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `700 ${size}px ${family}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(label).width + size * 1.3;
  const height = size * 1.9;
  const margin = rect.height * 0.07;
  const cx = rect.x + rect.width / 2;
  // Ease in from slightly below / above while fading in.
  const drift = (1 - opacity) * size * 0.4 * (position === "bottom" ? 1 : -1);
  const top = (position === "bottom" ? rect.y + rect.height - margin - height : rect.y + margin) + drift;
  ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
  ctx.shadowBlur = size * 0.6;
  ctx.shadowOffsetY = size * 0.12;
  ctx.fillStyle = "rgba(20, 20, 22, 0.9)";
  ctx.beginPath();
  ctx.roundRect(cx - width / 2, top, width, height, size * 0.4);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, cx, top + height / 2 + size * 0.04);
  ctx.restore();
}
