import type { Metadata } from "next";
import { Suspense } from "react";
import { AuditLog } from "@/features/admin/audit-log";

export const instant = false;

export const metadata: Metadata = { title: "Audit log · PaperHouse" };

export default function AuditLogPage() {
  return (
    <Suspense>
      <AuditLog />
    </Suspense>
  );
}
