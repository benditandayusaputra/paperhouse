import { cva, type VariantProps } from "class-variance-authority";
import Image from "next/image";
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
        xl: "size-20 text-h2",
      },
    },
    defaultVariants: { size: "md" },
  },
);

type AvatarProps = ComponentProps<"span"> &
  VariantProps<typeof avatarVariants> & { initials: string; src?: string };

export function Avatar({ initials, src, size, className, ...props }: AvatarProps) {
  return (
    <span
      aria-hidden
      className={cn(avatarVariants({ size }), src && "overflow-hidden", className)}
      {...props}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          width={96}
          height={96}
          unoptimized
          className="size-full object-cover"
        />
      ) : (
        initials
      )}
    </span>
  );
}
