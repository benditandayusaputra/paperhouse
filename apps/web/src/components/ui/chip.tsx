import { cva, type VariantProps } from "class-variance-authority";
import { Check, CircleCheck, TriangleAlert, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const chipVariants = cva(
  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-body-sm whitespace-nowrap",
  {
    variants: {
      variant: {
        neutral: "border border-border bg-surface text-text",
        selected: "border border-paper-blue bg-blue-50 text-paper-blue",
        match: "bg-verified-bg text-verified",
        simulation:
          "rounded-control border border-dashed border-pending bg-pending-bg text-pending",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

const defaultIcons: Partial<Record<NonNullable<ChipProps["variant"]>, LucideIcon>> = {
  selected: Check,
  match: CircleCheck,
  simulation: TriangleAlert,
};

type ChipProps = ComponentProps<"span"> & VariantProps<typeof chipVariants> & { icon?: LucideIcon };

export function Chip({ variant, icon, className, children, ...props }: ChipProps) {
  const Icon = icon ?? defaultIcons[variant ?? "neutral"];
  return (
    <span className={cn(chipVariants({ variant }), className)} {...props}>
      {Icon && <Icon aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />}
      {children}
    </span>
  );
}
