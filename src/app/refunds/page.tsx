import type { Metadata } from "next";
import { LegalPage, LegalSection } from "@/components/legal-page";
import { CONTACT_EMAIL, REFUND_DAYS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Refunds | CutStream",
  description: `A ${REFUND_DAYS}-day, no-questions-asked refund on CutStream Pro.`,
  alternates: { canonical: "/refunds" },
};

export default function RefundsPage() {
  return (
    <LegalPage
      title="Refunds"
      intro={`If CutStream Pro isn't right for you, get your money back within ${REFUND_DAYS} days of purchase. No questions asked.`}
    >
      <LegalSection title="How to ask">
        <p>
          Email {CONTACT_EMAIL} from the address you bought with, or request it from your Dodo Payments receipt. Refunds go back
          to the original payment method, usually within 5 to 10 business days depending on your bank.
        </p>
      </LegalSection>
      <LegalSection title="What happens to Pro">
        <p>
          When the refund is issued, the licence key is revoked and CutStream returns to the free plan in every browser.
          Videos you already exported are yours to keep.
        </p>
      </LegalSection>
      <LegalSection title={`After the first ${REFUND_DAYS} days`}>
        <p>
          We look at later requests case by case, for example if a bug stopped you from exporting. Write to us and
          we&apos;ll help.
        </p>
      </LegalSection>
    </LegalPage>
  );
}
