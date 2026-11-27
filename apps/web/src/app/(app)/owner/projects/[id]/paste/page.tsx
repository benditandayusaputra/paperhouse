import type { Metadata } from "next";
import { PasteScreen } from "@/features/paste/paste-screen";

export const metadata: Metadata = { title: "Paste to post · PaperHouse" };

export default function PastePage() {
  return <PasteScreen />;
}
