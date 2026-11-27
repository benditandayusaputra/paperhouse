import type { Metadata } from "next";
import { InformantSessions } from "@/features/consent/informant-sessions";

export const instant = false;

export const metadata: Metadata = { title: "Informant sessions · PaperHouse" };

export default function InformantSessionsPage() {
  return <InformantSessions />;
}
