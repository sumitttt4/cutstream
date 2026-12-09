import { afterEach, describe, expect, it, vi } from "vitest";
import {
  acceptedInstance,
  activateLicence,
  deactivateLicence,
  rateLimited,
  readActivation,
  readLicenceConfig,
  reasonForActivateStatus,
  signActivation,
  validateLicence,
  type LicenceConfig,
} from "@/lib/server/licence/dodo-licence";

const config: LicenceConfig = {
  environment: "test_mode",
  productId: "pdt_pro",
  signingSecret: "test-secret-0123456789",
};
const KEY = "PRO-AAAA-BBBB-CCCC-DDDD";

describe("readLicenceConfig", () => {
  it("is off until the product and a long enough signing secret are set", () => {
    expect(readLicenceConfig({} as unknown as NodeJS.ProcessEnv)).toBeNull();
    expect(
      readLicenceConfig({ DODO_PRODUCT_ID: "p", LICENCE_SIGNING_SECRET: "short" } as unknown as NodeJS.ProcessEnv),
    ).toBeNull();
    expect(
      readLicenceConfig({
        DODO_PRODUCT_ID: "pdt_pro",
        LICENCE_SIGNING_SECRET: "test-secret-0123456789",
        DODO_PAYMENTS_ENVIRONMENT: "live_mode",
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual({ ...config, environment: "live_mode" });
  });

  it("defaults to test mode", () => {
    expect(
      readLicenceConfig({ DODO_PRODUCT_ID: "pdt_pro", LICENCE_SIGNING_SECRET: config.signingSecret } as unknown as NodeJS.ProcessEnv)
        ?.environment,
    ).toBe("test_mode");
  });
});

describe("reasonForActivateStatus", () => {
  it("maps Dodo errors to reasons the UI explains", () => {
    expect(reasonForActivateStatus(422)).toBe("limit");
    expect(reasonForActivateStatus(404)).toBe("invalid");
    expect(reasonForActivateStatus(403)).toBe("invalid");
    expect(reasonForActivateStatus(500)).toBe("unavailable");
  });
});

describe("signed activation IDs", () => {
  it("round-trips for the same key and secret", () => {
    const id = signActivation(config.signingSecret, KEY, "lki_123");
    expect(id.startsWith("lki_123.")).toBe(true);
    expect(readActivation(config.signingSecret, KEY, id)).toBe("lki_123");
  });

  it("rejects other keys, other secrets, bare instance IDs and tampering", () => {
    const id = signActivation(config.signingSecret, KEY, "lki_123");
    expect(readActivation(config.signingSecret, "PRO-OTHER-KEY-0000", id)).toBeNull();
    expect(readActivation("another-secret-xxxxxxxx", KEY, id)).toBeNull();
    expect(readActivation(config.signingSecret, KEY, "lki_123")).toBeNull();
    expect(readActivation(config.signingSecret, KEY, id.replace("lki_123", "lki_999"))).toBeNull();
  });
});

describe("acceptedInstance", () => {
  it("only accepts activations of the Pro product", () => {
    expect(acceptedInstance({ id: "lki_1", product: { product_id: "pdt_pro" } }, "pdt_pro")).toBe("lki_1");
    expect(acceptedInstance({ id: "lki_1", product: { product_id: "pdt_other" } }, "pdt_pro")).toBeNull();
    expect(acceptedInstance({ product: { product_id: "pdt_pro" } }, "pdt_pro")).toBeNull();
  });
});

describe("Dodo calls", () => {
  afterEach(() => vi.unstubAllGlobals());

  const reply = (status: number, body: unknown = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

  it("activates, validates and returns a signed activation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(201, { id: "lki_9", product: { product_id: "pdt_pro" } }))
      .mockResolvedValueOnce(reply(200, { valid: true }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await activateLicence(config, KEY, "Chrome on macOS");
    expect(result).toEqual({ ok: true, activationId: signActivation(config.signingSecret, KEY, "lki_9") });
    expect(fetchMock.mock.calls[0][0]).toBe("https://test.dodopayments.com/licenses/activate");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ license_key: KEY, name: "Chrome on macOS" });
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ license_key: KEY, license_key_instance_id: "lki_9" });
  });

  it("gives back activations of another product", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(reply(201, { id: "lki_9", product: { product_id: "pdt_other" } }))
      .mockResolvedValueOnce(reply(200));
    vi.stubGlobal("fetch", fetchMock);
    expect(await activateLicence(config, KEY, "x")).toEqual({ ok: false, reason: "invalid" });
    expect(fetchMock.mock.calls[1][0]).toBe("https://test.dodopayments.com/licenses/deactivate");
  });

  it("reports the activation limit", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(422)));
    expect(await activateLicence(config, KEY, "x")).toEqual({ ok: false, reason: "limit" });
  });

  it("re-checks without calling Dodo when the activation wasn't signed here", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await validateLicence(config, KEY, "lki_forged")).toEqual({ ok: false, reason: "invalid" });
    expect(await deactivateLicence(config, KEY, "lki_forged")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("turns a revoked key into invalid and a network error into unavailable", async () => {
    const id = signActivation(config.signingSecret, KEY, "lki_9");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(200, { valid: false })));
    expect(await validateLicence(config, KEY, id)).toEqual({ ok: false, reason: "invalid" });
    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("offline")));
    expect(await validateLicence(config, KEY, id)).toEqual({ ok: false, reason: "unavailable" });
  });

  it("counts an already-removed instance as deactivated", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(reply(403)));
    expect(await deactivateLicence(config, KEY, signActivation(config.signingSecret, KEY, "lki_9"))).toBe(true);
  });
});

describe("rateLimited", () => {
  it("allows a burst, then limits until the window resets", () => {
    const ip = `test-${Math.random()}`;
    for (let i = 0; i < 3; i += 1) expect(rateLimited(ip, 3, 1000, 0)).toBe(false);
    expect(rateLimited(ip, 3, 1000, 10)).toBe(true);
    expect(rateLimited(ip, 3, 1000, 1001)).toBe(false);
  });
});
