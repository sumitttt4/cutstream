/**
 * Pro licence keys, issued by Dodo Payments on the one-time "CutStream Pro"
 * product (licence keys enabled, activation limit 3). Dodo's licence endpoints
 * are public: they need no API key, so anyone holding a key from *any* Dodo
 * business could call them. Two guards make only our product count:
 *
 * 1. Activation checks the key's product against DODO_PRODUCT_ID.
 * 2. The activation ID handed to the browser is the Dodo instance ID plus an
 *    HMAC over (instance, key) made with LICENCE_SIGNING_SECRET, so a re-check
 *    only accepts activations that went through step 1 on this server.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

export interface LicenceConfig {
  environment: "test_mode" | "live_mode";
  /** Only keys of this product unlock Pro. */
  productId: string;
  /** Server-side secret that signs activation IDs. */
  signingSecret: string;
}

export type LicenceResult =
  | { ok: true; activationId: string }
  | { ok: false; reason: "invalid" | "limit" | "unavailable" };

export function readLicenceConfig(env: NodeJS.ProcessEnv = process.env): LicenceConfig | null {
  if (!env.DODO_PRODUCT_ID || !env.LICENCE_SIGNING_SECRET || env.LICENCE_SIGNING_SECRET.length < 16) return null;
  return {
    environment: env.DODO_PAYMENTS_ENVIRONMENT === "live_mode" ? "live_mode" : "test_mode",
    productId: env.DODO_PRODUCT_ID,
    signingSecret: env.LICENCE_SIGNING_SECRET,
  };
}

/** Pure: Dodo activation status codes → reasons the UI can explain. */
export function reasonForActivateStatus(status: number): "invalid" | "limit" | "unavailable" {
  if (status === 422) return "limit";
  if (status === 400 || status === 403 || status === 404) return "invalid";
  return "unavailable";
}

function mac(secret: string, key: string, instanceId: string): string {
  return createHmac("sha256", secret).update(`${instanceId}\n${key}`).digest("base64url");
}

/** Pure: the activation ID the browser keeps, `<instance id>.<signature>`. */
export function signActivation(secret: string, key: string, instanceId: string): string {
  return `${instanceId}.${mac(secret, key, instanceId)}`;
}

/** Pure: the Dodo instance ID inside a signed activation ID, or null if it wasn't signed here for this key. */
export function readActivation(secret: string, key: string, activationId: string): string | null {
  const dot = activationId.lastIndexOf(".");
  if (dot <= 0) return null;
  const instanceId = activationId.slice(0, dot);
  const given = Buffer.from(activationId.slice(dot + 1));
  const expected = Buffer.from(mac(secret, key, instanceId));
  return given.length === expected.length && timingSafeEqual(given, expected) ? instanceId : null;
}

function apiBase(config: LicenceConfig): string {
  return config.environment === "live_mode" ? "https://live.dodopayments.com" : "https://test.dodopayments.com";
}

async function dodo(config: LicenceConfig, path: string, body: unknown): Promise<Response> {
  return fetch(`${apiBase(config)}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

/** The fields of Dodo's activation reply this app relies on. */
export interface DodoActivation {
  id?: string;
  product?: { product_id?: string } | null;
  product_id?: string;
}

/** Pure: the instance ID of an activation of the right product, or null. */
export function acceptedInstance(body: DodoActivation, productId: string): string | null {
  const product = body.product?.product_id ?? body.product_id;
  if (!body.id || product !== productId) return null;
  return body.id;
}

/** Activates a key for one browser (Dodo enforces the activation limit), then validates it. */
export async function activateLicence(config: LicenceConfig, key: string, label: string): Promise<LicenceResult> {
  try {
    const activated = await dodo(config, "/licenses/activate", {
      license_key: key,
      name: label.slice(0, 100) || "Browser",
    });
    if (!activated.ok) return { ok: false, reason: reasonForActivateStatus(activated.status) };
    const body = (await activated.json()) as DodoActivation;
    const instanceId = acceptedInstance(body, config.productId);
    if (!instanceId) {
      // A key from another product: give the activation straight back.
      if (body.id) await releaseInstance(config, key, body.id);
      return { ok: false, reason: "invalid" };
    }
    const activationId = signActivation(config.signingSecret, key, instanceId);
    const valid = await validateLicence(config, key, activationId);
    if (!valid.ok) {
      await releaseInstance(config, key, instanceId);
      return valid;
    }
    return { ok: true, activationId };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

/** Re-checks a stored key + activation: false once the key is disabled, refunded or the instance removed. */
export async function validateLicence(
  config: LicenceConfig,
  key: string,
  activationId: string,
): Promise<LicenceResult> {
  const instanceId = readActivation(config.signingSecret, key, activationId);
  if (!instanceId) return { ok: false, reason: "invalid" };
  try {
    const response = await dodo(config, "/licenses/validate", {
      license_key: key,
      license_key_instance_id: instanceId,
    });
    if (!response.ok) {
      return { ok: false, reason: response.status >= 500 || response.status === 429 ? "unavailable" : "invalid" };
    }
    const body = (await response.json()) as { valid?: boolean };
    return body.valid === true ? { ok: true, activationId } : { ok: false, reason: "invalid" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

async function releaseInstance(config: LicenceConfig, key: string, instanceId: string): Promise<boolean> {
  try {
    const response = await dodo(config, "/licenses/deactivate", {
      license_key: key,
      license_key_instance_id: instanceId,
    });
    // 403/404: the instance or key is already gone, which is what we wanted.
    return response.ok || response.status === 403 || response.status === 404;
  } catch {
    return false;
  }
}

/** Frees this browser's activation so the key can be used elsewhere. Best effort. */
export async function deactivateLicence(config: LicenceConfig, key: string, activationId: string): Promise<boolean> {
  const instanceId = readActivation(config.signingSecret, key, activationId);
  if (!instanceId) return false;
  return releaseInstance(config, key, instanceId);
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
