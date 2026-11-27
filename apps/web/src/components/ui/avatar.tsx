import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const avatarVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-full bg-blue-100 font-medium text-ink-navy select-none",
  {
    variants: {
      size: {
        sm: "size-6 text-caption",
        md: "size-8 text-caption",
        lg: "size-12 text-body",
      },
    },
    defaultVariants: { size: "md" },
  },
);

type AvatarProps = ComponentProps<"span"> &
  VariantProps<typeof avatarVariants> & { initials: string };

export function Avatar({ initials, size, className, ...props }: AvatarProps) {
  return (
    <span aria-hidden className={cn(avatarVariants({ size }), className)} {...props}>
      {initials}
    </span>
  );
}
