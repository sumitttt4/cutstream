"use client";

import { useState, type FormEvent } from "react";
import { StudioDialog } from "@/components/studio-dialog";
import { Button, buttonLinkProps } from "@/components/ui/button";
import { CHECKOUT_URL, PORTAL_URL, PRO_PRICE_LABEL, PRO_REGULAR_PRICE_LABEL } from "@/lib/licence/client";
import { PRO_FEATURES, looksLikeKey } from "@/lib/licence/plan";
import { useLicenceStore } from "@/store/use-licence-store";

/** Buy Pro, enter a licence key, or manage this browser's activation. */
export function LicenceDialog() {
  const open = useLicenceStore((state) => state.dialogOpen);
  const reason = useLicenceStore((state) => state.dialogReason);
  const plan = useLicenceStore((state) => state.plan);
  const licence = useLicenceStore((state) => state.licence);
  const busy = useLicenceStore((state) => state.busy);
  const error = useLicenceStore((state) => state.error);
  const openDialog = useLicenceStore((state) => state.openDialog);
  const activate = useLicenceStore((state) => state.activate);
  const deactivate = useLicenceStore((state) => state.deactivate);
  const [key, setKey] = useState("");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !looksLikeKey(key)) return;
    if (await activate(key)) setKey("");
  };

  const pro = plan === "pro" && licence;

  return (
    <StudioDialog
      open={open}
      onClose={() => openDialog(false)}
      title={pro ? "CutStream Pro is active" : "Unlock CutStream Pro"}
      labelledBy="licence-title"
    >
      {pro ? (
        <>
          <p className="text-sm leading-6 text-muted-foreground">
            Watermark-free 1080p and 4K exports, 3D tilt and your own backgrounds are on in this browser. Licence{" "}
            <span className="font-num text-ink">…{licence.key.slice(-6)}</span>.
          </p>
          <Button size="lg" variant="outline" className="w-full" disabled={busy} onClick={() => void deactivate()}>
            {busy ? "Deactivating…" : "Deactivate in this browser"}
          </Button>
          <p className="text-xs leading-5 text-muted-foreground">
            Deactivating frees this browser&apos;s slot so you can use the key on another one.
          </p>
        </>
      ) : (
        <>
          <p className="text-sm leading-6 text-muted-foreground">
            {reason ? `${reason} ` : ""}Recording, auto-cut, auto-zoom and 720p exports stay free. Pro is a one-time
            licence, no account, that adds:
          </p>
          <ul className="flex flex-col gap-1.5 text-sm">
            {Object.values(PRO_FEATURES).map((feature) => (
              <li key={feature} className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber" aria-hidden />
                {feature}
              </li>
            ))}
          </ul>
          {CHECKOUT_URL ? (
            <a {...buttonLinkProps("default", "lg", "w-full")} href={CHECKOUT_URL} target="_blank" rel="noopener">
              Buy Pro for {PRO_PRICE_LABEL}
              {PRO_REGULAR_PRICE_LABEL && PRO_REGULAR_PRICE_LABEL !== PRO_PRICE_LABEL ? (
                <span className="font-num text-white/60 line-through">{PRO_REGULAR_PRICE_LABEL}</span>
              ) : null}
            </a>
          ) : (
            <p className="text-sm text-muted-foreground">Purchases open soon.</p>
          )}
          <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-2 border-t border-hairline pt-4">
            <label htmlFor="licence-key" className="text-[13px] text-muted-foreground">
              Already bought? Paste your licence key
            </label>
            <div className="flex gap-2">
              <input
                id="licence-key"
                value={key}
                onChange={(event) => setKey(event.target.value)}
                placeholder="CUTSTREAM-XXXX-XXXX"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "licence-error" : undefined}
                className="h-10 min-w-0 flex-1 rounded-[10px] border border-control-line bg-surface px-3 font-num text-sm text-ink outline-none placeholder:text-muted-foreground/60 focus-visible:border-ring focus-visible:shadow-[0_0_0_3px_color-mix(in_oklab,var(--ring)_25%,transparent)]"
              />
              <Button type="submit" size="lg" variant="outline" disabled={busy || !looksLikeKey(key)}>
                {busy ? "Checking…" : "Activate"}
              </Button>
            </div>
            {error ? (
              <p id="licence-error" className="text-xs leading-5 text-[#ff8a8a]" role="alert">
                {error}
              </p>
            ) : (
              <p className="text-xs leading-5 text-muted-foreground">
                It&apos;s in your receipt email
                {PORTAL_URL ? (
                  <>
                    {" "}
                    and in the{" "}
                    <a
                      href={PORTAL_URL}
                      target="_blank"
                      rel="noopener"
                      className="text-ink underline decoration-white/30 underline-offset-2"
                    >
                      customer portal
                    </a>
                  </>
                ) : null}
                .
              </p>
            )}
          </form>
        </>
      )}
    </StudioDialog>
  );
}

/** Header control: "Get Pro" on the free plan, an amber "Pro" chip once licensed. */
export function LicenceButton() {
  const plan = useLicenceStore((state) => state.plan);
  const ready = useLicenceStore((state) => state.ready);
  const openDialog = useLicenceStore((state) => state.openDialog);
  return (
    <>
      {plan === "pro" ? (
        <Button size="lg" variant="outline" className="gap-2 text-amber" onClick={() => openDialog(true)}>
          <span className="h-1.5 w-1.5 rounded-full bg-amber" aria-hidden />
          Pro
        </Button>
      ) : (
        <Button size="lg" variant="outline" onClick={() => openDialog(true)} disabled={!ready}>
          Get Pro
        </Button>
      )}
      <LicenceDialog />
    </>
  );
}

/** Small "Pro" tag beside a locked control. */
export function ProTag() {
  return (
    <span className="rounded-[5px] border border-amber/40 bg-amber/10 px-1.5 py-px text-[10px] font-semibold text-amber">
      Pro
    </span>
  );
}
