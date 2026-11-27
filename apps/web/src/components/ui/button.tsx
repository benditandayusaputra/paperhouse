import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-control font-medium transition-colors ease-standard disabled:pointer-events-none disabled:opacity-40 aria-disabled:pointer-events-none aria-disabled:opacity-40 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-paper-blue text-on-accent hover:bg-paper-blue/85",
        secondary:
          "border border-border bg-surface text-paper-blue hover:border-paper-blue hover:bg-blue-50",
        tertiary: "bg-transparent text-paper-blue hover:bg-blue-50",
        destructive: "bg-returned text-on-accent hover:bg-returned/85",
      },
      size: {
        md: "h-12 px-4 text-body md:h-10 md:text-body-sm",
        lg: "h-12 px-5 text-body",
        sm: "h-8 px-3 text-body-sm after:absolute after:-inset-y-1.5 after:inset-x-0 after:content-['']",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    loading?: boolean;
  };

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot.Root className={classes} {...props}>
        {children}
      </Slot.Root>
    );
  }
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading && (
        <LoaderCircle aria-hidden size={20} strokeWidth={1.75} className="animate-spin" />
      )}
      {children}
    </button>
  );
}
