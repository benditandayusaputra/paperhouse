"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { Role } from "./nav";
import { type Person } from "./account-menu";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";
import { TopBar } from "./top-bar";
import { useT } from "@/i18n/i18n";

type AppShellProps = {
  role: Role;
  active: string;
  title: string;
  person: Person;
  unreadCount?: number;
  showRoleSwitch?: boolean;
  className?: string;
  children: ReactNode;
};

export function AppShell({
  role,
  active,
  title,
  person,
  unreadCount,
  showRoleSwitch,
  className,
  children,
}: AppShellProps) {
  const t = useT();
  return (
    <div className={cn("flex min-h-dvh bg-canvas", className)}>
      <a
        href="#main"
        className="sr-only z-50 rounded-control bg-surface px-4 py-3 text-body-sm font-medium text-paper-blue focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("Skip to content")}
      </a>
      <Sidebar
        role={role}
        active={active}
        person={person}
        showRoleSwitch={showRoleSwitch}
        className="sticky top-0 hidden h-dvh lg:flex"
      />
      <div className="flex min-w-0 grow flex-col">
        <TopBar role={role} title={title} unreadCount={unreadCount} className="sticky top-0 z-30" />
        <main
          id="main"
          className="mx-auto w-full max-w-content grow px-4 pt-6 pb-24 lg:px-8 lg:py-8"
        >
          {children}
        </main>
      </div>
      <TabBar role={role} active={active} className="fixed inset-x-0 bottom-0 z-30 lg:hidden" />
    </div>
  );
}
