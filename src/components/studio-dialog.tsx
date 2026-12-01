"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

/**
 * Native <dialog> modal: focus trapping, Esc and inert background come from the
 * platform. Enters with a short ease-out (rare, so it may animate); exits instantly.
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
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className="studio-dialog m-auto w-[min(100%-2rem,26rem)] rounded-panel border border-control-line bg-raised p-0 text-ink shadow-[0_24px_64px_rgba(0,0,0,0.6)] backdrop:bg-black/70"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-start justify-between gap-4">
          <h2 id={labelledBy} className="text-base font-bold tracking-[-0.01em]">
            {title}
          </h2>
          <button
            type="button"
            className="studio-chip studio-chip-icon -mr-1 -mt-1"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={14} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
