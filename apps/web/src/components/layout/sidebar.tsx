import { BriefcaseBusiness, Ellipsis, GraduationCap } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { cn } from "@/lib/cn";
import { BrandMark } from "./brand";
import { sidebarItems, type Role } from "./nav";

export type Person = { initials: string; name: string; sub: string };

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
  return (
    <nav
      aria-label="Main"
      className={cn(
        "flex h-full w-sidebar shrink-0 flex-col gap-6 bg-ink-navy px-4 py-5 text-surface",
        className,
      )}
    >
      <Link
        href="/"
        className="flex h-11 items-center gap-3 rounded-control px-2 text-h3 text-surface"
      >
        <BrandMark />
        PaperHouse
      </Link>
      <ul className="flex flex-col gap-1">
        {sidebarItems[role].map(({ key, label, href, icon: Icon }) => {
          const isActive = key === active;
          return (
            <li key={key}>
              <Link
                href={href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-11 items-center gap-3 rounded-control px-3 text-body-sm font-medium transition-colors ease-standard",
                  isActive
                    ? "bg-paper-blue text-surface"
                    : "text-surface/85 hover:bg-surface/10 hover:text-surface",
                )}
              >
                <Icon
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className={isActive ? "text-surface" : "text-mist"}
                />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto flex flex-col gap-4">
        {showRoleSwitch && (
          <div className="flex flex-col gap-2">
            <span className="text-caption text-mist">Viewing as</span>
            <div className="grid grid-cols-2 gap-1 rounded-control bg-surface/10 p-1">
              {roleLinks.map(({ role: linkRole, label, href, icon: Icon }) => (
                <Link
                  key={linkRole}
                  href={href}
                  aria-current={linkRole === role ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center justify-center gap-1.5 rounded-control text-body-sm font-medium md:h-9",
                    linkRole === role
                      ? "bg-surface text-ink-navy"
                      : "text-surface/85 hover:text-surface",
                  )}
                >
                  <Icon aria-hidden size={16} strokeWidth={1.75} />
                  {label}
                </Link>
              ))}
            </div>
          </div>
        )}
        <div className="flex items-center gap-3 rounded-control bg-surface/5 p-2">
          <Avatar initials={person.initials} className="bg-paper-blue text-surface" />
          <div className="flex min-w-0 grow flex-col">
            <span className="truncate text-body-sm font-medium">{person.name}</span>
            <span className="truncate text-caption font-normal text-mist">{person.sub}</span>
          </div>
          <Ellipsis aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-mist" />
        </div>
      </div>
    </nav>
  );
}
