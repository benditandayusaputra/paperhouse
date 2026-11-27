import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const controlClasses =
  "w-full rounded-control border border-border bg-surface px-3 text-body text-text transition-colors ease-standard placeholder:text-text-muted hover:border-text-muted focus-visible:border-paper-blue aria-invalid:border-returned disabled:cursor-not-allowed disabled:bg-canvas disabled:text-text-muted md:text-body-sm";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return <input type={type} className={cn(controlClasses, "h-12 md:h-10", className)} {...props} />;
}
