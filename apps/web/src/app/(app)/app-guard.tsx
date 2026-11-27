"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { sidebarItems, type Role } from "@/components/layout/nav";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { useMe, useSetView } from "@/features/me/queries";
import { useNotificationStream } from "@/features/notifications/use-notification-stream";
import type { Me } from "@/lib/api/types";
import { errorCode } from "@/lib/api/errors";
import { useT, type T } from "@/i18n/i18n";

function roleFor(pathname: string, me?: Me): Role {
  const segment = pathname.split("/")[1];
  if (segment === "student" || segment === "owner" || segment === "admin") return segment;
  if (me && !me.capabilities.student && !me.capabilities.owner && me.capabilities.admin)
    return "admin";
  return me?.lastView ?? "student";
}

function activeKey(rawPath: string, role: Role) {
  const pathname = rawPath.startsWith("/student/projects/") ? "/student/explore" : rawPath;
  const items = sidebarItems[role];
  const match = [...items]
    .sort((a, b) => b.href.length - a.href.length)
    .find((item) => pathname === item.href || pathname.startsWith(`${item.href}/`));
  return match ?? items[0];
}

function subtitle(t: T, me: Me) {
  if (me.title) return me.title;
  if (me.program)
    return me.semester
      ? `${me.program} · ${t("Semester {semester}", { semester: me.semester })}`
      : me.program;
  return me.email;
}

export function AppGuard({ children }: { children: ReactNode }) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const me = useMe();
  const setView = useSetView();
  useNotificationStream(Boolean(me.data?.onboardedAt));
  const role = roleFor(pathname, me.data);
  const allowed = me.data ? me.data.capabilities[role] : false;

  useEffect(() => {
    if (!me.data) return;
    if (!me.data.onboardedAt) router.replace("/onboarding");
    else if (!allowed) router.replace("/403");
  }, [me.data, allowed, router]);

  const view = role === "admin" ? undefined : role;
  const lastView = me.data?.lastView;
  const canSwitch = me.data?.capabilities.student && me.data?.capabilities.owner;
  const { mutate } = setView;
  useEffect(() => {
    if (canSwitch && view && lastView && view !== lastView) mutate(view);
  }, [canSwitch, view, lastView, mutate]);

  if (me.isError) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-content items-center justify-center p-6">
        <ErrorState
          title={t("We could not load your account")}
          description={t("Check your connection and try again.")}
          code={errorCode("APP", me.error)}
          action={<Button onClick={() => me.refetch()}>{t("Try again")}</Button>}
        />
      </main>
    );
  }

  if (!me.data || !me.data.onboardedAt || !allowed) return <ShellSkeleton />;

  const active = activeKey(pathname, role);
  return (
    <AppShell
      role={role}
      active={active.key}
      title={active.label}
      person={{
        initials: me.data.initials,
        name: me.data.name,
        sub: subtitle(t, me.data),
        avatarUrl: me.data.avatarUrl,
      }}
      unreadCount={me.data.unreadNotifications}
      showRoleSwitch={Boolean(canSwitch)}
    >
      {children}
    </AppShell>
  );
}

export function ShellSkeleton() {
  const t = useT();
  return (
    <div className="flex min-h-dvh" role="status" aria-busy="true" aria-label={t("Loading")}>
      <div className="hidden w-sidebar bg-nav lg:block" />
      <div className="flex grow flex-col gap-4 p-8">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-40 w-full" />
      </div>
    </div>
  );
}
