"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PaywallDialog, startCheckout } from "@/components/paywall-dialog";
import { SignInDialog } from "@/components/sign-in-dialog";
import { CardIcon, LogoutIcon, RocketIcon, SettingsIcon } from "@/components/ui/animated-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { FREE_EXPORTS } from "@/lib/billing/quota";
import { useAccountStore } from "@/store/use-account-store";

/** Header account control: Sign in, or avatar + plan with a Glaze dropdown menu. */
export function AccountMenu() {
  const status = useAccountStore((state) => state.status);
  const user = useAccountStore((state) => state.user);
  const entitlement = useAccountStore((state) => state.entitlement);
  const refresh = useAccountStore((state) => state.refresh);
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const router = useRouter();

  useEffect(() => {
    void refresh();
  }, [refresh]);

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
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button size="lg" variant="outline" className="gap-2 pl-1.5 pr-3" />}>
            <Avatar user={user} />
            <span className={`font-num text-xs tabular-nums ${lifetime ? "text-amber" : "text-muted-foreground"}`}>
              {planLabel}
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={8} className="w-60 p-1.5">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="truncate px-2.5 pb-2 pt-1.5 font-normal">{user.email}</DropdownMenuLabel>
              {lifetime ? (
                <DropdownMenuItem onClick={() => void authClient.customer.portal()}>
                  <SettingsIcon size={16} aria-hidden />
                  Manage purchase
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => void startCheckout()}>
                  <RocketIcon size={16} aria-hidden />
                  Get Lifetime
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => router.push("/pricing")}>
                <CardIcon size={16} aria-hidden />
                Plans
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => void authClient.signOut().then(() => refresh())}>
                <LogoutIcon size={16} aria-hidden />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button size="lg" variant="outline" onClick={() => openSignIn(true)} disabled={status === "loading"}>
          Sign in
        </Button>
      )}
      <SignInDialog />
      <PaywallDialog />
    </>
  );
}

function Avatar({ user }: { user: { name: string; image: string | null } }) {
  if (user.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- tiny remote avatar; no optimisation needed
      <img src={user.image} alt="" className="h-7 w-7 rounded-full" referrerPolicy="no-referrer" />
    );
  }
  return (
    <span className="grid h-7 w-7 place-items-center rounded-full bg-primary text-xs font-bold text-white" aria-hidden>
      {user.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
