"use client";

import { LayoutDashboard } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { sessionHome, useSession } from "@/features/me/queries";
import { cn } from "@/lib/cn";
import { demoProjectSlug } from "@/lib/demo";
import { BrandMark } from "./brand";
import { LocaleToggle } from "./locale-toggle";
import { ThemeToggle } from "./theme-toggle";
import { useT } from "@/i18n/i18n";

const publicLinks = [
  { label: "How it works", href: "/#how" },
  { label: "Projects", href: `/projects/${demoProjectSlug}` },
  { label: "Verify a record", href: "/verify" },
];

export function PubBar({
  showSignIn = true,
  className,
}: {
  showSignIn?: boolean;
  className?: string;
}) {
  const t = useT();
  const session = useSession();
  return (
    <header className={cn("h-bar border-b border-border bg-surface", className)}>
      <div className="mx-auto flex h-full max-w-content items-center gap-1 px-4 sm:gap-2 md:gap-8 md:px-6">
        <Link href="/" className="flex h-11 items-center gap-2 text-h3 text-ink-navy">
          <BrandMark />
          PaperHouse
        </Link>
        <nav aria-label={t("Public")} className="hidden md:block">
          <ul className="flex items-center gap-6">
            {publicLinks.map(({ label, href }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex h-11 items-center text-body-sm font-medium text-text-muted hover:text-ink-navy"
                >
                  {t(label)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grow" />
        <LocaleToggle />
        <ThemeToggle />
        {session.data ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={sessionHome(session.data)}>
              <LayoutDashboard aria-hidden size={16} strokeWidth={1.75} />
              {t("Dashboard")}
            </Link>
          </Button>
        ) : (
          showSignIn &&
          !session.isPending && (
            <Button asChild variant="secondary" size="sm">
              <Link href="/signin">{t("Sign in")}</Link>
            </Button>
          )
        )}
      </div>
    </header>
  );
}
