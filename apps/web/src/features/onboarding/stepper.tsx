"use client";

import { Check } from "lucide-react";
import { Fragment } from "react";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";

export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  const t = useT();
  return (
    <ol aria-label={t("Progress")} className="flex items-center gap-2 sm:gap-3">
      {steps.map((label, index) => {
        const n = index + 1;
        const state = n < current ? "done" : n === current ? "current" : "upcoming";
        return (
          <Fragment key={label}>
            {index > 0 && (
              <li
                aria-hidden
                className={cn("h-px min-w-4 grow", n <= current ? "bg-paper-blue" : "bg-border")}
              />
            )}
            <li
              aria-current={state === "current" ? "step" : undefined}
              className="flex shrink-0 items-center gap-2"
            >
              <span
                className={cn(
                  "flex size-7 items-center justify-center rounded-full text-caption",
                  state === "upcoming"
                    ? "border border-border bg-surface text-text-muted"
                    : "bg-paper-blue text-on-accent",
                )}
              >
                {state === "done" ? <Check aria-hidden size={16} strokeWidth={1.75} /> : n}
              </span>
              <span
                className={cn(
                  "text-body-sm font-medium",
                  state === "current" ? "text-ink-navy" : "hidden text-text-muted sm:inline",
                )}
              >
                {state === "done" && <span className="sr-only">{t("Done:")} </span>}
                {label}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
