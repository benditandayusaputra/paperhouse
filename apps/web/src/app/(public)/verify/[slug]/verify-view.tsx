"use client";

import { CircleCheck, CircleX, Info } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChangeDiffTable } from "@/components/domain/change-diff-table";
import { CreditRoleChip } from "@/components/domain/credit-role-chip";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { MockDataLabel, PrototypeBar, PrototypeLink } from "@/components/domain/prototype";
import { displayUrl } from "@/components/domain/qr-block";
import { recordSurface } from "@/components/domain/record-card";
import { Stat } from "@/components/domain/stat-card";
import { VerificationSeal } from "@/components/domain/verification-seal";
import { VerifyChecks } from "@/components/domain/verify-checks";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PublicLoadError } from "@/features/portfolio/public-states";
import { useVerifyResult, type VerifyResult } from "@/features/verify/queries";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatHours, formatTime, shortHash } from "@/lib/format";

const fallbackHeadlines: Record<VerifyResult["status"], string> = {
  valid: "This record is genuine",
  changed: "This record changed after it was signed",
  revoked: "This link was revoked by the student",
  invalid_signature: "This record's signature does not match",
};

const algorithmLabels = { ed25519: "Ed25519 key", "ml-dsa-65": "ML-DSA-65 key" } as const;

function dateTime(value: string) {
  return `${formatDate(value)}, ${formatTime(value)}`;
}

export function VerifyView() {
  const { slug } = useParams<{ slug: string }>();
  const result = useVerifyResult(slug);
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pt-10 pb-16">
      {result.isPending ? (
        <PageSkeleton label="Checking the record" />
      ) : result.isError ? (
        <PublicLoadError prefix="VFY" error={result.error} onRetry={() => result.refetch()} />
      ) : (
        <Result slug={slug} data={result.data} />
      )}
    </main>
  );
}

