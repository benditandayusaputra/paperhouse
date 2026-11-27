import { House } from "lucide-react";
import { cn } from "@/lib/cn";

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-control bg-paper-blue text-on-accent",
        className,
      )}
    >
      <House size={20} strokeWidth={1.75} />
    </span>
  );
}
