"use client";

import { useMemo } from "react";
import { buildCues, type CaptionCue } from "@/lib/captions/captions";
import { captionsAllowed } from "@/lib/licence/plan";
import { useLicenceStore } from "@/store/use-licence-store";
import { useStudioStore } from "@/store/use-studio-store";

/** The open take's caption cues on the current edit, and whether they render. */
export function useCaptions(): { cues: CaptionCue[]; allowed: boolean; showing: boolean } {
  const review = useStudioStore((state) => state.review);
  const transcript = useStudioStore((state) => state.transcript);
  const captions = useStudioStore((state) => state.captions);
  const kept = useStudioStore((state) => state.cutList?.kept);
  const plan = useLicenceStore((state) => state.plan);
  const allowed = review ? captionsAllowed(plan, review.manifest.source) : false;
  const cues = useMemo(
    () => (transcript && kept ? buildCues(transcript.words, kept, captions.edits) : []),
    [transcript, kept, captions.edits],
  );
  return { cues, allowed, showing: allowed && captions.enabled && cues.length > 0 };
}
