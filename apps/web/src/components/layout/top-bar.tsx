"use client";

import { Bell, Megaphone, Search } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Input } from "@/components/ui/input";
import { NotificationsMenu, notificationsLabel } from "@/features/notifications/notifications-menu";
import { cn } from "@/lib/cn";
import { BrandMark } from "./brand";
import { LocaleToggle } from "./locale-toggle";
import { ThemeToggle } from "./theme-toggle";
import { searchPlaceholders, type Role } from "./nav";
import { useT } from "@/i18n/i18n";

type TopBarProps = {
  role: Role;
  title: string;
  unreadCount?: number;
  className?: string;
};

function NotificationsLink({ unreadCount }: { unreadCount: number }) {
  const t = useT();
  return (
    <IconButton asChild aria-label={notificationsLabel(t, unreadCount)} count={unreadCount}>
      <Link href="/notifications">
        <Bell aria-hidden strokeWidth={1.75} />
      </Link>
    </IconButton>
  );
}

export function TopBar({ role, title, unreadCount = 0, className }: TopBarProps) {
  const t = useT();
  return (
    <>
      <header
        className={cn(
          "hidden h-bar items-center gap-4 border-b border-border bg-surface px-6 lg:flex",
          className,
        )}
      >
        {role === "student" && (
          <form role="search" action="/student/explore" className="relative w-full max-w-md">
            <label htmlFor="global-search" className="sr-only">
              {t("Search")}
            </label>
            <Search
              aria-hidden
              size={20}
              strokeWidth={1.75}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-muted"
            />
            <Input
              id="global-search"
              name="q"
              type="search"
              placeholder={t(searchPlaceholders[role])}
              className="bg-canvas pl-10"
            />
          </form>
        )}
        <div className="grow" />
        <LocaleToggle />
        <ThemeToggle />
        <NotificationsMenu unreadCount={unreadCount} />
        {role === "owner" && (
          <Button asChild>
            <Link href="/owner/projects/new">
              <Megaphone aria-hidden size={20} strokeWidth={1.75} />
              {t("Post a need")}
            </Link>
          </Button>
        )}
      </header>
      <header
        className={cn(
          "flex h-14 items-center gap-3 border-b border-border bg-surface px-4 lg:hidden",
          className,
        )}
      >
        <BrandMark className="size-7" />
        <span className="grow truncate text-h3 text-ink-navy">{t(title)}</span>
        <LocaleToggle />
        <ThemeToggle />
        <NotificationsLink unreadCount={unreadCount} />
      </header>
    </>
  );
}
