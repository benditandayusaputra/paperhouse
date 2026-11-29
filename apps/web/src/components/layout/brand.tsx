import { cn } from "@/lib/cn";

export function BrandGlyph({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      <path d="M4 10.4 12 3.6l8 6.8V16l-5 5H6a2 2 0 0 1-2-2Z" />
      <path d="M20 16h-3.5a1.5 1.5 0 0 0-1.5 1.5V21" />
      <path d="M8.5 13.5h7M8.5 16.5h4" />
    </svg>
  );
}

export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-control bg-paper-blue text-on-accent",
        className,
      )}
    >
      <BrandGlyph />
    </span>
  );
}
