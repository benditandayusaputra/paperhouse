"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { Popover } from "radix-ui";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { IconButton } from "@/components/ui/icon-button";
import { NotificationList } from "./notification-list";
import { useT, type T } from "@/i18n/i18n";

const footerLink =
  "inline-flex min-h-11 items-center text-body-sm font-medium text-paper-blue underline-offset-4 hover:underline";

export function notificationsLabel(t: T, unreadCount: number) {
  return unreadCount > 0
    ? t("Notifications, {count} unread", { count: unreadCount })
    : t("Notifications");
}

export function NotificationsMenu({ unreadCount }: { unreadCount: number }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <IconButton aria-label={notificationsLabel(t, unreadCount)} count={unreadCount}>
          <Bell aria-hidden strokeWidth={1.75} />
        </IconButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          aria-labelledby="notifications-heading"
          className="z-50 flex max-h-[calc(100dvh-6rem)] w-100 flex-col overflow-hidden rounded-card border border-border bg-surface shadow-modal"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-5 py-4">
            <h2 id="notifications-heading" className="text-h3">
              {t("Notifications")}
            </h2>
            {unreadCount > 0 && (
              <Badge status="active" icon={Bell}>
                {t("{count} new", { count: unreadCount })}
              </Badge>
            )}
          </div>
          <div className="min-h-0 grow overflow-y-auto">
            <NotificationList pageSize={10} onNavigate={close} />
          </div>
          <div className="flex justify-between border-t border-border px-5 py-1">
            <Link href="/profile?tab=privacy" onClick={close} className={footerLink}>
              {t("Notification settings")}
            </Link>
            <Link href="/notifications" onClick={close} className={footerLink}>
              {t("See all")}
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
