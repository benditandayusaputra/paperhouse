import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { NotificationList } from "@/features/notifications/notification-list";

export const metadata: Metadata = { title: "Notifications · PaperHouse" };

export default function NotificationsPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <h1 className="text-h1">Notifications</h1>
      <Card padding="none" className="overflow-hidden">
        <NotificationList pageSize={50} />
      </Card>
      <p className="text-center text-caption text-text-muted">
        Notifications older than 90 days are cleared.
      </p>
    </div>
  );
}
