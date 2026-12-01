import { checkout, polar, portal, webhooks } from "@polar-sh/better-auth";
import { createPolarCore } from "@polar-sh/sdk/2026-10";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { DrizzleBillingStore } from "@/lib/server/billing/drizzle-store";
import { handleOrderPaid, handleOrderRefunded } from "@/lib/server/billing/webhooks";
import { getDb } from "@/lib/server/db/client";
import { schema } from "@/lib/server/db/schema";
import { readServerEnv, type ServerEnv } from "@/lib/server/env";

/** Product slug the client passes to `authClient.checkout({ slug })`. */
export const PRO_SLUG = "pro";

function createAuth(env: ServerEnv) {
  const db = getDb();
  const store = new DrizzleBillingStore(db);
  const socialProviders = {
    ...(env.google ? { google: env.google } : {}),
    ...(env.github ? { github: env.github } : {}),
  };

  const plugins = env.polar
    ? [
        polar({
          client: createPolarCore({ accessToken: env.polar.accessToken, environment: env.polar.environment }),
          // Links Polar customers to our users (external_id = user id) for webhooks.
          createCustomerOnSignUp: true,
          use: [
            checkout({
              products: [{ productId: env.polar.proProductId, slug: PRO_SLUG }],
              successUrl: "/upgrade/success?checkout_id={CHECKOUT_ID}",
              returnUrl: "/pricing",
              authenticatedUsersOnly: true,
              theme: "dark",
            }),
            portal({ returnUrl: "/studio", theme: "dark" }),
            webhooks({
              secret: env.polar.webhookSecret,
              onOrderPaid: async (payload) => {
                await handleOrderPaid(store, payload.data, env.polar!.proProductId, new Date());
              },
              onOrderRefunded: async (payload) => {
                await handleOrderRefunded(store, payload.data, new Date());
              },
            }),
          ],
        }),
      ]
    : [];

  return betterAuth({
    secret: env.authSecret,
    baseURL: env.authUrl,
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders,
    plugins,
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | null = null;

/** Lazily-built auth (null when billing is not configured, e.g. local dev). */
export function getAuth(): Auth | null {
  if (instance) return instance;
  const env = readServerEnv();
  if (!env) return null;
  instance = createAuth(env);
  return instance;
}

export function getBillingStore(): DrizzleBillingStore {
  return new DrizzleBillingStore(getDb());
}

/** The signed-in user id for a request, or null. */
export async function sessionUserId(request: Request): Promise<string | null> {
  const auth = getAuth();
  if (!auth) return null;
  const session = await auth.api.getSession({ headers: request.headers });
  return session?.user.id ?? null;
}
