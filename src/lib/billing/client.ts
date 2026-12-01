import type { Plan } from "@/lib/billing/quota";

/** Billing (accounts + export quota) is switched on per deployment. */
export const BILLING_ENABLED = process.env.NEXT_PUBLIC_BILLING_ENABLED === "true";
/** Display label for the lifetime price, e.g. "$69". Set in the deployment env. */
export const PRO_PRICE_LABEL = process.env.NEXT_PUBLIC_PRO_PRICE_LABEL || "One-time";

export interface Entitlement {
  plan: Plan;
  used: number;
  remaining: number | null;
  maxHeight: number | null;
}

export type ClaimResponse =
  | { ok: true; exportId: string; maxHeight: number | null; remaining: number | null; plan: Plan }
  | { ok: false; reason: "quota" | "rate_limited" | "signed_out" | "error" };

export async function fetchEntitlement(): Promise<Entitlement | null> {
  const response = await fetch("/api/me/entitlement", { cache: "no-store" });
  if (!response.ok) return null;
  const body = (await response.json()) as Entitlement & { signedIn: boolean };
  return body.signedIn ? { plan: body.plan, used: body.used, remaining: body.remaining, maxHeight: body.maxHeight } : null;
}

export async function claimExport(): Promise<ClaimResponse> {
  const response = await fetch("/api/exports/claim", { method: "POST" });
  if (response.status === 401) return { ok: false, reason: "signed_out" };
  if (response.status === 402) return { ok: false, reason: "quota" };
  if (response.status === 429) return { ok: false, reason: "rate_limited" };
  if (!response.ok) return { ok: false, reason: "error" };
  return (await response.json()) as ClaimResponse;
}

/** Reports how a claimed export ended. Best effort: a lost call just expires. */
export async function settleExport(exportId: string, outcome: "complete" | "cancel"): Promise<void> {
  await fetch(`/api/exports/${encodeURIComponent(exportId)}/${outcome}`, { method: "POST" }).catch(() => undefined);
}
