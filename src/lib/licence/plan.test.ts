import { describe, expect, it } from "vitest";
import {
  LICENCE_GRACE_MS,
  LICENCE_RECHECK_MS,
  autoCutAllowed,
  hasFeature,
  looksLikeKey,
  needsRecheck,
  normalizeKey,
  planFromStored,
} from "@/lib/licence/plan";

describe("features", () => {
  it("gives Pro every premium feature and free none", () => {
    expect(hasFeature("pro", "autoCut")).toBe(true);
    expect(hasFeature("pro", "backgrounds")).toBe(true);
    expect(hasFeature("free", "autoCut")).toBe(false);
    expect(hasFeature("free", "backgrounds")).toBe(false);
  });

  it("allows auto-cut for Pro, and for everyone on the demo", () => {
    expect(autoCutAllowed("pro", "screen")).toBe(true);
    expect(autoCutAllowed("free", "screen")).toBe(false);
    expect(autoCutAllowed("free", null)).toBe(false);
    expect(autoCutAllowed("free", "demo")).toBe(true);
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
});
