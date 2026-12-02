import { deactivateLicence } from "@/lib/server/licence/polar-licence";
import { readLicenceRequest } from "@/lib/server/licence/route-helpers";

/** Frees this browser's activation so the key can move to another browser. */
export async function POST(request: Request): Promise<Response> {
  const parsed = await readLicenceRequest(request);
  if (parsed instanceof Response) return parsed;
  if (!parsed.activationId) return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  const ok = await deactivateLicence(parsed.config, parsed.key, parsed.activationId);
  return Response.json({ ok }, { status: ok ? 200 : 503 });
}
