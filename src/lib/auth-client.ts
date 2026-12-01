"use client";

import { polarClient } from "@polar-sh/better-auth/client";
import { createAuthClient } from "better-auth/react";

/** Same-origin Better Auth client with Polar checkout + customer portal actions. */
export const authClient = createAuthClient({ plugins: [polarClient()] });
