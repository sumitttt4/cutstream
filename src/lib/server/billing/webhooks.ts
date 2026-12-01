import type { BillingStore } from "@/lib/server/billing/service";

/** The subset of a Polar order that billing needs (Polar's `Order` model, snake_case). */
export interface PolarOrderLike {
  id: string;
  product_id: string | null;
  customer_id: string;
  customer: { external_id?: string | null };
  total_amount: number;
  refunded_amount: number;
}

/**
 * order.paid → lifetime, when the order is for the Pro product and the Polar
 * customer is linked to one of our users (external_id = user id, set when the
 * plugin creates the customer at sign-up). Idempotent per order.
 */
export async function handleOrderPaid(
  store: BillingStore,
  order: PolarOrderLike,
  proProductId: string,
  now: Date,
): Promise<"granted" | "ignored"> {
  const userId = order.customer.external_id;
  if (!userId || order.product_id !== proProductId) return "ignored";
  await store.grantLifetime(userId, order.id, order.customer_id, now);
  return "granted";
}

/** order.refunded → revoke lifetime, but only on a full refund of the order. */
export async function handleOrderRefunded(
  store: BillingStore,
  order: PolarOrderLike,
  now: Date,
): Promise<"revoked" | "ignored"> {
  if (order.total_amount <= 0 || order.refunded_amount < order.total_amount) return "ignored";
  await store.revokeByOrder(order.id, now);
  return "revoked";
}
