import { QrCode } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/cn";

type QrImageProps = { src?: string; alt: string; className?: string };

export function QrImage({ src, alt, className }: QrImageProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-control border border-border bg-surface p-2",
        className,
      )}
    >
      {src ? (
        <Image src={src} alt={alt} width={256} height={256} unoptimized className="size-full" />
      ) : (
        <QrCode role="img" aria-label={alt} strokeWidth={1.25} className="size-3/4 text-ink-navy" />
      )}
    </div>
  );
}

export function displayUrl(url: string) {
  return url.replace(/^https?:\/\//, "");
}
