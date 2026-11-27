"use client";

import { Languages } from "lucide-react";
import { setLocale, useLocale, useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";

export function LocaleToggle({ className }: { className?: string }) {
  const t = useT();
  const locale = useLocale();
  const next = locale === "id" ? "en" : "id";
  return (
    <button
      type="button"
      onClick={() => setLocale(next)}
      className={cn(
        "relative inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-control px-2 text-body-sm font-semibold text-ink-navy transition-colors ease-standard hover:bg-blue-50 md:h-10",
        className,
      )}
    >
      <Languages aria-hidden size={20} strokeWidth={1.75} />
      {locale.toUpperCase()}
      <span className="sr-only">
        {next === "en" ? t("Switch to English") : t("Switch to Indonesian")}
      </span>
    </button>
  );
}
