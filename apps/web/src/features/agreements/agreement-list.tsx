"use client";

import { ChevronRight, Handshake } from "lucide-react";
import Link from "next/link";
import { Badge, type BadgeStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { MockDataLabel } from "@/components/domain/prototype";
import { errorCode } from "@/lib/api/errors";
import type { Schemas } from "@/lib/api/types";
import { useT } from "@/i18n/i18n";
import { useAgreements } from "./queries";

const statusBadge: Record<Schemas["AgreementStatus"], { status: BadgeStatus; label: string }> = {
  draft: { status: "draft", label: "Draft" },
  awaiting_student: { status: "pending", label: "Awaiting approval" },
  change_requested: { status: "returned", label: "Change requested" },
  active: { status: "active", label: "Active" },
  ended: { status: "ended", label: "Ended" },
};

export function AgreementStatusBadge({ status }: { status: Schemas["AgreementStatus"] }) {
  const t = useT();
  const { status: badge, label } = statusBadge[status];
  return <Badge status={badge}>{t(label)}</Badge>;
}

export function AgreementList({ as }: { as: "student" | "owner" }) {
  const t = useT();
  const agreements = useAgreements(as);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <MockDataLabel className="self-start" />
        <h1 className="text-h1">{t("Agreements")}</h1>
        <p className="text-text-muted">
          {as === "student"
            ? t("Your Research Agreements with project owners.")
            : t("Research Agreements with the students you accepted.")}
        </p>
      </div>
      {agreements.isPending ? (
        <div
          role="status"
          aria-busy="true"
          aria-label={t("Loading agreements")}
          className="flex flex-col gap-3"
        >
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : agreements.isError ? (
        <ErrorState
          title={t("We could not load your agreements")}
          description={t("Check your connection and try again.")}
          code={errorCode("AGR", agreements.error)}
          action={
            <Button variant="secondary" size="sm" onClick={() => agreements.refetch()}>
              {t("Try again")}
            </Button>
          }
        />
      ) : agreements.data.length === 0 ? (
        <EmptyState
          icon={Handshake}
          title={t("No agreements yet")}
          description={
            as === "student"
              ? t("When an owner accepts your application, the agreement appears here.")
              : t("Accept an applicant to start drafting an agreement.")
          }
        />
      ) : (
        <ul className="flex flex-col gap-3">
          {agreements.data.map((agreement) => {
            const other = as === "student" ? agreement.owner : agreement.student;
            return (
              <li key={agreement.id}>
                <Link
                  href={`/${as}/agreements/${agreement.id}`}
                  className="flex items-center gap-4 rounded-card border border-border bg-surface p-4 shadow-card transition-colors ease-standard hover:border-paper-blue"
                >
                  <div className="flex min-w-0 grow flex-col gap-1">
                    <span className="font-mono text-mono text-text-muted">{agreement.code}</span>
                    <span className="truncate text-body-sm font-semibold text-ink-navy">
                      {agreement.project.title}
                    </span>
                    <span className="text-caption text-text-muted">
                      {other.name}
                      {agreement.needTitle && ` · ${agreement.needTitle}`}
                    </span>
                  </div>
                  <AgreementStatusBadge status={agreement.status} />
                  <ChevronRight
                    aria-hidden
                    size={20}
                    strokeWidth={1.75}
                    className="shrink-0 text-text-muted"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
