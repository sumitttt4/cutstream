/**
 * schema.org structured data (JSON-LD) for search engines and AI answer engines.
 * Pure builders: pages pass their own visible content so the markup always
 * matches what people see.
 */

import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site";

export interface QA {
  q: string;
  a: string;
}

type JsonLd = Record<string, unknown>;

/** "$69" → { price: "69", currency: "USD" }; anything else → null (price omitted, never guessed). */
export function parsePrice(label: string): { price: string; currency: string } | null {
  const match = /^\s*(\$|€|£)\s*(\d+(?:\.\d{1,2})?)\s*$/.exec(label);
  if (!match) return null;
  const currency = match[1] === "€" ? "EUR" : match[1] === "£" ? "GBP" : "USD";
  return { price: match[2], currency };
}

export function softwareApplication(proPriceLabel: string, url = SITE_URL): JsonLd {
  const pro = parsePrice(proPriceLabel);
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
    featureList: [
      "Screen and microphone recording in the browser",
      "Live silence and idle-screen cutting while you record (Pro)",
      "Manual cuts during recording: Cut last 5 s, Manual cut",
      "Review timeline with trim, zoom, undo and redo",
      "Unlimited MP4 export with WebCodecs, no watermark",
      "Edit decision list (EDL) export",
      "Dithered export backgrounds (Pro)",
      "On-device captions with SRT and VTT export (Pro)",
      "Auto-zoom on clicks and typing with a smooth cursor, via the Chrome extension (Pro)",
      "Recordings never leave the browser",
    ],
    offers: [
      { "@type": "Offer", name: "Free", price: "0", priceCurrency: pro?.currency ?? "USD", url: `${url}/studio` },
      ...(pro
        ? [
            {
              "@type": "Offer",
              name: "Pro licence (one-time)",
              price: pro.price,
              priceCurrency: pro.currency,
              url: `${url}/pricing`,
              description: "One-time payment, no subscription. Unlocks auto-cut and premium features.",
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
