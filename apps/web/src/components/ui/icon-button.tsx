import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const iconButtonVariants = cva(
  "relative inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control transition-colors ease-standard disabled:pointer-events-none disabled:opacity-40 md:size-10 [&_svg]:size-5",
  {
    variants: {
      variant: {
        ghost: "text-ink-navy hover:bg-blue-50",
        outline: "border border-border bg-surface text-ink-navy hover:bg-blue-50",
        onNavy: "text-mist hover:bg-on-nav/10 hover:text-on-nav",
      },
    },
    defaultVariants: { variant: "ghost" },
  },
);

type IconButtonProps = ComponentProps<"button"> &
  VariantProps<typeof iconButtonVariants> & {
    "aria-label": string;
    asChild?: boolean;
    count?: number;
  };

export function IconButton({
  className,
  variant,
  asChild = false,
  count,
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  const classes = cn(iconButtonVariants({ variant }), className);
  const badge =
    count && count > 0 ? (
      <span
        aria-hidden
        className="absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-returned px-1 text-caption text-on-accent"
      >
        {count}
      </span>
    ) : null;
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        <Slot.Slottable>{children}</Slot.Slottable>
        {badge}
      </Slot.Root>
    );
  }
  return (
    <button type={type} className={classes} {...props}>
      {children}
      {badge}
    </button>
  );
}
