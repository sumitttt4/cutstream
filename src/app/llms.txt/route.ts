import {
  CONTACT_EMAIL,
  LICENSE_NAME,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  REFUND_DAYS,
  SOURCE_URL,
} from "@/lib/site";
import { PRO_PRICE_LABEL, PRO_REGULAR_PRICE_LABEL } from "@/lib/licence/client";

/**
 * llms.txt: a plain-text brief for AI assistants and answer engines
 * (https://llmstxt.org), built from the same facts the site shows.
 */
export function GET(): Response {
  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a browser screen recorder that edits while you record and frames the result as a studio launch video. Capture, detection, editing and export all run locally in the browser; recordings are never uploaded. There are no accounts. The source code is published under the ${LICENSE_NAME} licence.

## What it does

- Records the screen (or a window/tab), microphone and optionally a webcam bubble in the browser.
- While recording: silence and frozen (idle) screens are cut automatically and live; "Cut last 5 s" (X), "Manual cut" (M) and Pause (P) cut by hand.
- Stopping opens a review timeline that is already trimmed: skip-cut preview, restore any cut, drag cut edges to the frame, zoom, undo and redo.
- Captions made on the device (Whisper), burned in or exported as SRT, VTT and text.
- Crop, blur areas, speed-up sections, dithered and shader backgrounds, and 16:9, 9:16, 1:1 and 4:5 formats.
- With the Chrome extension: auto-zoom on clicks and typing, a smooth cursor and keyboard shortcut overlays for tab recordings, plus a recording HUD (toolbar timer, retake, pause and stop hotkeys).
- Framing: studio backdrops, padding, rounded corners, shadow, a macOS-style window frame and (Pro) 3D tilt toward the zoom target.
- Exports MP4 (WebCodecs, fast in Chrome and Edge), WebM or GIF, plus an edit decision list (EDL).
- Takes are saved to the browser's private file system every second and recover after a crash.

## Price

- Free: unlimited recordings, auto-cut, auto-zoom and every editing tool; exports up to 720p with a small "Made with CutStream" corner pill.
- Lifetime Pro: ${PRO_PRICE_LABEL} once${PRO_REGULAR_PRICE_LABEL && PRO_REGULAR_PRICE_LABEL !== PRO_PRICE_LABEL ? ` (early-bird, regularly ${PRO_REGULAR_PRICE_LABEL})` : ""}. A licence key (no account) removes the watermark and unlocks 1080p and 4K MP4, 3D tilt and custom background images. ${REFUND_DAYS}-day refund.

## Requirements

- Best in Chromium browsers (Chrome, Edge, Brave, Arc) with WebCodecs and the Origin Private File System.
- Other browsers fall back to slower real-time export where supported.

## Links

- [Home](${SITE_URL}/): overview, how it works, FAQ
- [Studio](${SITE_URL}/studio): the recorder (includes a scripted live demo)
- [Pricing](${SITE_URL}/pricing), [Refunds](${SITE_URL}/refunds)
- [Source code](${SOURCE_URL})
- [Privacy](${SITE_URL}/privacy), [Terms](${SITE_URL}/terms)
- Contact: ${CONTACT_EMAIL}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
