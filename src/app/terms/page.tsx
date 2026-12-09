import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { REFUND_DAYS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms | CutStream",
  description: "The terms for using CutStream and buying a Pro licence.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro="The short version: use CutStream for anything legal, your recordings are yours, and Pro is a one-time licence."
    >
      <LegalSection title="Using CutStream">
        <p>
          You may use CutStream to record, edit and export your own screen recordings, personally or commercially. Only
          record what you have the right to record, and get consent from anyone whose voice or screen appears in your
          take where the law requires it.
        </p>
      </LegalSection>

      <LegalSection title="Your content">
        <p>
          You own everything you record and export. Because recordings are processed in your browser and never uploaded,
          we cannot view, recover or remove them for you. Keep your own copies of anything important.
        </p>
      </LegalSection>

      <LegalSection title="Pro licence">
        <p>
          The free version includes recording, auto-cut, auto-zoom, editing and unlimited 720p exports that carry a
          small Made with CutStream pill. Pro is a one-time licence, not a subscription: it removes the pill and unlocks
          1080p and 4K exports, 3D tilt and your own background images for one person, in up to 3 browsers at a time,
          for as long as CutStream is offered, including future updates to the web app. Don&apos;t share or resell your
          key.
        </p>
        <p>
          Purchases are processed by Dodo Payments, our merchant of record, whose terms also apply at checkout. See the{" "}
          <Link className="text-ink underline decoration-white/30 underline-offset-4" href="/refunds">
            refund policy
          </Link>{" "}
          for the {REFUND_DAYS}-day guarantee.
        </p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>
          Don&apos;t try to get around licence checks, resell access, or interfere with the service. We may suspend
          access that breaks these terms, and will refund unused Pro purchases if we do so without cause.
        </p>
      </LegalSection>

      <LegalSection title="No warranty">
        <p>
          CutStream is provided as is. We work hard to make recording reliable, but we can&apos;t guarantee that every
          take or export will succeed in every browser. To the extent the law allows, our liability is limited to the
          amount you paid us.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these terms. If a change materially affects Pro buyers, we&apos;ll say so on this page before it
          takes effect. Continuing to use CutStream after that means you accept the new terms.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
