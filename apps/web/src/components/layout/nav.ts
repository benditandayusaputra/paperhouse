import {
  BadgeCheck,
  CircleCheck,
  FolderOpen,
  Globe,
  Handshake,
  History,
  House,
  LayoutDashboard,
  MessageSquareText,
  NotebookPen,
  PiggyBank,
  Search,
  Send,
  User,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";

export type Role = "student" | "owner" | "admin";

export type Feature = "pasteToPost" | "consent" | "funding";

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  feature?: Feature;
};

export const sidebarItems: Record<Role, NavItem[]> = {
  student: [
    { key: "home", label: "Home", href: "/student", icon: House },
    { key: "explore", label: "Explore needs", href: "/student/explore", icon: Search },
    { key: "applications", label: "My applications", href: "/student/applications", icon: Send },
    { key: "agreements", label: "Agreements", href: "/student/agreements", icon: Handshake },
    { key: "logbook", label: "Logbook", href: "/student/logbook", icon: NotebookPen },
    { key: "portfolio", label: "Portfolio", href: "/student/portfolio", icon: BadgeCheck },
    { key: "profile", label: "Profile", href: "/profile", icon: User },
  ],
  owner: [
    { key: "home", label: "Home", href: "/owner", icon: House },
    { key: "projects", label: "My projects", href: "/owner/projects", icon: FolderOpen },
    { key: "applicants", label: "Applicants", href: "/owner/applicants", icon: UserCheck },
    { key: "agreements", label: "Agreements", href: "/owner/agreements", icon: Handshake },
    { key: "verify", label: "Verify logs", href: "/owner/verify", icon: CircleCheck },
    {
      key: "sessions",
      label: "Informant sessions",
      href: "/owner/sessions",
      icon: MessageSquareText,
      feature: "consent",
    },
    {
      key: "funding",
      label: "Funding",
      href: "/owner/funding",
      icon: PiggyBank,
      feature: "funding",
    },
    { key: "profile", label: "Profile", href: "/profile", icon: User },
  ],
  admin: [
    { key: "overview", label: "Overview", href: "/admin", icon: LayoutDashboard },
    { key: "domains", label: "Campus domains", href: "/admin/domains", icon: Globe },
    { key: "users", label: "Users", href: "/admin/users", icon: Users },
    { key: "audit", label: "Audit log", href: "/admin/audit", icon: History },
  ],
};

const tabKeys: Record<Role, { key: string; label: string }[]> = {
  student: [
    { key: "home", label: "Home" },
    { key: "explore", label: "Explore" },
    { key: "logbook", label: "Logbook" },
    { key: "portfolio", label: "Portfolio" },
  ],
  owner: [
    { key: "home", label: "Home" },
    { key: "projects", label: "Projects" },
    { key: "verify", label: "Verify" },
    { key: "applicants", label: "Applicants" },
  ],
  admin: [
    { key: "overview", label: "Overview" },
    { key: "domains", label: "Domains" },
    { key: "users", label: "Users" },
    { key: "audit", label: "Audit log" },
  ],
};

export function visibleItems(role: Role, features?: Partial<Record<Feature, boolean>>) {
  return sidebarItems[role].filter((item) => !item.feature || features?.[item.feature]);
}

export function tabItems(role: Role, features?: Partial<Record<Feature, boolean>>) {
  const items = visibleItems(role, features);
  const tabs = tabKeys[role].map(({ key, label }) => ({
    ...items.find((item) => item.key === key)!,
    label,
  }));
  const more = items.filter((item) => !tabs.some((tab) => tab.key === item.key));
  return { tabs, more };
}

export const searchPlaceholders: Record<Role, string> = {
  student: "Search needs, projects, skills",
  owner: "Search projects, applicants, logs",
  admin: "Search domains, users, events",
};
