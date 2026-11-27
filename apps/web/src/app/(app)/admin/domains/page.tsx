import type { Metadata } from "next";
import { CampusDomains } from "@/features/admin/campus-domains";

export const metadata: Metadata = { title: "Campus domains · PaperHouse" };

export default function CampusDomainsPage() {
  return <CampusDomains />;
}
