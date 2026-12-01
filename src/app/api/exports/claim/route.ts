import { getBillingStore, sessionUserId } from "@/lib/server/auth";
import { claimExport } from "@/lib/server/billing/service";

/** Reserves one export for the signed-in user (402 when the free quota is used up). */
export async function POST(request: Request): Promise<Response> {
  const userId = await sessionUserId(request);
  if (!userId) return Response.json({ error: "Sign in to export." }, { status: 401 });
  const result = await claimExport(getBillingStore(), userId, new Date(), () => crypto.randomUUID());
  if (result.ok) return Response.json(result);
  if (result.reason === "rate_limited") return Response.json(result, { status: 429 });
  return Response.json(result, { status: 402 });
}
