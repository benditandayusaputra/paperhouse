import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden
      className={cn(
        "h-4 animate-pulse rounded-control bg-draft-bg motion-reduce:animate-none",
        className,
      )}
      {...props}
    />
  );
}
