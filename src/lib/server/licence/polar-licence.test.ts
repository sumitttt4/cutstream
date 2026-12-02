import { describe, expect, it } from "vitest";
import {
  interpretValidation,
  rateLimited,
  readLicenceConfig,
  reasonForStatus,
} from "@/lib/server/licence/polar-licence";

const now = new Date("2026-12-01T00:00:00Z");
const expected = { activationId: "act_1", benefitId: "ben_pro" };
const good = { status: "granted", expires_at: null, benefit_id: "ben_pro", activation: { id: "act_1" } };

describe("interpretValidation", () => {
  it("accepts a granted, unexpired key from the Pro benefit with this activation", () => {
    expect(interpretValidation(good, expected, now)).toBe(true);
  });

  it("rejects revoked or disabled keys", () => {
    expect(interpretValidation({ ...good, status: "revoked" }, expected, now)).toBe(false);
    expect(interpretValidation({ ...good, status: "disabled" }, expected, now)).toBe(false);
  });

  it("rejects expired keys, other benefits and other activations", () => {
    expect(interpretValidation({ ...good, expires_at: "2026-11-30T00:00:00Z" }, expected, now)).toBe(false);
    expect(interpretValidation({ ...good, benefit_id: "ben_other" }, expected, now)).toBe(false);
    expect(interpretValidation({ ...good, activation: { id: "act_2" } }, expected, now)).toBe(false);
  });

  it("skips the benefit check when no benefit is configured", () => {
    expect(interpretValidation({ ...good, benefit_id: "x" }, { ...expected, benefitId: null }, now)).toBe(true);
  });
});

describe("reasonForStatus", () => {
  it("maps Polar errors to reasons the UI explains", () => {
    expect(reasonForStatus(404)).toBe("invalid");
    expect(reasonForStatus(403)).toBe("limit");
    expect(reasonForStatus(500)).toBe("unavailable");
  });
});

describe("readLicenceConfig", () => {
  it("is off until the token and organization are set", () => {
    expect(readLicenceConfig({} as unknown as NodeJS.ProcessEnv)).toBeNull();
    expect(
      readLicenceConfig({
        POLAR_ACCESS_TOKEN: "t",
        POLAR_ORGANIZATION_ID: "o",
        POLAR_SERVER: "production",
      } as unknown as NodeJS.ProcessEnv),
    ).toEqual({ accessToken: "t", organizationId: "o", benefitId: null, environment: "production" });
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
