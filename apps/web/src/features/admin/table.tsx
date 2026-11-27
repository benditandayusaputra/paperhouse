import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { useT } from "@/i18n/i18n";

type Column = string | { label: string; align?: "right"; hidden?: boolean };

type Row = { key: string | number; cells: ReactNode[]; selected?: boolean };

function column(c: Column) {
  return typeof c === "string" ? { label: c } : c;
}

export function DataTable({
  columns,
  rows,
  className,
  caption,
}: {
  columns: Column[];
  rows: Row[];
  className: string;
  caption: string;
}) {
  const cols = columns.map(column);
  return (
    <div
      role="region"
      aria-label={caption}
      tabIndex={0}
      className="relative overflow-x-auto rounded-card border border-border bg-surface"
    >
      <table className={cn("w-full text-left text-body-sm", className)}>
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-canvas text-text-muted">
          <tr>
            {cols.map((c) => (
              <th
                key={c.label}
                scope="col"
                className={cn("px-4 py-3 font-medium", c.align === "right" && "text-right")}
              >
                {c.hidden ? <span className="sr-only">{c.label}</span> : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.key}
              className={cn(
                "border-t border-border",
                row.selected ? "bg-blue-50" : "hover:bg-canvas",
              )}
            >
              {row.cells.map((cell, i) => (
                <td
                  key={i}
                  className={cn(
                    "px-4 py-3 align-top",
                    cols[i]?.align === "right" && "text-right",
                    cols[i]?.hidden && "py-2 text-right",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TableLoading({ label }: { label: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-14 w-full rounded-card" />
      ))}
    </div>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  noun,
  href,
}: {
  page: number;
  pageSize: number;
  total: number;
  noun: string;
  href: (page: number) => string;
}) {
  const t = useT();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  const shown = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((p) => p >= 1 && p <= pages)
    .sort((a, b) => a - b);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-body-sm text-text-muted">
      <span>{t("Showing {first} to {last} of {total} {noun}", { first, last, total, noun })}</span>
      {pages > 1 && (
        <nav aria-label={t("Pages")} className="flex items-center gap-1">
          {shown.map((p, i) => (
            <span key={p} className="flex items-center gap-1">
              {i > 0 && p - shown[i - 1] > 1 && <span aria-hidden>...</span>}
              <Link
                href={href(p)}
                aria-current={p === page ? "page" : undefined}
                aria-label={t("Page {page}", { page: p })}
                className={cn(
                  "flex size-11 items-center justify-center rounded-control font-medium md:size-9",
                  p === page ? "bg-blue-50 text-paper-blue" : "hover:bg-canvas hover:text-ink-navy",
                )}
              >
                {p}
              </Link>
            </span>
          ))}
        </nav>
      )}
    </div>
  );
}
