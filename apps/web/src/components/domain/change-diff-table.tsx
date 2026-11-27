"use client";

import { ArrowRight, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useT } from "@/i18n/i18n";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";

type VerifyDiff = Schemas["VerifyDiff"];

export function groupDiffs(diffs: VerifyDiff[]) {
  const groups = new Map<string, VerifyDiff[]>();
  for (const diff of diffs) {
    const key = diff.context ?? "";
    groups.set(key, [...(groups.get(key) ?? []), diff]);
  }
  return [...groups.entries()].map(([context, rows]) => ({ context, rows }));
}

type ChangeDiffTableProps = {
  diffs: VerifyDiff[];
  beforeLabel: string;
  afterLabel?: string;
  className?: string;
};

export function ChangeDiffTable({
  diffs,
  beforeLabel,
  afterLabel,
  className,
}: ChangeDiffTableProps) {
  const t = useT();
  return (
    <div className={cn("flex flex-col gap-4", className)}>
      {groupDiffs(diffs).map(({ context, rows }) => (
        <div key={context} className="flex flex-col gap-3">
          {context && <p className="text-body-sm text-text-muted">{context}</p>}
          <div
            role="region"
            aria-label={context || t("What changed")}
            tabIndex={0}
            className="overflow-x-auto rounded-control border border-border"
          >
            <table className="w-full min-w-96 border-collapse text-left text-body-sm">
              <thead className="bg-canvas text-caption text-text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {t("Field")}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {beforeLabel}
                  </th>
                  <th scope="col" className="px-4 py-3 font-medium">
                    {afterLabel ?? t("Now")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const changed = row.before !== row.after;
                  return (
                    <tr
                      key={row.path}
                      data-changed={changed || undefined}
                      className={cn("border-t border-border", changed && "bg-blue-50")}
                    >
                      <th
                        scope="row"
                        className={cn("px-4 py-3 font-normal", changed && "font-semibold")}
                      >
                        <span className="inline-flex flex-wrap items-center gap-2">
                          {t(row.label)}
                          {changed && (
                            <Badge status="notValid" icon={TriangleAlert}>
                              {t("Changed")}
                            </Badge>
                          )}
                        </span>
                      </th>
                      <td className="px-4 py-3">
                        {changed ? (
                          <span className="rounded-control bg-returned-bg px-1.5 py-0.5 line-through decoration-returned">
                            {row.before}
                          </span>
                        ) : (
                          row.before
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {changed ? (
                          <span className="rounded-control bg-verified-bg px-1.5 py-0.5 font-semibold">
                            {row.after}
                          </span>
                        ) : (
                          t("Same")
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export function AgreementChangeList({ changes }: { changes: Schemas["AgreementChange"][] }) {
  const t = useT();
  return (
    <dl className="flex flex-col gap-3">
      {changes.map((change) => (
        <div key={change.field} className="flex flex-col gap-1">
          <dt className="text-caption text-text-muted">{t(change.label)}</dt>
          <dd className="flex flex-wrap items-center gap-2 text-body-sm">
            <span className="rounded-control bg-returned-bg px-1.5 py-0.5 line-through decoration-returned">
              {change.before}
            </span>
            <ArrowRight
              aria-label={t("changed to")}
              size={16}
              strokeWidth={1.75}
              className="text-text-muted"
            />
            <span className="rounded-control bg-verified-bg px-1.5 py-0.5 font-semibold">
              {change.after}
            </span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
