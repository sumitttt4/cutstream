import { describe, expect, it } from "vitest";
import { MemoryBillingStore, entitlementSummary } from "@/lib/server/billing/service";
import { handleOrderPaid, handleOrderRefunded, type PolarOrderLike } from "@/lib/server/billing/webhooks";

const PRO = "prod_pro";
const now = new Date("2026-12-01T00:00:00Z");
const order = (over: Partial<PolarOrderLike> = {}): PolarOrderLike => ({
  id: "order_1",
  product_id: PRO,
  customer_id: "cus_1",
  customer: { external_id: "user_1" },
  total_amount: 6900,
  refunded_amount: 0,
  ...over,
});

describe("Polar order webhooks", () => {
  it("grants lifetime for a paid Pro order, idempotently", async () => {
    const store = new MemoryBillingStore();
    expect(await handleOrderPaid(store, order(), PRO, now)).toBe("granted");
    expect(await handleOrderPaid(store, order(), PRO, now)).toBe("granted");
    expect((await entitlementSummary(store, "user_1", now)).plan).toBe("lifetime");
  });

  it("ignores other products and customers without a linked user", async () => {
    const store = new MemoryBillingStore();
    expect(await handleOrderPaid(store, order({ product_id: "prod_other" }), PRO, now)).toBe("ignored");
    expect(await handleOrderPaid(store, order({ customer: { external_id: null } }), PRO, now)).toBe("ignored");
    expect((await entitlementSummary(store, "user_1", now)).plan).toBe("free");
  });

  it("revokes only on a full refund", async () => {
    const store = new MemoryBillingStore();
    await handleOrderPaid(store, order(), PRO, now);
    expect(await handleOrderRefunded(store, order({ refunded_amount: 1000 }), now)).toBe("ignored");
    expect((await entitlementSummary(store, "user_1", now)).plan).toBe("lifetime");
    expect(await handleOrderRefunded(store, order({ refunded_amount: 6900 }), now)).toBe("revoked");
    expect((await entitlementSummary(store, "user_1", now)).plan).toBe("free");
  });
});
