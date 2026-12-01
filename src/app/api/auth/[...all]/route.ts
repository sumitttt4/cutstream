import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/server/auth";

/** Better Auth (sign-in, sessions, Polar checkout/portal/webhooks). Built on first request. */
async function handle(request: Request): Promise<Response> {
  const auth = getAuth();
  if (!auth) return Response.json({ error: "Accounts are not configured." }, { status: 503 });
  const handler = toNextJsHandler(auth);
  return request.method === "GET" ? handler.GET(request) : handler.POST(request);
}

export const GET = handle;
export const POST = handle;
