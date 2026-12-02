import type { Metadata } from "next";
import { StudioShell } from "@/components/studio-shell";

export const metadata: Metadata = {
  title: "Free online screen recorder | CutStream Studio",
  description:
    "Record your screen and microphone in the browser, cut by hand or automatically, and export MP4 for free. No account, no watermark, nothing uploaded.",
  alternates: { canonical: "/studio" },
};

export default function StudioPage() {
  return <StudioShell />;
}
