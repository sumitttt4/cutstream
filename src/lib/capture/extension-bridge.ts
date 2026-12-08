/**
 * Talks to the CutStream browser extension through its bridge content script
 * (window.postMessage). When the user shares a Chrome tab, that tab's tracker
 * has set a capture handle; we read it from the video track and ask the
 * extension to stream that tab's pointer events.
 */

import type { HudState } from "@/lib/capture/hud-state";
import type { RawPointerEvent } from "@/lib/zoom/pointer-track";

const PAGE = "cutstream-studio";
const EXT = "cutstream-extension";
const HANDLE_PREFIX = "cutstream:";

interface ExtensionMessage {
  source: typeof EXT;
  type: string;
  version?: string;
  events?: RawPointerEvent[];
  viewport?: { width: number; height: number };
  command?: string;
}

const isExtensionMessage = (event: MessageEvent): event is MessageEvent<ExtensionMessage> =>
  event.source === window && (event.data as ExtensionMessage | null)?.source === EXT;

const send = (message: Record<string, unknown>) =>
  window.postMessage({ source: PAGE, ...message }, window.location.origin);

/** Resolves the extension's version, or null if it isn't installed here. */
export function detectExtension(timeoutMs = 400): Promise<string | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent) => {
      if (!isExtensionMessage(event) || event.data.type !== "ready") return;
      cleanup();
      resolve(event.data.version ?? "unknown");
    };
    const timer = window.setTimeout(() => {
      cleanup();
      resolve(null);
    }, timeoutMs);
    const cleanup = () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
    };
    window.addEventListener("message", onMessage);
    send({ type: "hello" });
  });
}

interface CaptureHandleTrack extends MediaStreamTrack {
  getCaptureHandle?: () => { handle?: string } | null;
}

export interface PointerCapture {
  /** True once the extension confirmed it is tracking the shared tab. */
  readonly tracking: boolean;
  /** Stops listening and returns what was collected (null when nothing). */
  stop: () => { events: RawPointerEvent[]; viewport: { width: number; height: number } } | null;
}

/**
 * Starts collecting pointer events for the tab shared in `track`. Follows the
 * tab across navigations (each page has its own handle). Does nothing for
 * whole-screen or window shares, or when the extension isn't installed.
 */
export function startPointerCapture(track: MediaStreamTrack | undefined): PointerCapture {
  const events: RawPointerEvent[] = [];
  let viewport: { width: number; height: number } | null = null;
  let tracking = false;
  if (typeof window === "undefined" || !track) return { tracking, stop: () => null };
  const handleTrack = track as CaptureHandleTrack;

  const onMessage = (event: MessageEvent) => {
    if (!isExtensionMessage(event)) return;
    const data = event.data;
    if (data.type === "tracking") tracking = true;
    if (data.type === "unknown-tab" || data.type === "disconnected") tracking = false;
    if (data.type === "events" && Array.isArray(data.events)) {
      for (const item of data.events) events.push(item);
      if (data.viewport && !viewport) viewport = data.viewport;
    }
  };

  let subscribed: string | null = null;
  const subscribe = () => {
    const handle = handleTrack.getCaptureHandle?.()?.handle;
    if (!handle?.startsWith(HANDLE_PREFIX)) return;
    if (handle === subscribed && tracking) return;
    if (handle !== subscribed) tracking = false;
    subscribed = handle;
    send({ type: "subscribe", handle });
  };

  window.addEventListener("message", onMessage);
  track.addEventListener("capturehandlechange", subscribe);
  subscribe();
  // The handle can appear a moment after capture starts; keep asking until tracked.
  const retry = window.setInterval(subscribe, 1000);

  return {
    get tracking() {
      return tracking;
    },
    stop() {
      window.clearInterval(retry);
      window.removeEventListener("message", onMessage);
      track.removeEventListener("capturehandlechange", subscribe);
      send({ type: "unsubscribe" });
      if (events.length === 0 || !viewport) return null;
      return { events, viewport };
    },
  };
}

/** Commands the floating HUD in the recorded tab can send back to the studio. */
export type HudCommand = "retake" | "stop" | "pause";

const HUD_COMMANDS: readonly HudCommand[] = ["retake", "stop", "pause"];

/**
 * Updates the extension's recording HUD (toolbar badge timer, popup controls).
 * Send `{ recording: false }` when the take ends.
 */
export function sendHud(state: HudState | { recording: false }): void {
  if (typeof window === "undefined") return;
  send({ type: "hud", state });
}

/** Shows a short toast in the HUD, e.g. "Retake, -5 s". */
export function sendHudToast(text: string): void {
  if (typeof window === "undefined") return;
  send({ type: "hud-toast", text });
}

/** Listens for HUD buttons (and the X key in the recorded tab). Returns an unsubscribe function. */
export function onHudCommand(handler: (command: HudCommand) => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const onMessage = (event: MessageEvent) => {
    if (!isExtensionMessage(event) || event.data.type !== "command") return;
    const command = event.data.command as HudCommand;
    if (HUD_COMMANDS.includes(command)) handler(command);
  };
  window.addEventListener("message", onMessage);
  return () => window.removeEventListener("message", onMessage);
}
