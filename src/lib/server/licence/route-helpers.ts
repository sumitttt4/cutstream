import { normalizeKey, looksLikeKey } from "@/lib/licence/plan";
import { rateLimited, readLicenceConfig, type LicenceConfig } from "@/lib/server/licence/polar-licence";

export interface LicenceRequest {
  config: LicenceConfig;
  key: string;
  activationId: string | null;
  label: string;
}

/** Parses and guards a licence route request; returns a Response to send back on failure. */
export async function readLicenceRequest(request: Request): Promise<LicenceRequest | Response> {
  const config = readLicenceConfig();
  if (!config) return Response.json({ ok: false, reason: "unavailable" }, { status: 503 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) return Response.json({ ok: false, reason: "rate_limited" }, { status: 429 });
  let body: { key?: unknown; activationId?: unknown; label?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  }
  const key = typeof body.key === "string" ? normalizeKey(body.key) : "";
  if (!looksLikeKey(key)) return Response.json({ ok: false, reason: "invalid" }, { status: 400 });
  return {
    config,
    key,
    activationId: typeof body.activationId === "string" ? body.activationId.slice(0, 100) : null,
    label: typeof body.label === "string" ? body.label.slice(0, 100) : "Browser",
  };
}
