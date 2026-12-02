import { PRO_PRICE_LABEL } from "@/lib/licence/client";
import { PRO_FEATURES } from "@/lib/licence/plan";
import { CONTACT_EMAIL, REFUND_DAYS, SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";


/**
 * llms.txt: a plain-text brief for AI assistants and answer engines
 * (https://llmstxt.org), built from the same facts the site shows.
 */
export function GET(): Response {
  const pro = Object.values(PRO_FEATURES)
    .map((feature) => `- ${feature}`)
    .join("\n");
  const body = `# ${SITE_NAME}

> ${SITE_DESCRIPTION}

${SITE_NAME} is a browser-based screen recorder that edits while you record. Capture, detection, editing and export all run locally in the browser; recordings are never uploaded. There are no accounts.

## What it does

- Records the screen (or a window/tab) and microphone in the browser.
- While recording: "Cut last 5 s" (X) drops a fumbled take, "Manual cut" (M) marks a section to remove.
- With Pro, silence and frozen (idle) screens are cut automatically and live, as you record.
- Stopping opens a review timeline that is already trimmed: skip-cut preview, restore any cut, drag cut edges to the frame, zoom, undo and redo.
- Exports the trimmed video as MP4 (WebCodecs, fast in Chrome and Edge) or WebM, plus an edit decision list (EDL).
- Takes are saved to the browser's private file system every second and recover after a crash.

## Pricing

- Free: recording, manual editing and unlimited full-resolution exports, no watermark, no account.
- Pro: one-time licence${PRO_PRICE_LABEL.startsWith("$") || PRO_PRICE_LABEL.startsWith("€") || PRO_PRICE_LABEL.startsWith("£") ? ` (${PRO_PRICE_LABEL})` : ""}, not a subscription. Activated with a licence key in up to 3 browsers. Adds:
${pro}
- ${REFUND_DAYS}-day no-questions-asked refund. Payments, tax and licence keys are handled by Polar (merchant of record).

## Requirements

- Best in Chromium browsers (Chrome, Edge, Brave, Arc) with WebCodecs and the Origin Private File System.
- Other browsers fall back to slower real-time export where supported.

## Links

- [Home](${SITE_URL}/): overview, how it works, FAQ
- [Studio](${SITE_URL}/studio): the recorder (includes a scripted live demo that shows auto-cut)
- [Pricing](${SITE_URL}/pricing): Free vs Pro licence
- [Privacy](${SITE_URL}/privacy), [Terms](${SITE_URL}/terms), [Refunds](${SITE_URL}/refunds)
- Contact: ${CONTACT_EMAIL}
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
