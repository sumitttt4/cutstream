"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, buttonLinkProps } from "@/components/ui/button";
import { keyFromReturnUrl, looksLikeKey } from "@/lib/licence/plan";
import { bootLicence, useLicenceStore } from "@/store/use-licence-store";

/**
 * After Dodo Payments checkout. The payment link's redirect carries the new key
 * (`?license_key=…&status=succeeded`), so it is filled in and activated straight
 * away; otherwise the buyer pastes it from the receipt email.
 */
export function UpgradeSuccess() {
  const plan = useLicenceStore((state) => state.plan);
  const busy = useLicenceStore((state) => state.busy);
  const error = useLicenceStore((state) => state.error);
  const activate = useLicenceStore((state) => state.activate);
  const [key, setKey] = useState("");

  const autoTried = useRef(false);

  useEffect(() => bootLicence(), []);

  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    const fromUrl = keyFromReturnUrl(window.location.search);
    // Keep the key out of the address bar (and history) once it has been read.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
    if (!fromUrl) return;
    // After hydration: show the key in the field, then activate it.
    void Promise.resolve().then(() => {
      setKey(fromUrl);
      if (useLicenceStore.getState().plan !== "pro") void activate(fromUrl);
    });
  }, [activate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!busy && looksLikeKey(key)) await activate(key);
  };

  const active = plan === "pro";

  return (
    <div className="studio-enter flex w-full max-w-md flex-col items-center gap-4 rounded-panel border border-hairline bg-surface p-8 text-center">
      <span className={`h-3 w-3 rounded-full ${active ? "bg-amber" : "bg-primary"}`} aria-hidden />
      <h1 className="text-xl font-bold tracking-[-0.02em]">
        {active ? "CutStream Pro is on" : "Thanks for buying Pro"}
      </h1>
      <p className="text-sm leading-6 text-muted-foreground" role="status">
        {active
          ? "Auto-cut and every Pro feature are active in this browser."
          : "Your licence key is in your receipt email from Dodo Payments. Paste it below to activate this browser."}
      </p>
      {active ? null : (
        <form onSubmit={(event) => void submit(event)} className="flex w-full flex-col gap-2 text-left">
          <label htmlFor="success-key" className="text-[13px] text-muted-foreground">
            Licence key
          </label>
          <div className="flex gap-2">
            <input
              id="success-key"
              value={key}
              onChange={(event) => setKey(event.target.value)}
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "success-error" : undefined}
              className="h-10 min-w-0 flex-1 rounded-[10px] border border-control-line bg-canvas px-3 font-num text-sm text-ink outline-none focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_oklab,var(--ring)_25%,transparent)]"
            />
            <Button type="submit" size="lg" variant="outline" disabled={busy || !looksLikeKey(key)}>
              {busy ? "Checking…" : "Activate"}
            </Button>
          </div>
          {error ? (
            <p id="success-error" className="text-xs leading-5 text-[#ff8a8a]" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
      <Link href="/studio" {...buttonLinkProps(active ? "default" : "outline")}>
        Open the studio
      </Link>
    </div>
  );
}
