"use client";

import { create } from "zustand";
import { authClient } from "@/lib/auth-client";
import { BILLING_ENABLED, fetchEntitlement, type Entitlement } from "@/lib/billing/client";

export interface AccountUser {
  name: string;
  email: string;
  image: string | null;
}

type Status = "disabled" | "loading" | "signed-out" | "signed-in";

interface AccountState {
  status: Status;
  user: AccountUser | null;
  entitlement: Entitlement | null;
  signInOpen: boolean;
  paywallOpen: boolean;
  refresh: () => Promise<void>;
  setEntitlement: (entitlement: Entitlement | null) => void;
  openSignIn: (open: boolean) => void;
  openPaywall: (open: boolean) => void;
}

export const useAccountStore = create<AccountState>((set) => ({
  status: BILLING_ENABLED ? "loading" : "disabled",
  user: null,
  entitlement: null,
  signInOpen: false,
  paywallOpen: false,
  refresh: async () => {
    if (!BILLING_ENABLED) return;
    try {
      const { data } = await authClient.getSession();
      if (!data?.user) {
        set({ status: "signed-out", user: null, entitlement: null });
        return;
      }
      const entitlement = await fetchEntitlement();
      set({
        status: "signed-in",
        user: { name: data.user.name, email: data.user.email, image: data.user.image ?? null },
        entitlement,
      });
    } catch {
      set({ status: "signed-out", user: null, entitlement: null });
    }
  },
  setEntitlement: (entitlement) => set({ entitlement }),
  openSignIn: (signInOpen) => set({ signInOpen }),
  openPaywall: (paywallOpen) => set({ paywallOpen }),
}));
