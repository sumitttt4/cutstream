"use client";

import { useMemo } from "react";
import { buildCues, type CaptionCue } from "@/lib/captions/captions";
import { useStudioStore } from "@/store/use-studio-store";

/** The open take's caption cues on the current edit, and whether they render. */
export function useCaptions(): { cues: CaptionCue[]; showing: boolean } {
  const review = useStudioStore((state) => state.review);
  const transcript = useStudioStore((state) => state.transcript);
  const captions = useStudioStore((state) => state.captions);
  const kept = useStudioStore((state) => state.cutList?.kept);
  const cues = useMemo(
    () => (transcript && kept ? buildCues(transcript.words, kept, captions.edits) : []),
    [transcript, kept, captions.edits],
  );
  return { cues, showing: Boolean(review) && captions.enabled && cues.length > 0 };
}
