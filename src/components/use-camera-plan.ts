"use client";

import { useMemo } from "react";
import { autoZoomAllowed } from "@/lib/licence/plan";
import { buildCameraPlan, type CameraPlan } from "@/lib/zoom/camera-plan";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";

/** The open take's auto-zoom plan, or null when it has no pointer data. */
export function useCameraPlan(): { plan: CameraPlan | null; allowed: boolean } {
  const review = useStudioStore((state) => state.review);
  const zoom = useStudioStore((state) => state.zoom);
  const licence = useLicenceStore((state) => state.plan);
  const allowed = review ? autoZoomAllowed(licence, review.manifest.source) : false;
  const plan = useMemo(
    () => (review ? buildCameraPlan(review.manifest.pointer, review.manifest.rawDurationSec, zoom, allowed) : null),
    [review, zoom, allowed],
  );
  return { plan, allowed };
}
