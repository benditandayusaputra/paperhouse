import { Suspense } from "react";
import { AppGuard, ShellSkeleton } from "./app-guard";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppGuard>{children}</AppGuard>
    </Suspense>
  );
}
