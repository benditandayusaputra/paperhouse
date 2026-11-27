"use client";

import { TriangleAlert, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Alert } from "./alert";
import { useT } from "@/i18n/i18n";

type ErrorStateProps = {
  title: ReactNode;
  description?: ReactNode;
  code: string;
  occurredAt?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
};

export function ErrorState({
  title,
  description,
  code,
  occurredAt,
  icon,
  action,
  className,
}: ErrorStateProps) {
  const t = useT();
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      <Alert tone="error" icon={icon} title={title} action={action}>
        {description}
      </Alert>
      <div className="flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-12 text-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-returned-bg text-returned">
          <TriangleAlert aria-hidden size={24} strokeWidth={1.75} />
        </span>
        <p className="text-body-sm text-text-muted">
          {t("Error code")} <span className="font-mono text-mono">{code}</span>
          {occurredAt && <> · {occurredAt}</>}
        </p>
      </div>
    </div>
  );
}
