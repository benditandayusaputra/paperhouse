import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type StatProps = {
  label: ReactNode;
  value: ReactNode;
  extra?: ReactNode;
  size?: "md" | "lg";
  reverse?: boolean;
  className?: string;
};

export function Stat({ label, value, extra, size = "md", reverse, className }: StatProps) {
  return (
    <div className={cn("flex gap-1", reverse ? "flex-col-reverse" : "flex-col", className)}>
      <span className={cn("text-text-muted", reverse ? "text-body-sm" : "text-caption")}>
        {label}
      </span>
      <span className="flex flex-wrap items-center gap-2">
        <span
          className={cn(
            "font-semibold text-ink-navy tabular-nums",
            size === "lg" ? "text-h1" : "text-h3",
          )}
        >
          {value}
        </span>
        {extra}
      </span>
    </div>
  );
}

export function StatCard({ className, ...props }: StatProps) {
  return (
    <div className={cn("rounded-card border border-border bg-surface p-4", className)}>
      <Stat size="lg" {...props} />
    </div>
  );
}
