/** Browser side of the licence: purchase link, labels and calls to the licence routes. */

/**
 * Dodo Payments payment link for the one-time Pro product, e.g.
 * https://checkout.dodopayments.com/buy/<product_id>?quantity=1&redirect_url=<SITE_URL>/upgrade/success
 */
export const CHECKOUT_URL = process.env.NEXT_PUBLIC_DODO_CHECKOUT_URL || "";
/** Where buyers find their key again: Dodo's customer portal, https://customer.dodopayments.com/login/<business_id>. */
export const PORTAL_URL = process.env.NEXT_PUBLIC_DODO_PORTAL_URL || "";
/** Display price today, e.g. "$9" for the early-bird run. The charge itself is set in Dodo Payments. */
export const PRO_PRICE_LABEL = process.env.NEXT_PUBLIC_PRO_PRICE_LABEL || "$9";
/** Regular price, shown crossed out beside the early-bird price ("" hides it). */
export const PRO_REGULAR_PRICE_LABEL = process.env.NEXT_PUBLIC_PRO_REGULAR_PRICE_LABEL ?? "$15";

export type LicenceReply =
  | { ok: true; activationId: string }
  | { ok: false; reason: "invalid" | "limit" | "unavailable" | "rate_limited" };

async function call(path: string, body: Record<string, string>): Promise<LicenceReply> {
  try {
    const response = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
    });
    const reply = (await response.json().catch(() => null)) as LicenceReply | null;
    if (reply && typeof reply.ok === "boolean") return reply;
    return { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}

export const activateKey = (key: string, label: string) => call("/api/licence/activate", { key, label });
export const validateKey = (key: string, activationId: string) => call("/api/licence/validate", { key, activationId });
export const deactivateKey = (key: string, activationId: string) =>
  call("/api/licence/deactivate", { key, activationId }).then((reply) => reply.ok);

/** A readable name for this browser in the Dodo licence-key instance list, e.g. "Chrome on macOS". */
export function browserLabel(): string {
  if (typeof navigator === "undefined") return "Browser";
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Firefox\//.test(ua)
      ? "Firefox"
      : /Chrome\//.test(ua)
        ? "Chrome"
        : /Safari\//.test(ua)
          ? "Safari"
          : "Browser";
  const os = /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

export const REASON_TEXT: Record<Exclude<LicenceReply, { ok: true }>["reason"], string> = {
  invalid: "That key wasn't recognised. Check it against your receipt email.",
  limit: "This key is active on the maximum number of browsers. Deactivate it on one of them first.",
  unavailable: "Couldn't reach the licence server. Check your connection and try again.",
  rate_limited: "Too many attempts. Wait a minute and try again.",
};
