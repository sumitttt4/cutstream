import { describe, expect, it } from "vitest";
import {
  FREE_MAX_HEIGHT,
  LICENCE_GRACE_MS,
  LICENCE_RECHECK_MS,
  PRO_MAX_HEIGHT,
  customBackgroundAllowed,
  exportMaxHeight,
  hasFeature,
  keyFromReturnUrl,
  looksLikeKey,
  needsRecheck,
  normalizeKey,
  planFromStored,
  tiltAllowed,
  watermarkRequired,
} from "@/lib/licence/plan";

describe("features", () => {
  it("gives Pro every premium feature and free none", () => {
    expect(hasFeature("pro", "noWatermark")).toBe(true);
    expect(hasFeature("pro", "hdExport")).toBe(true);
    expect(hasFeature("free", "tilt")).toBe(false);
    expect(hasFeature("free", "customBackgrounds")).toBe(false);
  });

  it("caps free exports at 720p with a watermark, Pro at 4K without", () => {
    expect(exportMaxHeight("free")).toBe(FREE_MAX_HEIGHT);
    expect(FREE_MAX_HEIGHT).toBe(720);
    expect(exportMaxHeight("pro")).toBe(PRO_MAX_HEIGHT);
    expect(PRO_MAX_HEIGHT).toBe(2160);
    expect(watermarkRequired("free")).toBe(true);
    expect(watermarkRequired("pro")).toBe(false);
  });

  it("allows tilt for Pro, and for everyone on the demo", () => {
    expect(tiltAllowed("pro", "screen")).toBe(true);
    expect(tiltAllowed("free", "screen")).toBe(false);
    expect(tiltAllowed("free", null)).toBe(false);
    expect(tiltAllowed("free", "demo")).toBe(true);
  });

  it("keeps uploads for Pro", () => {
    expect(customBackgroundAllowed("pro")).toBe(true);
    expect(customBackgroundAllowed("free")).toBe(false);
  });
});

describe("stored licence", () => {
  const licence = { key: "k", activationId: "a", validatedAt: 1_000_000 };

  it("is free without a licence", () => {
    expect(planFromStored(null, 5)).toBe("free");
    expect(needsRecheck(null, 5)).toBe(false);
  });

  it("stays Pro offline within the grace period, then falls back to free", () => {
    expect(planFromStored(licence, licence.validatedAt + LICENCE_GRACE_MS)).toBe("pro");
    expect(planFromStored(licence, licence.validatedAt + LICENCE_GRACE_MS + 1)).toBe("free");
  });

  it("asks for a recheck once a day", () => {
    expect(needsRecheck(licence, licence.validatedAt + LICENCE_RECHECK_MS - 1)).toBe(false);
    expect(needsRecheck(licence, licence.validatedAt + LICENCE_RECHECK_MS)).toBe(true);
  });
});

describe("keys", () => {
  it("normalises pasted keys", () => {
    expect(normalizeKey('  "CUTSTREAM-ABCD-1234-EFGH-5678"\n')).toBe("CUTSTREAM-ABCD-1234-EFGH-5678");
  });

  it("rejects obviously wrong input before a network call", () => {
    expect(looksLikeKey("CUTSTREAM-ABCD-1234-EFGH-5678")).toBe(true);
    expect(looksLikeKey("short")).toBe(false);
    expect(looksLikeKey("has a space in the middle of it")).toBe(false);
  });

  it("reads the key from a Dodo checkout redirect", () => {
    expect(keyFromReturnUrl("?payment_id=pay_1&status=succeeded&license_key=PRO-AAAA-BBBB-CCCC-DDDD")).toBe(
      "PRO-AAAA-BBBB-CCCC-DDDD",
    );
    expect(keyFromReturnUrl("?license_key=PRO-AAAA-BBBB-CCCC-DDDD,PRO-EEEE-FFFF-GGGG-HHHH")).toBe(
      "PRO-AAAA-BBBB-CCCC-DDDD",
    );
    expect(keyFromReturnUrl("?status=failed&license_key=PRO-AAAA-BBBB-CCCC-DDDD")).toBeNull();
    expect(keyFromReturnUrl("?payment_id=pay_1&status=succeeded")).toBeNull();
    expect(keyFromReturnUrl("")).toBeNull();
  });
});
