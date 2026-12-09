"use client";

import { useEffect } from "react";
import { LicenceDialog } from "@/components/licence-dialog";
import { Button, buttonLinkProps } from "@/components/ui/button";
import { CHECKOUT_URL, PRO_PRICE_LABEL } from "@/lib/licence/client";
import { bootLicence, useLicenceStore } from "@/store/use-licence-store";

/** Buy Pro (Dodo Payments checkout), or enter a key you already have. */
export function PricingCta() {
  const plan = useLicenceStore((state) => state.plan);
  const openDialog = useLicenceStore((state) => state.openDialog);

  useEffect(() => bootLicence(), []);

  if (plan === "pro") {
    return <p className="text-sm font-semibold text-amber">Pro is active in this browser. Thank you!</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {CHECKOUT_URL ? (
        <a {...buttonLinkProps("default", "lg", "w-full")} href={CHECKOUT_URL}>
          Buy Pro for {PRO_PRICE_LABEL}
        </a>
      ) : (
        <p className="text-sm text-muted-foreground">Purchases open soon.</p>
      )}
      <Button size="lg" variant="ghost" className="w-full text-muted-foreground" onClick={() => openDialog(true)}>
        I have a licence key
      </Button>
      <LicenceDialog />
    </div>
  );
}
