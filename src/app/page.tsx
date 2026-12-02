import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: "CutStream · The screen recorder that cuts while you record",
  description:
    "CutStream removes silence, frozen screens and fumbled takes while you record. Stop on a pre-trimmed timeline and export in your browser.",
  alternates: { canonical: "/" },
};

export default function Home() {
  return <LandingPage />;
}
