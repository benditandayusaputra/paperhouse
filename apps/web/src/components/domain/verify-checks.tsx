"use client";

import { Ban, CircleCheck, CircleHelp, CircleX } from "lucide-react";
import { useT, type T } from "@/i18n/i18n";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";

type VerifyCheck = Schemas["VerifyCheck"];

const dynamicApiText = [
  "Unchanged since {date}",
  "Signed by PaperHouse on {date} and unchanged since. Checked just now.",
  "Something was edited after {date}, so the signature no longer matches. The highlighted fields show what changed.",
  "The current record differs from the snapshot signed on {date}.",
  "Revoked by the student on {date}. The record is no longer shown.",
  "{count} field changed after {date}.",
  "{count} fields changed after {date}.",
  "{count} field changed on {date}.",
  "{count} fields changed on {date}.",
].map((key) => {
  const source = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\{(\w+)\\\}/g, "(?<$1>.+)");
  return [new RegExp(`^${source}$`), key] as const;
});

export function apiText(t: T, text: string) {
  for (const [pattern, key] of dynamicApiText) {
    const match = text.match(pattern);
    if (match) return t(key, match.groups);
  }
  return t(text);
}

function CheckIcon({ check }: { check: VerifyCheck }) {
  const t = useT();
  const props = { size: 20, strokeWidth: 1.75, className: "mt-0.5 shrink-0" } as const;
  if (check.result === "pass") {
    return (
      <CircleCheck
        aria-label={t("Passed")}
        {...props}
        className={cn(props.className, "text-verified")}
      />
    );
  }
  if (check.result === "skipped") {
    return (
      <CircleHelp
        aria-label={t("Not checked")}
        {...props}
        className={cn(props.className, "text-text-muted")}
      />
    );
  }
  const Icon = check.key === "linkActive" ? Ban : CircleX;
  return (
    <Icon aria-label={t("Failed")} {...props} className={cn(props.className, "text-returned")} />
  );
}

export function VerifyChecks({ checks, className }: { checks: VerifyCheck[]; className?: string }) {
  const t = useT();
  const allPassed = checks.every((c) => c.result === "pass");
  return (
    <section
      aria-labelledby="verify-checks"
      className={cn(
        "flex flex-col gap-3 rounded-card border border-border bg-surface p-6",
        className,
      )}
    >
      <h2 id="verify-checks" className="text-h3">
        {allPassed ? t("Checks passed") : t("Checks")}
      </h2>
      <ul className="flex flex-col gap-3">
        {checks.map((check) => (
          <li key={check.key} className="flex items-start gap-3">
            <CheckIcon check={check} />
            <div className="flex flex-col">
              <span className="text-body-sm font-semibold">{apiText(t, check.title)}</span>
              <span className="text-body-sm text-text-muted">{apiText(t, check.detail)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
