import { Inbox, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type EmptyStateProps = {
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
};

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "dotgrid flex flex-col items-center gap-3 rounded-card border border-border bg-surface px-6 py-12 text-center",
        className,
      )}
    >
      <span className="flex size-12 items-center justify-center rounded-full bg-blue-50 text-paper-blue">
        <Icon aria-hidden size={24} strokeWidth={1.75} />
      </span>
      <h3 className="text-h3">{title}</h3>
      {description && <p className="max-w-sm text-body-sm text-text-muted">{description}</p>}
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
