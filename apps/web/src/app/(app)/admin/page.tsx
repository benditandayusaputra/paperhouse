import type { Metadata } from "next";
import { AdminOverview } from "@/features/admin/admin-overview";

export const instant = false;

export const metadata: Metadata = { title: "Admin overview · PaperHouse" };

export default function AdminPage() {
  return <AdminOverview />;
}
