import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const cardVariants = cva("rounded-card bg-surface", {
  variants: {
    variant: { raised: "shadow-card", flat: "border border-border" },
    padding: { md: "p-6", sm: "p-4", none: "" },
  },
  defaultVariants: { variant: "raised", padding: "md" },
});

type CardProps = ComponentProps<"div"> & VariantProps<typeof cardVariants>;

export function Card({ variant, padding, className, ...props }: CardProps) {
  return <div className={cn(cardVariants({ variant, padding }), className)} {...props} />;
}
