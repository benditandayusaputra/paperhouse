"use client";

import { BriefcaseBusiness, GraduationCap } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { AccountMenu, type Person } from "./account-menu";
import { BrandMark } from "./brand";
import { visibleItems, type Role } from "./nav";
import { useConfig } from "@/features/me/queries";
import { useT } from "@/i18n/i18n";

type SidebarProps = {
  role: Role;
  active: string;
  person: Person;
  showRoleSwitch?: boolean;
  className?: string;
};

const roleLinks = [
  { role: "student", label: "Student", href: "/student", icon: GraduationCap },
  { role: "owner", label: "Owner", href: "/owner", icon: BriefcaseBusiness },
] as const;

export function Sidebar({
  role,
  active,
  person,
  showRoleSwitch = role !== "admin",
  className,
}: SidebarProps) {
  const t = useT();
  const config = useConfig();
  return (
    <nav
      aria-label={t("Main")}
      className={cn(
        "flex h-full w-sidebar shrink-0 flex-col gap-6 bg-nav px-4 py-5 text-on-nav",
        className,
      )}
    >
      <Link
        href="/"
        className="flex h-11 items-center gap-3 rounded-control px-2 text-h3 text-on-nav"
      >
        <BrandMark />
        PaperHouse
      </Link>
      <ul className="flex flex-col gap-1">
        {visibleItems(role, config.data?.features).map(({ key, label, href, icon: Icon }) => {
          const isActive = key === active;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-control px-3 text-body-sm font-medium transition-colors ease-standard",
                  isActive
                    ? "bg-on-nav/15 text-on-nav"
                    : "text-on-nav/85 hover:bg-on-nav/10 hover:text-on-nav",
                )}
              >
                <Icon
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className={isActive ? "text-on-nav" : "text-mist"}
                />
                {t(label)}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-4">
        {showRoleSwitch && (
          <div className="flex flex-col gap-2">
            <span className="text-caption text-mist">{t("Viewing as")}</span>
            <div className="grid grid-cols-2 gap-1 rounded-control bg-on-nav/10 p-1">
              {roleLinks.map(({ role: linkRole, label, href, icon: Icon }) => (
                <Link
                  key={linkRole}
                  href={href}
                  aria-current={linkRole === role ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center justify-center gap-1.5 rounded-control text-body-sm font-medium md:h-9",
                    linkRole === role ? "bg-on-nav text-nav" : "text-on-nav/85 hover:text-on-nav",
                  )}
                >
                  <Icon aria-hidden size={16} strokeWidth={1.75} />
                  {t(label)}
                </Link>
              ))}
            </div>
          </div>
        )}
        <AccountMenu person={person} />
      </div>
    </nav>
  );
}
