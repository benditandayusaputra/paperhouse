"use client";

import { Menu } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { cn } from "@/lib/cn";
import { SignOutMenuItem } from "./account-menu";
import { tabItems, type Role } from "./nav";
import { useConfig } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";

type TabBarProps = { role: Role; active: string; className?: string };

const tabClasses =
  "flex h-full min-w-0 flex-col items-center justify-center gap-1 text-caption transition-colors ease-standard";

export function TabBar({ role, active, className }: TabBarProps) {
  const config = useConfig();
  const { tabs, more } = tabItems(role, config.data?.features);
  const moreActive = more.some((item) => item.key === active);
  const t = useT();
  return (
    <nav
      aria-label={t("Main")}
      className={cn("grid h-bar border-t border-border bg-surface", "grid-cols-5", className)}
    >
      {tabs.map(({ key, label, href, icon: Icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === active ? "page" : undefined}
          className={cn(
            tabClasses,
            key === active ? "text-paper-blue" : "text-text-muted hover:text-ink-navy",
          )}
        >
          <Icon aria-hidden size={20} strokeWidth={1.75} />
          <span className="truncate">{t(label)}</span>
        </Link>
      ))}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger
          className={cn(
            tabClasses,
            "cursor-pointer",
            moreActive ? "text-paper-blue" : "text-text-muted hover:text-ink-navy",
          )}
        >
          <Menu aria-hidden size={20} strokeWidth={1.75} />
          {t("More")}
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            side="top"
            align="end"
            sideOffset={8}
            className="z-50 min-w-56 rounded-card border border-border bg-surface p-1 shadow-modal"
          >
            {more.map(({ key, label, href, icon: Icon }) => (
              <DropdownMenu.Item key={key} asChild>
                <Link
                  href={href}
                  aria-current={key === active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-control px-3 text-body-sm font-medium outline-none data-highlighted:bg-blue-50",
                    key === active ? "text-paper-blue" : "text-text",
                  )}
                >
                  <Icon aria-hidden size={20} strokeWidth={1.75} />
                  {t(label)}
                </Link>
              </DropdownMenu.Item>
            ))}
            {more.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-border" />}
            <SignOutMenuItem />
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    </nav>
  );
}
