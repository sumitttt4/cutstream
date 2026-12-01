import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_LINKS } from "@/components/legal-page";
import { REFUND_DAYS } from "@/lib/site";
import { Check } from "lucide-react";
import { PricingCta } from "@/components/pricing-cta";
import { PRO_PRICE_LABEL } from "@/lib/billing/client";
import { FREE_EXPORTS, FREE_MAX_HEIGHT } from "@/lib/billing/quota";
import { buttonLinkProps } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Pricing · CutStream",
  description: "Free forever to record and edit. Pay once for unlimited exports.",
};

const FREE = [
  "Record your screen + mic, or the live demo",
  "Live silence and idle-screen cutting",
  "Full review timeline: trim, zoom, undo",
  `${FREE_EXPORTS} trimmed exports at up to ${FREE_MAX_HEIGHT}p`,
  "EDL and raw-take downloads",
  "Everything runs and stays in your browser",
];

const PRO = [
  "Everything in Free",
  "Unlimited trimmed exports",
  "Full resolution: 1080p and 4K",
  "Every future offline feature",
];

const FAQ = [
  {
    q: "Is it really one payment?",
    a: "Yes. Pay once and Pro is yours for good. There is no subscription to cancel.",
  },
  {
    q: "What counts as an export?",
    a: `Each finished trimmed video. Cancelled or failed exports don't count, and the EDL and raw-take downloads are always free. Free accounts get ${FREE_EXPORTS} in total.`,
  },
  {
    q: "Where do my recordings go?",
    a: "Nowhere. Recording, cutting and rendering all happen in your browser. We only store your account, your plan and how many exports you've made.",
  },
  {
    q: "Who handles payment?",
    a: "Polar, our merchant of record. It processes the payment and takes care of sales tax, VAT and invoices; you can find your receipt in the account menu under Manage purchase.",
  },
];

export default function PricingPage() {
  return (
    <main className="min-h-dvh bg-canvas px-4 py-10 text-ink sm:px-6 sm:py-16">
      <div className="mx-auto flex w-full max-w-4xl flex-col gap-12">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="-my-1 flex items-center gap-3 py-1">
            <span className="h-3 w-3 rounded-[4px] bg-primary" aria-hidden />
            <span className="text-[15px] font-bold tracking-[-0.02em]">CutStream</span>
          </Link>
          <Link href="/studio" {...buttonLinkProps("outline")}>
            Open the studio
          </Link>
        </header>

        <section className="flex flex-col gap-3 text-center">
          <h1 className="text-balance text-3xl font-bold tracking-[-0.03em] sm:text-5xl">
            Free forever to record and edit.
            <br className="hidden sm:block" /> Pay once for unlimited exports.
          </h1>
          <p className="mx-auto max-w-xl text-pretty text-sm leading-6 text-muted-foreground sm:text-base">
            CutStream cuts silence and frozen screens while you record. No subscription: Pro is a single payment.
          </p>
        </section>

        <section className="grid gap-4 md:grid-cols-2" aria-label="Plans">
          <article className="flex flex-col gap-5 rounded-panel border border-hairline bg-surface p-6">
            <div className="flex flex-col gap-1">
              <h2 className="text-lg font-bold">Free</h2>
              <p className="font-num text-3xl font-semibold tabular-nums">$0</p>
              <p className="text-sm text-muted-foreground">Forever. Sign in only when you export.</p>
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
              <h2 className="text-lg font-bold">Pro · Lifetime</h2>
              <p className="font-num text-3xl font-semibold tabular-nums">{PRO_PRICE_LABEL}</p>
              <p className="text-sm text-muted-foreground">One payment. Yours for good.</p>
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
