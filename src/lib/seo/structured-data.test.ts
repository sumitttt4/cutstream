import { describe, expect, it } from "vitest";
import { faqPage, howTo, jsonLdString, priceNumber, softwareApplication } from "@/lib/seo/structured-data";

describe("softwareApplication", () => {
  it("offers a free plan and links the code", () => {
    const data = softwareApplication("https://x.test") as {
      offers: Array<{ price: string }>;
      isAccessibleForFree: boolean;
      codeRepository: string;
    };
    expect(data.offers).toHaveLength(1);
    expect(data.offers[0].price).toBe("0");
    expect(data.isAccessibleForFree).toBe(true);
    expect(data.codeRepository).toMatch(/^https:\/\//);
  });

  it("adds the Pro offer when its price is a plain number", () => {
    const data = softwareApplication("https://x.test", "$9") as { offers: Array<{ price: string; url: string }> };
    expect(data.offers).toHaveLength(2);
    expect(data.offers[1].price).toBe("9");
    expect(data.offers[1].url).toBe("https://x.test/pricing");
    expect(priceNumber("One-time")).toBeNull();
    expect(priceNumber("$15.50")).toBe("15.50");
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
