"use client";

import { Ellipsis, LogOut, User } from "lucide-react";
import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { Avatar } from "@/components/ui/avatar";
import { useSignOut } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";

export type Person = { initials: string; name: string; sub: string; avatarUrl?: string };

export const menuItemClasses =
  "flex h-11 w-full cursor-pointer items-center gap-3 rounded-control px-3 text-body-sm font-medium text-text outline-none data-highlighted:bg-blue-50";

export function SignOutMenuItem() {
  const t = useT();
  const signOut = useSignOut();
  return (
    <DropdownMenu.Item
      className={menuItemClasses}
      disabled={signOut.isPending}
      onSelect={() => signOut.mutate()}
    >
      <LogOut aria-hidden size={20} strokeWidth={1.75} />
      {t("Sign out")}
    </DropdownMenu.Item>
  );
}

export function AccountMenu({ person }: { person: Person }) {
  const t = useT();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className="flex w-full cursor-pointer items-center gap-3 rounded-control bg-on-nav/5 p-2 text-left hover:bg-on-nav/10">
        <Avatar
          initials={person.initials}
          src={person.avatarUrl}
          className="bg-paper-blue text-on-accent"
        />
        <span className="flex min-w-0 grow flex-col">
          <span className="truncate text-body-sm font-medium">{person.name}</span>
          <span className="truncate text-caption font-normal text-mist">{person.sub}</span>
        </span>
        <Ellipsis aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-mist" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side="top"
          align="start"
          sideOffset={8}
          className="z-50 min-w-56 rounded-card border border-border bg-surface p-1 shadow-modal"
        >
          <DropdownMenu.Item asChild>
            <Link href="/profile" className={menuItemClasses}>
              <User aria-hidden size={20} strokeWidth={1.75} />
              {t("Profile and settings")}
            </Link>
          </DropdownMenu.Item>
          <SignOutMenuItem />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
