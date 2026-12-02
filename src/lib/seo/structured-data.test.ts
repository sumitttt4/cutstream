import { describe, expect, it } from "vitest";
import { faqPage, howTo, jsonLdString, softwareApplication } from "@/lib/seo/structured-data";

describe("softwareApplication", () => {
  it("is free, open source and links the code", () => {
    const data = softwareApplication("https://x.test") as {
      offers: { price: string };
      isAccessibleForFree: boolean;
      codeRepository: string;
    };
    expect(data.offers.price).toBe("0");
    expect(data.isAccessibleForFree).toBe(true);
    expect(data.codeRepository).toMatch(/^https:\/\//);
  });
});

describe("faqPage / howTo", () => {
  it("maps visible content to schema.org types", () => {
    const faq = faqPage([{ q: "Q?", a: "A." }]) as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(faq.mainEntity[0]).toMatchObject({ name: "Q?", acceptedAnswer: { text: "A." } });
    const steps = howTo("Do it", [{ title: "One", body: "First" }]) as { step: Array<{ position: number }> };
    expect(steps.step[0].position).toBe(1);
  });
});

describe("jsonLdString", () => {
  it("escapes < so the payload can't break out of its script tag", () => {
    expect(jsonLdString({ a: "</script><b>" })).not.toContain("<");
  });
});