function Result({ slug, data }: { slug: string; data: VerifyResult }) {
  const valid = data.status === "valid";
  const revoked = data.status === "revoked";
  const signedAt = data.technical.signedAt;
  const diffs = data.diff ?? [];
  return (
    <>
      <section
        className={cn(
          "flex flex-col items-center gap-4 rounded-card bg-surface px-6 py-10 text-center shadow-card",
          valid && "dotgrid",
        )}
      >
        <MockDataLabel />
        <VerificationSeal size="lg" variant={valid ? "valid" : revoked ? "revoked" : "notValid"} />
        {valid ? (
          <Badge status="verified" icon={CircleCheck}>
            Valid record
          </Badge>
        ) : (
          <Badge status="notValid" icon={CircleX} />
        )}
        <h1 className="text-h2 md:text-h1">{data.headline ?? fallbackHeadlines[data.status]}</h1>
        {data.subline && <p className="max-w-md text-text-muted">{data.subline}</p>}
      </section>

      {data.checks.length > 0 && <VerifyChecks checks={data.checks} />}

      {valid && data.summary && (
        <section
          aria-labelledby="snapshot"
          className={cn(recordSurface, "flex flex-col gap-3 p-6")}
        >
          {signedAt && (
            <span className="text-caption text-text-muted">
              Snapshot signed {formatDate(signedAt)}
            </span>
          )}
          <div className="flex items-center gap-3">
            <Avatar size="lg" initials={data.summary.student?.initials ?? ""} />
            <div className="flex flex-col">
              <h2 id="snapshot" className="text-h3">
                {data.summary.student?.name}
              </h2>
              <span className="text-body-sm text-text-muted">
                {[data.summary.student?.program, data.summary.student?.campus]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat
              reverse
              label={data.summary.totals?.projects === 1 ? "Project" : "Projects"}
              value={data.summary.totals?.projects ?? 0}
            />
            <Stat reverse label="Verified" value={formatHours(data.summary.totals?.minutes ?? 0)} />
            <Stat reverse label="Entries" value={data.summary.totals?.entries ?? 0} />
          </div>
          {data.summary.projects?.map((project) => (
            <div key={project.title} className="flex flex-col gap-3">
              <span className="text-body-sm font-medium">{project.title}</span>
              <div className="flex flex-wrap gap-2">
                {project.roles?.map((role) => (
                  <CreditRoleChip key={role} role={role} />
                ))}
              </div>
              <span className="text-body-sm text-text-muted">
                Verified by {project.verifiedBy}
                {project.startDate &&
                  project.endDate &&
                  ` · ${formatDateRange(project.startDate, project.endDate)}`}
              </span>
            </div>
          ))}
          <Button asChild variant="secondary" className="self-start">
            <Link href={`/p/${slug}`}>View full portfolio</Link>
          </Button>
        </section>
      )}

      {diffs.length > 0 && (
        <section aria-labelledby="diff" className={cn(recordSurface, "flex flex-col gap-3 p-6")}>
          <h2 id="diff" className="text-h3">
            What changed
          </h2>
          <ChangeDiffTable
            diffs={diffs}
            beforeLabel={signedAt ? `Signed ${formatDate(signedAt)}` : "Signed"}
          />
        </section>
      )}

      {!valid && data.advice && (
        <section className="flex flex-col gap-2 rounded-card bg-blue-100 p-4">
          <span className="flex items-center gap-2 text-body-sm font-semibold text-ink-navy">
            <Info aria-hidden size={20} strokeWidth={1.75} className="text-paper-blue" />
            What you can do
          </span>
          <span className="text-body-sm text-ink-navy">{data.advice}</span>
        </section>
      )}

      <Card variant="flat" className="flex flex-col gap-3">
        <h2 className="text-h3">Technical details</h2>
        <dl className="grid grid-cols-[minmax(0,8.75rem)_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
          {!valid && data.technical.link && (
            <>
              <dt className="text-text-muted">Link</dt>
              <dd className="font-mono text-mono break-all">{displayUrl(data.technical.link)}</dd>
            </>
          )}
          {data.technical.recordHash && (
            <>
              <dt className="text-text-muted">{valid ? "Record hash" : "Signed hash"}</dt>
              <dd className="font-mono text-mono">{shortHash(data.technical.recordHash)}</dd>
            </>
          )}
          {!valid && (
            <>
              <dt className="text-text-muted">Current hash</dt>
              <dd className="font-mono text-mono">
                {data.technical.currentHash
                  ? shortHash(data.technical.currentHash)
                  : "Not available"}
              </dd>
            </>
          )}
          {data.technical.keys?.map((key) => (
            <div key={key.keyId} className="contents">
              <dt className="text-text-muted">{algorithmLabels[key.algorithm]}</dt>
              <dd className="font-mono text-mono break-all">{key.fingerprint}</dd>
            </div>
          ))}
          {signedAt && (
            <>
              <dt className="text-text-muted">Signed</dt>
              <dd>{dateTime(signedAt)}</dd>
            </>
          )}
          <dt className="text-text-muted">Checked</dt>
          <dd>{dateTime(data.checkedAt)}</dd>
        </dl>
      </Card>

      <p className="text-center text-body-sm text-text-muted">
        PaperHouse checks the signature on our server. No account is needed and nothing about you is
        stored.
      </p>

      {valid ? (
        <PrototypeBar>
          Prototype step: a verified entry is edited after signing.
          <PrototypeLink href="/verify/nadia-putri-changed">Scan again</PrototypeLink>
        </PrototypeBar>
      ) : (
        <PrototypeBar>
          End of prototype.
          {!revoked && (
            <PrototypeLink href="/verify/nadia-putri-revoked">See a revoked link</PrototypeLink>
          )}
          <PrototypeLink persona="owner" href="/owner/projects/new">
            Start again from D3
          </PrototypeLink>
        </PrototypeBar>
      )}
    </>
  );
}
