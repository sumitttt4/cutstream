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
        <p>Recording and editing need no account. If you buy Pro or sign in to export, we keep:</p>
        <ul>
          <li>
            <strong>Account:</strong> your name, email address and profile picture from the sign-in provider you choose
            (Google or GitHub).
          </li>
          <li>
            <strong>Plan:</strong> whether you have Pro, and the order reference from our payment provider.
          </li>
          <li>
            <strong>Export count:</strong> the date of each export, so free limits work. Never the video itself.
          </li>
        </ul>
        <p>We use one session cookie to keep you signed in. We do not use advertising or analytics cookies.</p>
      </LegalSection>

      <LegalSection title="Who else processes data">
        <ul>
          <li>
            <strong>Polar</strong> is our merchant of record: it handles checkout, payment details, tax and receipts. We
            never see your card.
          </li>
          <li>
            <strong>Google or GitHub</strong> confirm who you are when you sign in.
          </li>
          <li>Our hosting and database providers store the account records above.</li>
        </ul>
      </LegalSection>

      <LegalSection title="Your choices">
        <p>
          You can ask us to export or delete your account data at any time by emailing {CONTACT_EMAIL}. Deleting your
          account does not affect recordings, which only ever lived in your browser.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
