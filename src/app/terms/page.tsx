import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { LICENSE_NAME, SOURCE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms | CutStream",
  description: "The terms for using CutStream, a free and open-source screen recorder.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro="The short version: CutStream is free and open source, use it for anything legal, and your recordings are yours."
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

      <LegalSection title="Free and open source">
        <p>
          CutStream is free, with every feature included and no paid tier. Its source code is published under the{" "}
          {LICENSE_NAME} licence at{" "}
          <a className="text-ink underline decoration-white/30 underline-offset-4" href={SOURCE_URL}>
            {SOURCE_URL.replace(/^https?:\/\//, "")}
          </a>
          , which lets you use, change and share it. Donations are welcome and never unlock anything.
        </p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>Don&apos;t interfere with the hosted service or use it to harm others.</p>
      </LegalSection>

      <LegalSection title="No warranty">
        <p>
          CutStream is provided as is. We work hard to make recording reliable, but we can&apos;t guarantee that every
          take or export will succeed in every browser. To the extent the law allows, we are not liable for any loss
          arising from its use, as the {LICENSE_NAME} licence also states.
        </p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>
          We may update these terms on this page. Continuing to use CutStream after a change means you accept the new
          terms.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
