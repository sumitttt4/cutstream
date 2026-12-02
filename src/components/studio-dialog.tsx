"use client";

import type { ReactNode } from "react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

/**
 * Glaze modal (Base UI dialog): focus trap, Esc, outside click and an inert
 * background come from the primitive. Opens on a short ease-out, closes faster.
 */
export function StudioDialog({
  open,
  onClose,
  title,
  children,
  labelledBy,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  labelledBy: string;
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        aria-labelledby={labelledBy}
        className="w-[min(100%-2rem,26rem)] max-w-none gap-4 rounded-panel border border-control-line bg-raised p-5 text-ink shadow-[0_24px_64px_rgba(0,0,0,0.6)] ring-0 sm:max-w-none"
      >
        <DialogTitle id={labelledBy} className="pr-8 text-base font-bold leading-tight tracking-[-0.01em]">
          {title}
        </DialogTitle>
        {children}
      </DialogContent>
    </Dialog>
  );
}
