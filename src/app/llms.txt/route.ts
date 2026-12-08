import {
  CONTACT_EMAIL,
  LICENSE_NAME,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  SOURCE_URL,
  SPONSOR_URL,
} from "@/lib/site";

/**
 * llms.txt: a plain-text brief for AI assistants and answer engines
 * (https://llmstxt.org), built from the same facts the site shows.
 */
export function GET(): Response {
  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a free, open-source (${LICENSE_NAME}) screen recorder that edits while you record. Capture, detection, editing and export all run locally in the browser; recordings are never uploaded. There are no accounts, no paid tier and no watermark.

## What it does

- Records the screen (or a window/tab), microphone and optionally a webcam bubble in the browser.
- While recording: silence and frozen (idle) screens are cut automatically and live; "Cut last 5 s" (X), "Manual cut" (M) and Pause (P) cut by hand.
- Stopping opens a review timeline that is already trimmed: skip-cut preview, restore any cut, drag cut edges to the frame, zoom, undo and redo.
- Captions made on the device (Whisper), burned in or exported as SRT, VTT and text.
- Crop, blur areas, speed-up sections, dithered and shader backgrounds, and 16:9, 9:16, 1:1 and 4:5 formats.
- With the Chrome extension: auto-zoom on clicks and typing, a smooth cursor and keyboard shortcut overlays for tab recordings.
- Exports MP4 (WebCodecs, fast in Chrome and Edge), WebM or GIF, plus an edit decision list (EDL).
- Takes are saved to the browser's private file system every second and recover after a crash.

## Price

- Free, with every feature included. Open source under the ${LICENSE_NAME} licence.${SPONSOR_URL ? `\n- Optional support: ${SPONSOR_URL}` : ""}

## Requirements

- Best in Chromium browsers (Chrome, Edge, Brave, Arc) with WebCodecs and the Origin Private File System.
- Other browsers fall back to slower real-time export where supported.

## Links

- [Home](${SITE_URL}/): overview, how it works, FAQ
- [Studio](${SITE_URL}/studio): the recorder (includes a scripted live demo)
- [Source code](${SOURCE_URL})
- [Privacy](${SITE_URL}/privacy), [Terms](${SITE_URL}/terms)
- Contact: ${CONTACT_EMAIL}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
