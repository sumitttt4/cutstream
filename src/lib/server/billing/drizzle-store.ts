import { and, count, eq, gte, or } from "drizzle-orm";
import type { Database } from "@/lib/server/db/client";
import { entitlement, exportUsage } from "@/lib/server/db/schema";
import type { BillingStore, BillingTx, ExportRow } from "@/lib/server/billing/service";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * Postgres-backed billing store. `withUserLock` opens a transaction and takes
 * a row lock on the user's entitlement (creating it on first use), so
 * concurrent claims for one user run one after another.
 */
export class DrizzleBillingStore implements BillingStore {
  constructor(private readonly db: Database) {}

  withUserLock<T>(userId: string, work: (tx: BillingTx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.insert(entitlement).values({ userId }).onConflictDoNothing();
      await tx.select({ userId: entitlement.userId }).from(entitlement).where(eq(entitlement.userId, userId)).for("update");
      return work(billingTx(tx, userId));
    });
  }

  async grantLifetime(userId: string, orderId: string, customerId: string | null, now: Date): Promise<void> {
    await this.db
      .insert(entitlement)
      .values({ userId, plan: "lifetime", polarOrderId: orderId, polarCustomerId: customerId, grantedAt: now, updatedAt: now })
      .onConflictDoUpdate({
        target: entitlement.userId,
        set: { plan: "lifetime", polarOrderId: orderId, polarCustomerId: customerId, grantedAt: now, revokedAt: null, updatedAt: now },
      });
  }

  async revokeByOrder(orderId: string, now: Date): Promise<void> {
    await this.db
      .update(entitlement)
      .set({ plan: "free", revokedAt: now, updatedAt: now })
      .where(eq(entitlement.polarOrderId, orderId));
  }
}

function billingTx(tx: Tx, userId: string): BillingTx {
  return {
    async plan() {
      const [row] = await tx.select({ plan: entitlement.plan }).from(entitlement).where(eq(entitlement.userId, userId));
      return row?.plan === "lifetime" ? "lifetime" : "free";
    },
    async countCharged(pendingSince) {
      const [row] = await tx
        .select({ value: count() })
        .from(exportUsage)
        .where(
          and(
            eq(exportUsage.userId, userId),
            or(
              eq(exportUsage.status, "completed"),
              and(eq(exportUsage.status, "pending"), gte(exportUsage.createdAt, pendingSince)),
            ),
          ),
        );
      return row?.value ?? 0;
    },
    async countClaimsSince(since) {
      const [row] = await tx
        .select({ value: count() })
        .from(exportUsage)
        .where(and(eq(exportUsage.userId, userId), gte(exportUsage.createdAt, since)));
      return row?.value ?? 0;
    },
    async insertExport(row: ExportRow) {
      await tx.insert(exportUsage).values(row);
    },
    async findExport(id) {
      const [row] = await tx.select().from(exportUsage).where(eq(exportUsage.id, id));
      return row ?? null;
    },
    async setStatus(id, status, now) {
      await tx
        .update(exportUsage)
        .set({ status, completedAt: status === "completed" ? now : null })
        .where(eq(exportUsage.id, id));
    },
  };
}
