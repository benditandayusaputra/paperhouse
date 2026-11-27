"use client";

import { Minus, Plus } from "lucide-react";
import type { ComponentProps } from "react";
import { IconButton } from "@/components/ui/icon-button";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";

type HoursStepperProps = Omit<ComponentProps<"input">, "value" | "onChange" | "type"> & {
  value: number;
  onValueChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
};

function format(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function HoursStepper({
  value,
  onValueChange,
  step = 1,
  min = 0,
  max = 40,
  className,
  ...props
}: HoursStepperProps) {
  const t = useT();
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next / step) * step));
  return (
    <div
      className={cn(
        "flex h-12 items-center rounded-control border border-border bg-surface has-[input:focus-visible]:border-paper-blue has-[input[aria-invalid=true]]:border-returned md:h-10",
        className,
      )}
    >
      <IconButton
        aria-label={t("Fewer hours")}
        onClick={() => onValueChange(clamp(value - step))}
        disabled={value <= min}
      >
        <Minus aria-hidden strokeWidth={1.75} />
      </IconButton>
      <div className="flex grow items-center justify-center gap-1 text-body-sm">
        <input
          {...props}
          type="number"
          inputMode="decimal"
          step={step}
          min={min}
          max={max}
          value={format(value)}
          onChange={(e) => onValueChange(e.target.valueAsNumber || 0)}
          className="w-12 [appearance:textfield] bg-transparent text-right font-semibold text-text outline-none [&::-webkit-inner-spin-button]:appearance-none"
        />
        <span className="text-text-muted">{t("h")}</span>
      </div>
      <IconButton
        aria-label={t("More hours")}
        onClick={() => onValueChange(clamp(value + step))}
        disabled={value >= max}
      >
        <Plus aria-hidden strokeWidth={1.75} />
      </IconButton>
    </div>
  );
}
