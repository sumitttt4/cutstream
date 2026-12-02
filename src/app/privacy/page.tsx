import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy · CutStream",
  description: "What CutStream stores, what it never sees, and who processes payments.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      intro="CutStream records, cuts and exports entirely in your browser. Your recordings never reach our servers."
    >
      <LegalSection title="Your recordings stay on your device">
        <p>
          Screen and microphone capture, silence and idle detection, editing and video export all run locally in your
          browser. Takes are saved in your browser&apos;s private storage (the Origin Private File System) so a crash or
          reload can recover them. We have no copy, and deleting your browser data for this site removes them.
        </p>
        <p>
          Images you upload as export backgrounds are processed and kept in your browser too. They are never uploaded.
        </p>
      </LegalSection>

      <LegalSection title="What we store">
        <p>
          Nothing about you. CutStream has no accounts, and recording, editing and exporting work without sending us any
          data.
        </p>
        <p>
          If you activate a Pro licence, your browser sends the licence key and a label such as &ldquo;Chrome on
          macOS&rdquo; to our server, which checks it with Polar. The key and activation ID are then kept in this
          browser&apos;s local storage and rechecked about once a day. We don&apos;t keep a copy of the check.
        </p>
        <p>We set no cookies and use no advertising or analytics trackers.</p>
      </LegalSection>

      <LegalSection title="Who else processes data">
        <ul>
          <li>
            <strong>Polar</strong> is our merchant of record. It handles checkout, payment details, tax, receipts and
            licence keys, under its own privacy policy. We never see your card.
          </li>
          <li>Our hosting provider serves the site and briefly logs requests (such as IP addresses) for security.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          Deactivate Pro in the studio to remove the key from this browser and free its slot. Clearing this site&apos;s
          browser data removes everything CutStream stored on your device. For anything held by Polar, such as your
          purchase record, email {CONTACT_EMAIL} or use Polar&apos;s customer portal.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
