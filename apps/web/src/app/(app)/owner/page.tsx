import type { Metadata } from "next";
import { OwnerHome } from "@/features/projects/owner-home";

export const metadata: Metadata = { title: "Home · PaperHouse" };

export default function OwnerHomePage() {
  return <OwnerHome />;
}
