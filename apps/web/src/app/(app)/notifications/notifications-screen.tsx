"use client";

import { Card } from "@/components/ui/card";
import { NotificationList } from "@/features/notifications/notification-list";
import { useT } from "@/i18n/i18n";

export function NotificationsScreen() {
  const t = useT();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <h1 className="text-h1">{t("Notifications")}</h1>
      <Card padding="none" className="overflow-hidden">
        <NotificationList pageSize={50} />
      </Card>
      <p className="text-center text-caption text-text-muted">
        {t("Notifications older than 90 days are cleared.")}
      </p>
    </div>
  );
}
