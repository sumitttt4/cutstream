import { exportAllowance, type Plan } from "@/lib/billing/quota";

/** A pending export that never completes stops holding quota after this long. */
export const PENDING_TTL_MS = 30 * 60 * 1000;
/** Burst guard: at most this many claims per user per minute. */
export const CLAIMS_PER_MINUTE = 6;

export interface ExportRow {
  id: string;
  userId: string;
  status: "pending" | "completed" | "cancelled";
  maxHeight: number | null;
  createdAt: Date;
}

/**
 * Storage the billing rules run against. Production uses Postgres (see
 * drizzle-store.ts); tests use an in-memory store. `withUserLock` must
 * serialise concurrent calls for the same user (a row lock in Postgres).
 */
export interface BillingStore {
  withUserLock<T>(userId: string, work: (tx: BillingTx) => Promise<T>): Promise<T>;
  /** Grants lifetime for a paid order. Idempotent on orderId. */
  grantLifetime(userId: string, orderId: string, customerId: string | null, now: Date): Promise<void>;
  /** Revokes the lifetime grant that came from this order, if any. */
  revokeByOrder(orderId: string, now: Date): Promise<void>;
}

export interface BillingTx {
  plan(): Promise<Plan>;
  /** Exports that count against quota: completed, plus pending newer than `pendingSince`. */
  countCharged(pendingSince: Date): Promise<number>;
  countClaimsSince(since: Date): Promise<number>;
  insertExport(row: ExportRow): Promise<void>;
  findExport(id: string): Promise<ExportRow | null>;
  setStatus(id: string, status: "completed" | "cancelled", now: Date): Promise<void>;
}

export type ClaimResult =
  | { ok: true; exportId: string; maxHeight: number | null; remaining: number | null; plan: Plan }
  | { ok: false; reason: "quota"; plan: Plan; remaining: 0 }
  | { ok: false; reason: "rate_limited" };

/** Reserves one export for the user, atomically against concurrent claims. */
export async function claimExport(
  store: BillingStore,
  userId: string,
  now: Date,
  newId: () => string,
): Promise<ClaimResult> {
  return store.withUserLock(userId, async (tx) => {
    if ((await tx.countClaimsSince(new Date(now.getTime() - 60_000))) >= CLAIMS_PER_MINUTE) {
      return { ok: false, reason: "rate_limited" } as const;
    }
    const plan = await tx.plan();
    const used = plan === "lifetime" ? 0 : await tx.countCharged(new Date(now.getTime() - PENDING_TTL_MS));
    const allowance = exportAllowance(plan, used);
    if (!allowance.allowed) return { ok: false, reason: "quota", plan, remaining: 0 } as const;

    const exportId = newId();
    await tx.insertExport({ id: exportId, userId, status: "pending", maxHeight: allowance.maxHeight, createdAt: now });
    return {
      ok: true,
      exportId,
      maxHeight: allowance.maxHeight,
      remaining: allowance.remaining === null ? null : allowance.remaining - 1,
      plan,
    } as const;
  });
}

/** Marks a claimed export finished (charged) or cancelled (refunded to quota). */
export async function settleExport(
  store: BillingStore,
  userId: string,
  exportId: string,
  status: "completed" | "cancelled",
  now: Date,
): Promise<"ok" | "not_found" | "already_settled"> {
  return store.withUserLock(userId, async (tx) => {
    const row = await tx.findExport(exportId);
    if (!row || row.userId !== userId) return "not_found";
    if (row.status !== "pending") return row.status === status ? "ok" : "already_settled";
    await tx.setStatus(exportId, status, now);
    return "ok";
  });
}

export interface EntitlementSummary {
  plan: Plan;
  used: number;
  remaining: number | null;
  maxHeight: number | null;
}

export async function entitlementSummary(store: BillingStore, userId: string, now: Date): Promise<EntitlementSummary> {
  return store.withUserLock(userId, async (tx) => {
    const plan = await tx.plan();
    const used = await tx.countCharged(new Date(now.getTime() - PENDING_TTL_MS));
    const allowance = exportAllowance(plan, used);
    return { plan, used, remaining: allowance.remaining, maxHeight: allowance.maxHeight };
  });
}

/** In-memory store for tests and local development without a database. */
export class MemoryBillingStore implements BillingStore {
  readonly exports = new Map<string, ExportRow>();
  readonly grants = new Map<string, { orderId: string; revoked: boolean }>();
  private locks = new Map<string, Promise<unknown>>();

  async withUserLock<T>(userId: string, work: (tx: BillingTx) => Promise<T>): Promise<T> {
    const previous = this.locks.get(userId) ?? Promise.resolve();
    const run = previous.catch(() => undefined).then(() => work(this.tx(userId)));
    this.locks.set(userId, run);
    return run;
  }

  async grantLifetime(userId: string, orderId: string): Promise<void> {
    this.grants.set(userId, { orderId, revoked: false });
  }

  async revokeByOrder(orderId: string): Promise<void> {
    for (const grant of this.grants.values()) if (grant.orderId === orderId) grant.revoked = true;
  }

  private tx(userId: string): BillingTx {
    const rows = () => [...this.exports.values()].filter((row) => row.userId === userId);
    return {
      plan: async () => {
        const grant = this.grants.get(userId);
        return grant && !grant.revoked ? "lifetime" : "free";
      },
      countCharged: async (pendingSince) =>
        rows().filter((row) => row.status === "completed" || (row.status === "pending" && row.createdAt >= pendingSince))
          .length,
      countClaimsSince: async (since) => rows().filter((row) => row.createdAt >= since).length,
      insertExport: async (row) => {
        this.exports.set(row.id, { ...row });
      },
      findExport: async (id) => this.exports.get(id) ?? null,
      setStatus: async (id, status) => {
        const row = this.exports.get(id);
        if (row) row.status = status;
      },
    };
  }
}
