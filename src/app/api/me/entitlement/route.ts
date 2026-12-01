import { getBillingStore, sessionUserId } from "@/lib/server/auth";
import { entitlementSummary } from "@/lib/server/billing/service";

/** Plan + remaining free exports for the signed-in user. */
export async function GET(request: Request): Promise<Response> {
  const userId = await sessionUserId(request);
  if (!userId) return Response.json({ signedIn: false }, { status: 401 });
  const summary = await entitlementSummary(getBillingStore(), userId, new Date());
  return Response.json({ signedIn: true, ...summary });
}
