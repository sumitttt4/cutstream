/**
 * schema.org structured data (JSON-LD) for search engines and AI answer engines.
 * Pure builders: pages pass their own visible content so the markup always
 * matches what people see.
 */

import { LICENSE_NAME, SITE_DESCRIPTION, SITE_NAME, SITE_URL, SOURCE_URL } from "@/lib/site";

export interface QA {
  q: string;
  a: string;
}

type JsonLd = Record<string, unknown>;

/** Pro's price as a number for schema.org ("$9" → "9"); null when it isn't a plain price. */
export function priceNumber(label: string): string | null {
  const match = /^\s*\$?\s*(\d+(?:\.\d{1,2})?)\s*$/.exec(label);
  return match ? match[1] : null;
}

export function softwareApplication(url = SITE_URL, proPriceLabel = ""): JsonLd {
  const proPrice = priceNumber(proPriceLabel);
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    description: SITE_DESCRIPTION,
    url,
    applicationCategory: "MultimediaApplication",
    applicationSubCategory: "Screen recorder and video editor",
    operatingSystem: "Any (web browser; best in Chrome and Edge)",
    browserRequirements: "Requires a Chromium browser with WebCodecs for fast export",
    isAccessibleForFree: true,
    license: `https://opensource.org/licenses/${LICENSE_NAME}`,
    codeRepository: SOURCE_URL,
    featureList: [
      "Screen, microphone and webcam recording in the browser",
      "Live silence and idle-screen cutting while you record",
      "Manual cuts and pause while recording: Cut last 5 s, Manual cut, Pause",
      "Review timeline with trim, zoom, undo and redo",
      "Unlimited 720p MP4, WebM and GIF export with WebCodecs; Pro removes the watermark and adds 1080p and 4K",
      "Vertical, square and 4:5 formats, crop, blur areas and speed-up sections",
      "Edit decision list (EDL) export",
      "Studio backdrops, macOS-style window frame and 3D tilt on click zooms",
      "On-device captions with SRT and VTT export",
      "Auto-zoom on clicks and typing with a smooth cursor and shortcut overlays, via the Chrome extension",
      "Recordings never leave the browser",
    ],
    offers: [
      { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD", url: `${url}/studio` },
      ...(proPrice
        ? [
            {
              "@type": "Offer",
              name: "Pro lifetime licence",
              price: proPrice,
              priceCurrency: "USD",
              url: `${url}/pricing`,
            },
          ]
        : []),
    ],
    publisher: { "@type": "Organization", name: SITE_NAME, url },
  };
}

export function organization(url = SITE_URL): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url,
    logo: `${url}/icon.svg`,
  };
}

export function webSite(url = SITE_URL): JsonLd {
  return { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, url, description: SITE_DESCRIPTION };
}

export function faqPage(items: readonly QA[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map((item) => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: item.a },
    })),
  };
}

export function howTo(name: string, steps: readonly { title: string; body: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name,
    step: steps.map((step, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      name: step.title,
      text: step.body,
    })),
  };
}

/** Serialises for a <script type="application/ld+json">, escaping "<" so content can't close the tag. */
export function jsonLdString(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
