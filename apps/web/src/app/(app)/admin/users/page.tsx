import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminUsers } from "@/features/admin/admin-users";

export const instant = false;

export const metadata: Metadata = { title: "Users · PaperHouse" };

export default function AdminUsersPage() {
  return (
    <Suspense>
      <AdminUsers />
    </Suspense>
  );
}
