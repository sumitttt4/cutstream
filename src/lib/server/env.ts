/** Server-side configuration. Billing stays off until every required value is set. */
export interface ServerEnv {
  databaseUrl: string;
  authSecret: string;
  authUrl: string | undefined;
  google: { clientId: string; clientSecret: string } | null;
  github: { clientId: string; clientSecret: string } | null;
  polar: {
    accessToken: string;
    webhookSecret: string;
    proProductId: string;
    environment: "sandbox" | "production";
  } | null;
}

function pair(id?: string, secret?: string) {
  return id && secret ? { clientId: id, clientSecret: secret } : null;
}

export function readServerEnv(env: NodeJS.ProcessEnv = process.env): ServerEnv | null {
  if (env.NEXT_PUBLIC_BILLING_ENABLED !== "true") return null;
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET) return null;
  const polar =
    env.POLAR_ACCESS_TOKEN && env.POLAR_WEBHOOK_SECRET && env.POLAR_PRO_PRODUCT_ID
      ? {
          accessToken: env.POLAR_ACCESS_TOKEN,
          webhookSecret: env.POLAR_WEBHOOK_SECRET,
          proProductId: env.POLAR_PRO_PRODUCT_ID,
          environment: env.POLAR_SERVER === "production" ? ("production" as const) : ("sandbox" as const),
        }
      : null;
  return {
    databaseUrl: env.DATABASE_URL,
    authSecret: env.BETTER_AUTH_SECRET,
    authUrl: env.BETTER_AUTH_URL,
    google: pair(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    github: pair(env.GITHUB_CLIENT_ID, env.GITHUB_CLIENT_SECRET),
    polar,
  };
}
