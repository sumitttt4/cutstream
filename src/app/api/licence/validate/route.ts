import { validateLicence } from "@/lib/server/licence/polar-licence";
import { readLicenceRequest } from "@/lib/server/licence/route-helpers";

/** Re-checks a stored key + activation (revoked on refund, disabled, or moved elsewhere). */
export async function POST(request: Request): Promise<Response> {
  const parsed = await readLicenceRequest(request);
  if (parsed instanceof Response) return parsed;
  if (!parsed.activationId) return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  const result = await validateLicence(parsed.config, parsed.key, parsed.activationId);
  return Response.json(result, { status: result.ok ? 200 : result.reason === "unavailable" ? 503 : 400 });
}
