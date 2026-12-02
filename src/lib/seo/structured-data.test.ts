import { describe, expect, it } from "vitest";
import { faqPage, howTo, jsonLdString, parsePrice, softwareApplication } from "@/lib/seo/structured-data";

describe("parsePrice", () => {
  it("reads simple price labels and never guesses", () => {
    expect(parsePrice("$69")).toEqual({ price: "69", currency: "USD" });
    expect(parsePrice("€49.50")).toEqual({ price: "49.50", currency: "EUR" });
    expect(parsePrice("One-time")).toBeNull();
  });
});

describe("softwareApplication", () => {
  it("lists a free offer and the Pro offer when the price is known", () => {
    const data = softwareApplication("$69", "https://x.test") as { offers: Array<{ price: string }> };
    expect(data.offers.map((offer) => offer.price)).toEqual(["0", "69"]);
  });

  it("omits the Pro offer without a real price", () => {
    const data = softwareApplication("One-time", "https://x.test") as { offers: unknown[] };
    expect(data.offers).toHaveLength(1);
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
