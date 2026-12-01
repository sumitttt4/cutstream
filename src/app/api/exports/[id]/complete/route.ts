import { getBillingStore, sessionUserId } from "@/lib/server/auth";
import { settleExport } from "@/lib/server/billing/service";

/** Marks a claimed export completed (it now counts against the quota). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }): Promise<Response> {
  const userId = await sessionUserId(request);
  if (!userId) return Response.json({ error: "Sign in required." }, { status: 401 });
  const { id } = await context.params;
  const outcome = await settleExport(getBillingStore(), userId, id, "completed", new Date());
  if (outcome === "not_found") return Response.json({ error: "Unknown export." }, { status: 404 });
  if (outcome === "already_settled") return Response.json({ error: "Export already settled." }, { status: 409 });
  return Response.json({ ok: true });
}
