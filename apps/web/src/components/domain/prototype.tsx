"use client";

import { ArrowRight, Database, Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";
import { mockPersonaKey } from "@/mocks/fixtures/persona-key";

export const mockMode = process.env.NEXT_PUBLIC_API_MOCK === "1";

export function MockDataLabel({ className }: { className?: string }) {
  const t = useT();
  if (!mockMode) return null;
  return (
    <Badge status="draft" icon={Database} className={className}>
      {t("Mock data")}
    </Badge>
  );
}

type PrototypeLinkProps = {
  href: string;
  persona?: "student" | "owner";
  onBeforeNavigate?: () => Promise<unknown>;
  className?: string;
  children: ReactNode;
};

export function PrototypeLink({
  href,
  persona,
  onBeforeNavigate,
  className,
  children,
}: PrototypeLinkProps) {
  if (!mockMode) return null;
  const classes = cn(
    "inline-flex min-h-11 items-center gap-1 font-medium text-paper-blue underline-offset-4 hover:underline",
    className,
  );
  if (!persona) {
    return (
      <Link href={href} className={classes}>
        {children}
        <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
      </Link>
    );
  }
  return (
    <a
      href={href}
      className={classes}
      onClick={async (event) => {
        event.preventDefault();
        sessionStorage.setItem(mockPersonaKey, persona);
        await onBeforeNavigate?.();
        window.location.assign(href);
      }}
    >
      {children}
      <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
    </a>
  );
}

export function PrototypeBar({ children, className }: { children: ReactNode; className?: string }) {
  if (!mockMode) return null;
  return (
    <div
      role="note"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-card border border-dashed border-paper-blue bg-blue-50 px-4 py-2 text-body-sm text-ink-navy",
        className,
      )}
    >
      <Info aria-hidden size={16} strokeWidth={1.75} className="text-paper-blue" />
      {children}
    </div>
  );
}
