"use client";

import { Moon, Sun } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { setTheme, useTheme } from "@/lib/theme";
import { useT } from "@/i18n/i18n";

export function ThemeToggle({ className }: { className?: string }) {
  const t = useT();
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  return (
    <IconButton
      aria-label={next === "dark" ? t("Switch to dark theme") : t("Switch to light theme")}
      onClick={() => setTheme(next)}
      className={className}
    >
      {theme === "dark" ? (
        <Sun aria-hidden strokeWidth={1.75} />
      ) : (
        <Moon aria-hidden strokeWidth={1.75} />
      )}
    </IconButton>
  );
}
