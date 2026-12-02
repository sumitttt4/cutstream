"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { activateKey, browserLabel, deactivateKey, REASON_TEXT, validateKey } from "@/lib/licence/client";
import { needsRecheck, normalizeKey, planFromStored, type Plan, type StoredLicence } from "@/lib/licence/plan";

interface LicenceState {
  licence: StoredLicence | null;
  plan: Plan;
  /** True once the stored licence has been read from this browser. */
  ready: boolean;
  busy: boolean;
  error: string | null;
  dialogOpen: boolean;
  /** Why the dialog opened, e.g. the feature someone tried; shown as its lead line. */
  dialogReason: string | null;
  openDialog: (open: boolean, reason?: string | null) => void;
  activate: (key: string) => Promise<boolean>;
  recheck: () => Promise<void>;
  deactivate: () => Promise<void>;
}

/** Pro licence for this browser: activated with a key, rechecked daily, 14 days offline grace. */
export const useLicenceStore = create<LicenceState>()(
  persist(
    (set, get) => ({
      licence: null,
      plan: "free",
      ready: false,
      busy: false,
      error: null,
      dialogOpen: false,
      dialogReason: null,
      openDialog: (dialogOpen, dialogReason = null) => set({ dialogOpen, dialogReason, error: null }),

      activate: async (input) => {
        const key = normalizeKey(input);
        set({ busy: true, error: null });
        const reply = await activateKey(key, browserLabel());
        if (!reply.ok) {
          set({ busy: false, error: REASON_TEXT[reply.reason] });
          return false;
        }
        set({
          busy: false,
          licence: { key, activationId: reply.activationId, validatedAt: Date.now() },
          plan: "pro",
        });
        return true;
      },

      recheck: async () => {
        const { licence } = get();
        if (!licence || !needsRecheck(licence, Date.now())) return;
        const reply = await validateKey(licence.key, licence.activationId);
        if (reply.ok) {
          set({ licence: { ...licence, validatedAt: Date.now() }, plan: "pro" });
        } else if (reply.reason === "invalid") {
          // Refunded, revoked or deactivated elsewhere: back to free.
          set({ licence: null, plan: "free" });
        } else {
          // Offline or rate limited: keep Pro within the grace period.
          set({ plan: planFromStored(licence, Date.now()) });
        }
      },

      deactivate: async () => {
        const { licence } = get();
        if (!licence) return;
        set({ busy: true, error: null });
        const ok = await deactivateKey(licence.key, licence.activationId);
        // Forget it locally either way; the key itself still works elsewhere.
        void ok;
        set({ busy: false, licence: null, plan: "free" });
      },
    }),
    {
      name: "cutstream-licence",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ licence: state.licence }),
      // Read after mount so server and first client render agree (both "free").
      skipHydration: true,
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        useLicenceStore.setState({ plan: planFromStored(state.licence, Date.now()), ready: true });
      },
    },
  ),
);

/** Call once per page that shows plan-dependent UI: loads the stored licence and rechecks it. */
export function bootLicence(): void {
  const store = useLicenceStore;
  if (store.getState().ready) return;
  try {
    void Promise.resolve(store.persist.rehydrate()).then(() => {
      if (!store.getState().ready) store.setState({ ready: true });
      void store.getState().recheck();
    });
  } catch {
    store.setState({ ready: true });
  }
}
