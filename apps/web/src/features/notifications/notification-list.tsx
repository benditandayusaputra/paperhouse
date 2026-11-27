"use client";

import {
  BadgeCheck,
  Bell,
  Bookmark,
  Clock,
  Handshake,
  RefreshCw,
  RotateCcw,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FieldError } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { useMarkRead, useNotifications, type Notification } from "./queries";
import { useT } from "@/i18n/i18n";

const kindIcons: Record<string, LucideIcon> = {
  application_submitted: UserPlus,
  application_status: Bookmark,
  agreement_ready: Handshake,
  agreement_change_requested: Handshake,
  agreement_approved: Handshake,
  log_due: Clock,
  entry_submitted: Clock,
  entry_returned: RotateCcw,
  entry_verified: BadgeCheck,
};

const toneClasses: Record<Notification["tone"], string> = {
  info: "bg-blue-50 text-paper-blue",
  ok: "bg-verified-bg text-verified",
  warn: "bg-pending-bg text-pending",
  bad: "bg-returned-bg text-returned",
};

function Item({ item, onOpen }: { item: Notification; onOpen: (item: Notification) => void }) {
  const t = useT();
  const Icon = kindIcons[item.kind] ?? Bell;
  const unread = !item.readAt;
  return (
    <li>
      <Link
        href={item.link}
        onClick={() => onOpen(item)}
        className={cn(
          "flex min-h-11 items-start gap-3 border-b border-border px-5 py-3 text-text hover:bg-blue-50",
          unread && "bg-blue-50",
        )}
      >
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-control",
            toneClasses[item.tone],
          )}
        >
          <Icon aria-hidden size={20} strokeWidth={1.75} />
        </span>
        <span className="flex min-w-0 grow flex-col">
          <span className="text-body-sm font-medium">{item.title}</span>
          <span className="text-body-sm text-text-muted">{item.body}</span>
          <span className="text-caption text-text-muted">{formatDate(item.createdAt)}</span>
        </span>
        {unread && (
          <span className="mt-1.5 size-2 shrink-0 rounded-full bg-paper-blue">
            <span className="sr-only">{t("Unread")}</span>
          </span>
        )}
      </Link>
    </li>
  );
}

export function NotificationList({
  pageSize,
  onNavigate,
}: {
  pageSize?: number;
  onNavigate?: () => void;
}) {
  const t = useT();
  const list = useNotifications(pageSize);
  const markRead = useMarkRead();

  if (list.isPending) {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={t("Loading notifications")}
        className="flex flex-col"
      >
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start gap-3 border-b border-border px-5 py-3">
            <Skeleton className="size-9" />
            <div className="flex grow flex-col gap-2">
              <Skeleton className="w-3/5" />
              <Skeleton className="w-4/5" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (list.isError) {
    return (
      <Alert
        tone="error"
        title={t("We could not load notifications")}
        className="m-4"
        action={
          <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
            <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
            {t("Try again")}
          </Button>
        }
      >
        {t("Check your connection and try again.")}{" "}
        <span className="font-mono text-mono">{errorCode("NTF", list.error)}</span>
      </Alert>
    );
  }

  const items = list.data.data;
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title={t("No notifications yet")}
        description={t("We will tell you here when something needs your attention.")}
        className="m-4"
      />
    );
  }

  const fresh = items.filter((n) => !n.readAt);
  const old = items.filter((n) => n.readAt);
  const open = (item: Notification) => {
    if (!item.readAt) markRead.mutate({ ids: [item.id] });
    onNavigate?.();
  };

  return (
    <div className="flex flex-col">
      {fresh.length > 0 && (
        <>
          <div className="flex items-center justify-between gap-2 px-5 pt-4 pb-2">
            <h3 className="text-overline text-text-muted">{t("New")}</h3>
            <Button
              variant="tertiary"
              size="sm"
              loading={markRead.isPending && markRead.variables && "all" in markRead.variables}
              onClick={() => markRead.mutate({ all: true })}
            >
              {t("Mark all as read")}
            </Button>
          </div>
          <ul>
            {fresh.map((item) => (
              <Item key={item.id} item={item} onOpen={open} />
            ))}
          </ul>
        </>
      )}
      {markRead.isError && (
        <div className="px-5 py-2">
          <FieldError>{t("We could not mark that as read. Try again.")}</FieldError>
        </div>
      )}
      {old.length > 0 && (
        <>
          <h3 className="px-5 pt-4 pb-2 text-overline text-text-muted">{t("Earlier")}</h3>
          <ul>
            {old.map((item) => (
              <Item key={item.id} item={item} onOpen={open} />
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
