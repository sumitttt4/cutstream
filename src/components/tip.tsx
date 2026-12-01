"use client";

import type { ReactElement } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Glaze tooltip around one control. Opens on hover after a short delay and on
 * keyboard focus without animation; the trigger keeps its own aria-label.
 */
export function Tip({
  label,
  side = "top",
  children,
}: {
  label: string;
  side?: "top" | "bottom" | "left" | "right";
  children: ReactElement;
}) {
  return (
    <Tooltip>
      <TooltipTrigger delay={350} render={children} />
      <TooltipContent side={side} className="pointer-events-none">
        {label}
      </TooltipContent>
    </Tooltip>
  );
}
