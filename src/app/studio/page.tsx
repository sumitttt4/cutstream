import type { Metadata } from "next";
import { StudioShell } from "@/components/studio-shell";

export const metadata: Metadata = {
  title: "Studio · CutStream",
  description: "Record your screen; silence and frozen screens are cut while you record.",
};

export default function StudioPage() {
  return <StudioShell />;
}
