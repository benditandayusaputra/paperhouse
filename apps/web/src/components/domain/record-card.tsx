import { MessageSquareText } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatHours } from "@/lib/format";
import { useT, type T } from "@/i18n/i18n";
import { roleLabel } from "./credit";

type Entry = Schemas["Entry"];

export const recordSurface =
  "relative rounded-card border border-border bg-surface shadow-card before:pointer-events-none before:absolute before:top-0 before:right-0 before:size-5 before:rounded-tr-card before:rounded-bl-control before:bg-[linear-gradient(225deg,var(--color-canvas)_50%,var(--color-border)_50%)] before:content-['']";

export function statusCaption(entry: Entry, t: T) {
  const { current } = entry;
  const role = t(roleLabel(current.role));
  if (entry.status === "verified" && current.verifiedAt) {
    return t("{role} · verified {date}", { role, date: formatDate(current.verifiedAt) });
  }
  if (entry.status === "returned" && current.returnedAt) {
    return t("{role} · returned {date}", { role, date: formatDate(current.returnedAt) });
  }
  if (entry.status === "pending" && current.submittedAt) {
    return t("{role} · submitted {date}", { role, date: formatDate(current.submittedAt) });
  }
  return t("{role} · draft, not submitted", { role });
}

export function weekLabel(entry: Pick<Entry, "weekNo" | "weekStart" | "weekEnd">, t: T) {
  return t("Week {week} · {range}", {
    week: entry.weekNo,
    range: formatDateRange(entry.weekStart, entry.weekEnd),
  });
}

type RecordCardProps = {
  entry: Entry;
  selected?: boolean;
  href?: ComponentProps<typeof Link>["href"];
  showNote?: boolean;
  footer?: ReactNode;
  className?: string;
};

export function RecordCard({
  entry,
  selected,
  href,
  showNote,
  footer,
  className,
}: RecordCardProps) {
  const t = useT();
  const title = entry.current.description.split("\n")[0];
  const body = (
    <>
      <div className="flex items-center justify-between gap-2 pr-4">
        <span className="text-caption text-text-muted">{weekLabel(entry, t)}</span>
        <Badge status={entry.status} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-body-sm font-medium text-text">{title}</span>
        <span className="shrink-0 text-body-sm font-semibold text-ink-navy tabular-nums">
          {formatHours(entry.current.minutes)}
        </span>
      </div>
      <span className="text-caption text-text-muted">{statusCaption(entry, t)}</span>
      {showNote && entry.status === "returned" && entry.current.returnNote && (
        <p className="flex items-start gap-2 rounded-control bg-returned-bg p-3 text-body-sm text-text">
          <MessageSquareText
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="shrink-0 text-returned"
          />
          <span>&ldquo;{entry.current.returnNote}&rdquo;</span>
        </p>
      )}
      {footer}
    </>
  );
  const classes = cn(
    recordSurface,
    "flex flex-col gap-2 px-5 py-4 transition-colors ease-standard",
    selected && "border-paper-blue outline-2 outline-paper-blue",
    href && "hover:border-paper-blue",
    className,
  );
  if (href) {
    return (
      <Link
        href={href}
        scroll={false}
        aria-current={selected ? "true" : undefined}
        className={classes}
      >
        {body}
      </Link>
    );
  }
  return (
    <article aria-current={selected ? "true" : undefined} className={classes}>
      {body}
    </article>
  );
}
