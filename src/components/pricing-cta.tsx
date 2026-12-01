"use client";

import { useEffect, useState } from "react";
import { startCheckout } from "@/components/paywall-dialog";
import { SignInDialog } from "@/components/sign-in-dialog";
import { BILLING_ENABLED, PRO_PRICE_LABEL } from "@/lib/billing/client";
import { useAccountStore } from "@/store/use-account-store";
import { Button } from "@/components/ui/button";

/** "Get Lifetime": signs in first when needed, then opens Polar checkout. */
export function PricingCta() {
  const status = useAccountStore((state) => state.status);
  const entitlement = useAccountStore((state) => state.entitlement);
  const refresh = useAccountStore((state) => state.refresh);
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (!BILLING_ENABLED) {
    return <p className="text-sm text-muted-foreground">Purchases aren&apos;t open yet.</p>;
  }
  if (entitlement?.plan === "lifetime") {
    return <p className="text-sm font-semibold text-amber">You have Lifetime. Thank you!</p>;
  }
  return (
    <>
      <Button
        size="lg"
        variant="default"
        className="w-full"
        disabled={pending || status === "loading"}
        onClick={() => {
          if (status !== "signed-in") {
            openSignIn(true);
            return;
          }
          setPending(true);
          void startCheckout().finally(() => setPending(false));
        }}
      >
        {pending ? "Opening checkout…" : `Get Lifetime · ${PRO_PRICE_LABEL}`}
      </Button>
      <SignInDialog />
    </>
  );
}
