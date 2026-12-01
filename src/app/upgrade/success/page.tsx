import type { Metadata } from "next";
import { UpgradeSuccess } from "@/components/upgrade-success";

export const metadata: Metadata = { title: "Welcome to Pro · CutStream" };

export default function UpgradeSuccessPage() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 text-ink">
      <UpgradeSuccess />
    </main>
  );
}
