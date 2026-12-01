"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { StudioDialog } from "@/components/studio-dialog";
import { authClient } from "@/lib/auth-client";
import { PRO_PRICE_LABEL } from "@/lib/billing/client";
import { FREE_EXPORTS } from "@/lib/billing/quota";
import { useAccountStore } from "@/store/use-account-store";
import { Button } from "@/components/ui/button";

export const PRO_FEATURES = [
  "Unlimited trimmed exports",
  "Full resolution: 1080p and 4K",
  "Every future offline feature",
  "Pay once. No subscription.",
];

/** Starts Polar checkout for the lifetime product (redirect, keeps isolation). */
export async function startCheckout(): Promise<void> {
  await authClient.checkout({ slug: "pro" });
}

export function PaywallDialog() {
  const open = useAccountStore((state) => state.paywallOpen);
  const openPaywall = useAccountStore((state) => state.openPaywall);
  const [pending, setPending] = useState(false);

  return (
    <StudioDialog
      open={open}
      onClose={() => openPaywall(false)}
      title={`You've used your ${FREE_EXPORTS} free exports`}
      labelledBy="paywall-title"
    >
      <p className="text-sm leading-6 text-muted-foreground">
        Recording and editing stay free. Get CutStream Pro once and export as much as you like. Your take is saved, so
        nothing is lost.
      </p>
      <ul className="flex flex-col gap-2 text-sm">
        {PRO_FEATURES.map((feature) => (
          <li key={feature} className="flex items-center gap-2">
            <Check size={14} className="shrink-0 text-primary" aria-hidden />
            {feature}
          </li>
        ))}
      </ul>
      <Button
        size="lg"
        variant="default"
        className="w-full"
        disabled={pending}
        onClick={() => {
          setPending(true);
          void startCheckout().finally(() => setPending(false));
        }}
      >
        {pending ? "Opening checkout…" : `Get Lifetime · ${PRO_PRICE_LABEL}`}
      </Button>
      <a className="studio-link text-center text-xs" href="/pricing">
        Compare plans
      </a>
    </StudioDialog>
  );
}
