"use client";

import { useMemo } from "react";
import { buildCameraPlan, type CameraPlan } from "@/lib/zoom/camera-plan";
import { useStudioStore } from "@/store/use-studio-store";

/** The open take's auto-zoom plan, or null when it has no pointer data. */
export function useCameraPlan(): { plan: CameraPlan | null } {
  const review = useStudioStore((state) => state.review);
  const zoom = useStudioStore((state) => state.zoom);
  const plan = useMemo(
    () => (review ? buildCameraPlan(review.manifest.pointer, review.manifest.rawDurationSec, zoom) : null),
    [review, zoom],
  );
  return { plan };
}
