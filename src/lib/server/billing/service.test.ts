import { describe, expect, it } from "vitest";
import {
  CLAIMS_PER_MINUTE,
  MemoryBillingStore,
  PENDING_TTL_MS,
  claimExport,
  entitlementSummary,
  settleExport,
} from "@/lib/server/billing/service";

let counter = 0;
const id = () => `exp_${(counter += 1)}`;
const at = (ms: number) => new Date(Date.UTC(2026, 11, 1) + ms);

async function claimAndComplete(store: MemoryBillingStore, user: string, when: Date) {
  const claim = await claimExport(store, user, when, id);
  if (!claim.ok) throw new Error(`claim refused: ${claim.reason}`);
  await settleExport(store, user, claim.exportId, "completed", when);
  return claim;
}

describe("export quota service", () => {
  it("allows exactly 3 free exports at 720p, then refuses with quota", async () => {
    const store = new MemoryBillingStore();
    const remaining: Array<number | null> = [];
    for (let i = 0; i < 3; i += 1) {
      const claim = await claimAndComplete(store, "u1", at(i * 120_000));
      expect(claim.maxHeight).toBe(720);
      remaining.push(claim.remaining);
    }
    expect(remaining).toEqual([2, 1, 0]);
    const fourth = await claimExport(store, "u1", at(10 * 60_000), id);
    expect(fourth).toEqual({ ok: false, reason: "quota", plan: "free", remaining: 0 });
  });

  it("cancelled exports give the quota back", async () => {
    const store = new MemoryBillingStore();
    const claim = await claimExport(store, "u2", at(0), id);
    if (!claim.ok) throw new Error("expected ok");
    await settleExport(store, "u2", claim.exportId, "cancelled", at(1000));
    expect((await entitlementSummary(store, "u2", at(2000))).remaining).toBe(3);
  });

  it("stale pending claims stop holding quota after the TTL", async () => {
    const store = new MemoryBillingStore();
    for (let i = 0; i < 3; i += 1) await claimExport(store, "u3", at(i * 120_000), id);
    expect((await claimExport(store, "u3", at(7 * 60_000), id)).ok).toBe(false);
    expect((await claimExport(store, "u3", at(PENDING_TTL_MS + 10 * 60_000), id)).ok).toBe(true);
  });

  it("serialises concurrent claims so the quota cannot be overspent", async () => {
    const store = new MemoryBillingStore();
    const results = await Promise.all(Array.from({ length: 5 }, () => claimExport(store, "u4", at(0), id)));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(results.filter((r) => !r.ok && r.reason === "quota")).toHaveLength(2);
  });

  it("rate-limits bursts of claims", async () => {
    const store = new MemoryBillingStore();
    await store.grantLifetime("u5", "order_5");
    for (let i = 0; i < CLAIMS_PER_MINUTE; i += 1) expect((await claimExport(store, "u5", at(i), id)).ok).toBe(true);
    expect(await claimExport(store, "u5", at(500), id)).toEqual({ ok: false, reason: "rate_limited" });
    expect((await claimExport(store, "u5", at(61_000), id)).ok).toBe(true);
  });

  it("lifetime is unlimited at source resolution, and a refund revokes it", async () => {
    const store = new MemoryBillingStore();
    await store.grantLifetime("u6", "order_6");
    for (let i = 0; i < 5; i += 1) {
      const claim = await claimAndComplete(store, "u6", at(i * 61_000));
      expect(claim).toMatchObject({ plan: "lifetime", maxHeight: null, remaining: null });
    }
    await store.revokeByOrder("order_6");
    const summary = await entitlementSummary(store, "u6", at(10 * 61_000));
    expect(summary).toMatchObject({ plan: "free", remaining: 0, maxHeight: 720 });
  });

  it("only the owner can settle an export, and settling is idempotent", async () => {
    const store = new MemoryBillingStore();
    const claim = await claimExport(store, "u7", at(0), id);
    if (!claim.ok) throw new Error("expected ok");
    expect(await settleExport(store, "intruder", claim.exportId, "cancelled", at(1))).toBe("not_found");
    expect(await settleExport(store, "u7", claim.exportId, "completed", at(2))).toBe("ok");
    expect(await settleExport(store, "u7", claim.exportId, "completed", at(3))).toBe("ok");
    expect(await settleExport(store, "u7", claim.exportId, "cancelled", at(4))).toBe("already_settled");
  });
});
