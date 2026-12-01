"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchEntitlement } from "@/lib/billing/client";
import { buttonLinkProps } from "@/components/ui/button";

/** Polls until the order webhook has granted Lifetime (usually a few seconds). */
export function UpgradeSuccess() {
  const [state, setState] = useState<"waiting" | "active" | "slow">("waiting");

  useEffect(() => {
    let cancelled = false;
    let tries = 0;
    const poll = async () => {
      if (cancelled) return;
      const entitlement = await fetchEntitlement().catch(() => null);
      if (cancelled) return;
      if (entitlement?.plan === "lifetime") {
        setState("active");
        return;
      }
      tries += 1;
      if (tries >= 20) setState("slow");
      window.setTimeout(poll, tries < 10 ? 1500 : 4000);
    };
    void poll();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="studio-enter flex w-full max-w-md flex-col items-center gap-4 rounded-panel border border-hairline bg-surface p-8 text-center">
      <span className={`h-3 w-3 rounded-full ${state === "active" ? "bg-amber" : "rec-dot bg-primary"}`} aria-hidden />
      <h1 className="text-xl font-bold tracking-[-0.02em]">
        {state === "active" ? "You have CutStream Pro" : "Confirming your purchase…"}
      </h1>
      <p className="text-sm leading-6 text-muted-foreground" role="status">
        {state === "active"
          ? "Unlimited exports at full resolution are on. Your saved take reopens from the studio."
          : state === "slow"
            ? "This is taking longer than usual. Your payment is safe; refresh in a minute, or open the studio and it will catch up."
            : "Thanks! This usually takes a few seconds."}
      </p>
      <Link href="/studio" {...buttonLinkProps("default")}>
        Back to the studio
      </Link>
    </div>
  );
}
