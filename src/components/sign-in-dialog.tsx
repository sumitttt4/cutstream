"use client";

import { useState } from "react";
import { StudioDialog } from "@/components/studio-dialog";
import { authClient } from "@/lib/auth-client";
import { FREE_EXPORTS, FREE_MAX_HEIGHT } from "@/lib/billing/quota";
import { useAccountStore } from "@/store/use-account-store";
import { Button } from "@/components/ui/button";

export function SignInDialog() {
  const open = useAccountStore((state) => state.signInOpen);
  const openSignIn = useAccountStore((state) => state.openSignIn);
  const [pending, setPending] = useState<string | null>(null);

  const signIn = async (provider: "google" | "github") => {
    setPending(provider);
    // Redirect sign-in keeps cross-origin isolation intact (no popups). The take
    // is already saved locally, so it reopens from the recovery banner on return.
    await authClient.signIn.social({
      provider,
      callbackURL: window.location.pathname,
    });
    setPending(null);
  };

  return (
    <StudioDialog open={open} onClose={() => openSignIn(false)} title="Sign in to export" labelledBy="sign-in-title">
      <p className="text-sm leading-6 text-muted-foreground">
        Recording and editing stay free without an account. Exports need one: your first{" "}
        <span className="font-num text-ink">{FREE_EXPORTS}</span> are free, at up to{" "}
        <span className="font-num text-ink">{FREE_MAX_HEIGHT}p</span>.
      </p>
      <div className="flex flex-col gap-2">
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => void signIn("google")}
          disabled={pending !== null}
        >
          {pending === "google" ? "Redirecting…" : "Continue with Google"}
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="w-full"
          onClick={() => void signIn("github")}
          disabled={pending !== null}
        >
          {pending === "github" ? "Redirecting…" : "Continue with GitHub"}
        </Button>
      </div>
      <p className="text-xs leading-5 text-muted-foreground">
        Your take is saved in this browser and reopens after you sign in. By continuing you agree to the{" "}
        <a
          href="/terms"
          target="_blank"
          rel="noopener"
          className="text-ink underline decoration-white/30 underline-offset-2"
        >
          Terms
        </a>{" "}
        and{" "}
        <a
          href="/privacy"
          target="_blank"
          rel="noopener"
          className="text-ink underline decoration-white/30 underline-offset-2"
        >
          Privacy policy
        </a>
        .
      </p>
    </StudioDialog>
  );
}
