import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_LINKS } from "@/components/legal-page";
import { REFUND_DAYS } from "@/lib/site";
import { Check } from "lucide-react";
import { PricingCta } from "@/components/pricing-cta";
import { JsonLd } from "@/components/json-ld";
import { PRO_PRICE_LABEL } from "@/lib/licence/client";
import { faqPage, softwareApplication } from "@/lib/seo/structured-data";
import { buttonLinkProps } from "@/components/ui/button";
import { LogoMark } from "@/components/logo";

export const metadata: Metadata = {
  title: "Pricing | CutStream",
  description: "Free to record, edit and export. A one-time Pro licence adds auto-cut and premium tools.",
  alternates: { canonical: "/pricing" },
};

const FREE = [
  "Record your screen + mic, or try the live demo",
  "Cut by hand while you record: Cut last 5 s, Manual cut",
  "Full review timeline: Cut here, trim, zoom, undo",
  "Crop, blur areas and speed-up sections",
  "Pause and resume while you record",
  "Webcam bubble: circle, rounded or square, in any corner",
  "Unlimited exports at full resolution, no watermark",
  "Vertical, square and 4:5 formats, plus GIF export",
  "EDL and raw-take downloads",
  "No account. Everything stays in your browser",
];

const PRO = [
  "Everything in Free",
  "Auto-cut silence and idle screens, live while you record",
  "Captions from your voice, made on your device, plus SRT and VTT files",
  "Tunable rules and auto threshold for each take",
  "Export backgrounds: dithered scenes or your own image",
  "Auto-zoom on clicks and typing, a smooth cursor and shortcut overlays (Chrome extension)",
  "Every future Pro feature",
];

const FAQ = [
  {
    q: "Is it really one payment?",
    a: "Yes. Pro is a one-time licence, not a subscription. Pay once and it's yours, including future updates.",
  },
  {
    q: "How do I activate Pro?",
    a: "After checkout you get a licence key by email. In the studio, choose Get Pro and paste it. Use it in up to 3 browsers, and move it by deactivating one.",
  },
  {
    q: "Where do my recordings go?",
    a: "Nowhere. Recording, cutting and rendering all happen in your browser. There are no accounts; activating Pro only checks your key.",
  },
  {
    q: "Who handles payment?",
    a: "Polar, our merchant of record. It processes the payment and handles sales tax, VAT and invoices. Your receipt and key are in Polar's customer portal.",
  },
];

export default function PricingPage() {
  return (
    <main className="min-h-dvh bg-canvas px-4 py-10 text-ink sm:px-6 sm:py-16">
      <JsonLd data={[softwareApplication(PRO_PRICE_LABEL), faqPage(FAQ)]} />
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-12">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="-my-1 flex items-center gap-3 py-1">
            <LogoMark size={22} />
            <span className="text-[15px] font-bold tracking-[-0.02em]">CutStream</span>
          </Link>
          <Link href="/studio" {...buttonLinkProps("outline")}>
            Open the studio
          </Link>
        </header>

        <section className="flex flex-col gap-3 text-center">
          <h1 className="text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl">
            Free to record, edit and export.
            <br className="hidden sm:block" /> Pay once for auto-cut.
          </h1>
          <p className="mx-auto max-w-xl text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
            Exports are unlimited on every plan. Pro is a one-time licence that cuts silence and frozen screens for you
            while you record.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2" aria-label="Plans">
          <article className="flex flex-col gap-5 rounded-panel border border-hairline bg-surface p-6">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">Free</h2>
              <p className="font-num text-3xl font-semibold tabular-nums">$0</p>
              <p className="text-sm text-muted-foreground">Forever. No account, no watermark.</p>
            </div>
            <PlanList items={FREE} />
            <Link href="/studio" {...buttonLinkProps("outline", "lg", "mt-auto w-full")}>
              Start recording
            </Link>
          </article>

          <article className="relative flex flex-col gap-5 rounded-panel border border-primary/60 bg-surface p-6 shadow-[0_0_0_1px_rgba(79,107,255,0.25),0_24px_60px_rgba(79,107,255,0.12)]">
            <span className="absolute right-5 top-5 rounded-full border border-amber/40 bg-amber/10 px-2.5 py-0.5 text-[11px] font-semibold text-amber">
              Pay once
            </span>
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">Pro licence</h2>
              <p className="font-num text-3xl font-semibold tabular-nums">{PRO_PRICE_LABEL}</p>
              <p className="text-sm text-muted-foreground">One payment. Up to 3 browsers.</p>
            </div>
            <PlanList items={PRO} accent />
            <div className="mt-auto">
              <PricingCta />
            </div>
          </article>
        </section>

        <section className="grid gap-x-10 gap-y-6 md:grid-cols-2" aria-label="Questions">
          {FAQ.map((item) => (
            <div key={item.q} className="flex flex-col gap-1.5">
              <h3 className="text-sm font-semibold">{item.q}</h3>
              <p className="text-sm leading-6 text-muted-foreground">{item.a}</p>
            </div>
          ))}
        </section>
        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-6 text-sm text-muted-foreground">
          <p>One payment. {REFUND_DAYS}-day refund, no questions asked.</p>
          <nav aria-label="Legal" className="-mx-2 flex items-center">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="studio-link px-2 py-2.5">
                {link.label}
              </Link>
            ))}
          </nav>
        </footer>
      </div>
    </main>
  );
}

function PlanList({ items, accent = false }: { items: string[]; accent?: boolean }) {
  return (
    <ul className="flex flex-col gap-2.5 text-sm">
      {items.map((item) => (
        <li key={item} className="flex items-start gap-2.5">
          <Check
            size={15}
            className={`mt-0.5 shrink-0 ${accent ? "text-primary" : "text-muted-foreground"}`}
            aria-hidden
          />
          {item}
        </li>
      ))}
    </ul>
  );
}
