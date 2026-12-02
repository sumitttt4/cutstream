import { activateLicence } from "@/lib/server/licence/polar-licence";
import { readLicenceRequest } from "@/lib/server/licence/route-helpers";

/** Activates a Pro licence key for this browser. */
export async function POST(request: Request): Promise<Response> {
  const parsed = await readLicenceRequest(request);
  if (parsed instanceof Response) return parsed;
  const result = await activateLicence(parsed.config, parsed.key, parsed.label);
  return Response.json(result, { status: result.ok ? 200 : result.reason === "unavailable" ? 503 : 400 });
}
