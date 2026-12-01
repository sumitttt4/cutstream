"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PaywallDialog, startCheckout } from "@/components/paywall-dialog";
import { SignInDialog } from "@/components/sign-in-dialog";
import { authClient } from "@/lib/auth-client";
import { FREE_EXPORTS } from "@/lib/billing/quota";
import { useAccountStore } from "@/store/use-account-store";

/** Header account control: Sign in, or avatar + plan with a small menu. */
export function AccountMenu() {
  const status = useAccountStore((state) => state.status);
  const user = useAccountStore((state) => state.user);
  const entitlement = useAccountStore((state) => state.entitlement);
  const refresh = useAccountStore((state) => state.refresh);
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [menu, setMenu] = useState(false);
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  if (status === "disabled") return null;

  const lifetime = entitlement?.plan === "lifetime";
  const planLabel = lifetime
    ? "Lifetime"
    : entitlement
      ? `Free · ${entitlement.remaining ?? 0} of ${FREE_EXPORTS} left`
      : "Free";

  return (
    <>
      {status === "signed-in" && user ? (
        <div ref={wrapRef} className="relative">
          <button
            type="button"
            className="studio-button studio-button-secondary gap-2 pl-1.5 pr-3"
            onClick={() => setMenu((open) => !open)}
            aria-haspopup="menu"
            aria-expanded={menu}
          >
            <Avatar user={user} />
            <span className={`font-num text-xs tabular-nums ${lifetime ? "text-amber" : "text-muted"}`}>
              {planLabel}
            </span>
          </button>
          {menu ? (
            <div
              role="menu"
              className="studio-enter absolute right-0 top-12 z-30 flex w-60 origin-top-right flex-col rounded-panel border border-control-line bg-raised p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
            >
              <p className="truncate px-2.5 pb-2 pt-1.5 text-xs text-muted">{user.email}</p>
              {lifetime ? (
                <MenuItem onSelect={() => void authClient.customer.portal()}>Manage purchase</MenuItem>
              ) : (
                <MenuItem onSelect={() => void startCheckout()}>Get Lifetime</MenuItem>
              )}
              <MenuItem
                onSelect={() => {
                  setMenu(false);
                  router.push("/pricing");
                }}
              >
                Plans
              </MenuItem>
              <MenuItem
                onSelect={() => {
                  void authClient.signOut().then(() => refresh());
                }}
              >
                Sign out
              </MenuItem>
            </div>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          className="studio-button studio-button-secondary"
          onClick={() => openSignIn(true)}
          disabled={status === "loading"}
        >
          Sign in
        </button>
      )}
      <SignInDialog />
      <PaywallDialog />
    </>
  );
}

function MenuItem({ children, onSelect }: { children: string; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="menuitem"
      className="flex h-9 items-center rounded-[8px] px-2.5 text-left text-sm text-ink transition-colors duration-150 hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-none"
      onClick={onSelect}
    >
      {children}
    </button>
  );
}

function Avatar({ user }: { user: { name: string; image: string | null } }) {
  if (user.image) {
    // eslint-disable-next-line @next/next/no-img-element -- tiny remote avatar; no optimisation needed
    return <img src={user.image} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />;
  }
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-xs font-bold text-white" aria-hidden>
      {user.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
