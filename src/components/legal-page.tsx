import Link from "next/link";
import type { ReactNode } from "react";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/site";
import { LogoMark } from "@/components/logo";

export const LEGAL_LINKS = [
  { label: "Privacy", href: "/privacy" },
  { label: "Terms", href: "/terms" },
  { label: "Refunds", href: "/refunds" },
] as const;

/** Shared frame for the privacy, terms and refund pages: plain, readable prose. */
export function LegalPage({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas px-4 py-10 text-ink sm:px-6 sm:py-16">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-10">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="-my-1 flex items-center gap-3 py-1">
            <LogoMark size={22} />
            <span className="text-[15px] font-bold tracking-[-0.02em]">CutStream</span>
          </Link>
          <nav aria-label="Legal" className="flex items-center gap-1 text-sm">
            {LEGAL_LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="studio-link px-2 py-2.5">
                {link.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h1 className="text-balance text-3xl font-bold tracking-[-0.03em] sm:text-4xl">{title}</h1>
            <p className="text-pretty leading-7 text-muted-foreground">{intro}</p>
            <p className="text-sm text-muted-foreground">Last updated {LEGAL_UPDATED}</p>
          </div>
          <div className="legal-prose flex flex-col gap-8">{children}</div>
          <p className="border-t border-hairline pt-6 text-sm leading-6 text-muted-foreground">
            Questions? Email{" "}
            <a className="text-ink underline decoration-white/30 underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            .
          </p>
        </main>
      </div>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold tracking-[-0.01em]">{title}</h2>
      <div className="flex flex-col gap-3 leading-7 text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:font-semibold [&_strong]:text-ink">
        {children}
      </div>
    </section>
  );
}
