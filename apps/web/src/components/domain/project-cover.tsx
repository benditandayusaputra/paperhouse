import Image from "next/image";
import { cn } from "@/lib/cn";

const tones = [
  "bg-blue-100 text-ink-navy",
  "bg-verified-bg text-verified",
  "bg-pending-bg text-pending",
  "bg-ai-bg text-ai",
  "bg-returned-bg text-returned",
  "bg-draft-bg text-ink-navy",
];

export function coverTone(title: string) {
  let hash = 0;
  for (const char of title) hash = (hash * 31 + char.codePointAt(0)!) >>> 0;
  return tones[hash % tones.length];
}

export function coverInitials(title: string) {
  const words = title.split(/\s+/).filter((w) => /\p{L}/u.test(w[0] ?? ""));
  return (
    words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "P").slice(0, 2)
  ).toUpperCase();
}

export function ProjectCover({
  title,
  url,
  className,
  alt = "",
}: {
  title: string;
  url?: string;
  className?: string;
  alt?: string;
}) {
  return (
    <div
      className={cn("relative overflow-hidden rounded-card", !url && coverTone(title), className)}
    >
      {url ? (
        <Image src={url} alt={alt} fill unoptimized sizes="100vw" className="object-cover" />
      ) : (
        <span
          aria-hidden
          className="dotgrid flex size-full items-center justify-center text-h2 font-semibold opacity-90"
        >
          {coverInitials(title)}
        </span>
      )}
    </div>
  );
}
