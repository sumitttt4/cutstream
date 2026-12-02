/**
 * Pro licence keys, issued by Polar's "License key" benefit on the one-time
 * Pro product. The server talks to Polar with the organization access token
 * (never exposed to the browser) and answers with a small, stable shape.
 */

export interface LicenceConfig {
  accessToken: string;
  organizationId: string;
  /** Optional: only keys from this benefit count (guards against keys of other products). */
  benefitId: string | null;
  environment: "sandbox" | "production";
}

export type LicenceResult =
  | { ok: true; activationId: string }
  | { ok: false; reason: "invalid" | "limit" | "unavailable" };

export function readLicenceConfig(env: NodeJS.ProcessEnv = process.env): LicenceConfig | null {
  if (!env.POLAR_ACCESS_TOKEN || !env.POLAR_ORGANIZATION_ID) return null;
  return {
    accessToken: env.POLAR_ACCESS_TOKEN,
    organizationId: env.POLAR_ORGANIZATION_ID,
    benefitId: env.POLAR_LICENCE_BENEFIT_ID || null,
    environment: env.POLAR_SERVER === "production" ? "production" : "sandbox",
  };
}

/** The fields of Polar's ValidatedLicenseKey this app relies on. */
export interface PolarValidatedKey {
  status?: string;
  expires_at?: string | null;
  benefit_id?: string;
  activation?: { id?: string } | null;
}

/**
 * Pure: whether a validation response means "this browser has Pro". The key must
 * be granted, unexpired, from the right benefit and (when given) carry this
 * activation.
 */
export function interpretValidation(
  body: PolarValidatedKey,
  expected: { activationId: string | null; benefitId: string | null },
  now: Date,
): boolean {
  if (body.status !== "granted") return false;
  if (body.expires_at && new Date(body.expires_at).getTime() <= now.getTime()) return false;
  if (expected.benefitId && body.benefit_id !== expected.benefitId) return false;
  if (expected.activationId && body.activation?.id !== expected.activationId) return false;
  return true;
}

/** Pure: Polar status codes → reasons the UI can explain. */
export function reasonForStatus(status: number): "invalid" | "limit" | "unavailable" {
  if (status === 404 || status === 422) return "invalid";
  if (status === 403) return "limit";
  return "unavailable";
}

function apiBase(config: LicenceConfig): string {
  return config.environment === "production" ? "https://api.polar.sh" : "https://sandbox-api.polar.sh";
}

async function polar(config: LicenceConfig, path: string, body: unknown): Promise<Response> {
  return fetch(`${apiBase(config)}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

/** Activates a key for one browser (Polar enforces the activation limit), then validates it. */
export async function activateLicence(config: LicenceConfig, key: string, label: string): Promise<LicenceResult> {
  try {
    const activated = await polar(config, "/v1/license-keys/activate", {
      key,
      organization_id: config.organizationId,
      label: label.slice(0, 100) || "Browser",
    });
    if (!activated.ok) return { ok: false, reason: reasonForStatus(activated.status) };
    const { id } = (await activated.json()) as { id?: string };
    if (!id) return { ok: false, reason: "unavailable" };
    const valid = await validateLicence(config, key, id);
    if (!valid.ok) {
      await deactivateLicence(config, key, id);
      return valid;
    }
    return { ok: true, activationId: id };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export async function validateLicence(
  config: LicenceConfig,
  key: string,
  activationId: string,
): Promise<LicenceResult> {
  try {
    const response = await polar(config, "/v1/license-keys/validate", {
      key,
      organization_id: config.organizationId,
      activation_id: activationId,
      ...(config.benefitId ? { benefit_id: config.benefitId } : {}),
    });
    if (!response.ok) return { ok: false, reason: reasonForStatus(response.status) };
    const body = (await response.json()) as PolarValidatedKey;
    return interpretValidation(body, { activationId, benefitId: config.benefitId }, new Date())
      ? { ok: true, activationId }
      : { ok: false, reason: "invalid" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Frees this browser's activation so the key can be used elsewhere. Best effort. */
export async function deactivateLicence(config: LicenceConfig, key: string, activationId: string): Promise<boolean> {
  try {
    const response = await polar(config, "/v1/license-keys/deactivate", {
      key,
      organization_id: config.organizationId,
      activation_id: activationId,
    });
    return response.ok || response.status === 404;
  } catch {
    return false;
  }
}

/** Small in-memory limiter so the licence routes can't be used to brute-force keys. */
const hits = new Map<string, { count: number; resetAt: number }>();
export function rateLimited(ip: string, limit = 20, windowMs = 60_000, now = Date.now()): boolean {
  const entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    hits.set(ip, { count: 1, resetAt: now + windowMs });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}
