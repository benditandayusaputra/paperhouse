"use client";

import { Ban, Check, Copy, Download, ExternalLink, RefreshCw, Signature } from "lucide-react";
import Link from "next/link";
import { Switch } from "radix-ui";
import { useState } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { plural, PortfolioPreview } from "@/components/domain/portfolio-preview";
import { MockDataLabel, PrototypeLink } from "@/components/domain/prototype";
import { displayUrl, QrImage } from "@/components/domain/qr-block";
import { Alert } from "@/components/ui/alert";
import { Badge, type BadgeStatus } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  usePortfolio,
  useRevokePortfolio,
  useSetPublicEntries,
  useSignPortfolio,
  type PortfolioManager as Manager,
} from "@/features/portfolio/queries";
import { portfolioErrorMessage, portfolioMessages } from "@/features/portfolio/messages";
import { errorCode } from "@/lib/api/errors";
import { formatDate, formatHours, formatTime, shortHash } from "@/lib/format";

const signatureBadges: Record<Manager["signatureStatus"], { status: BadgeStatus; label: string }> =
  {
    up_to_date: { status: "verified", label: "Up to date" },
    needs_resign: { status: "pending", label: "Needs re-sign" },
    never_signed: { status: "draft", label: "Never signed" },
    revoked: { status: "revoked", label: "Revoked" },
  };

export function PortfolioManager() {
  const portfolio = usePortfolio();
  if (portfolio.isPending) return <PageSkeleton label="Loading portfolio" />;
  if (portfolio.isError) {
    return (
      <ErrorState
        title="We could not load your portfolio"
        description="Check your connection and try again."
        code={errorCode("POR", portfolio.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => portfolio.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }
  return <Manage data={portfolio.data} />;
}

function Manage({ data }: { data: Manager }) {
  const sign = useSignPortfolio();
  const revoke = useRevokePortfolio();
  const setPublic = useSetPublicEntries();
  const [confirming, setConfirming] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const active = data.link?.status === "active" ? data.link : null;
  const badge = signatureBadges[data.signatureStatus];
  const verified = data.entries.filter((e) => e.selectable);
  const publicIds = verified.filter((e) => e.isPublic).map((e) => e.entryId);
  const signError = sign.error && <FieldError>{portfolioErrorMessage(sign.error)}</FieldError>;

  const copy = async () => {
    if (!active?.url) return;
    try {
      await navigator.clipboard.writeText(active.url);
      setCopyFailed(false);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyFailed(true);
    }
  };

  const toggle = (entryId: string, on: boolean) =>
    setPublic.mutate(on ? [...publicIds, entryId] : publicIds.filter((id) => id !== entryId));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <MockDataLabel className="self-start" />
          <h1 className="text-h1">Portfolio</h1>
          <p className="text-text-muted">Choose what is public, then share one signed link.</p>
        </div>
        {active && (
          <Button asChild variant="secondary">
            <Link href={`/p/${active.slug}`}>
              <ExternalLink aria-hidden size={20} strokeWidth={1.75} />
              View public portfolio
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-6">
          {data.mode === "never" && (
            <Alert tone="warning" title="Your portfolio is set to never public">
              {portfolioMessages.portfolio_mode_never}{" "}
              <Link href="/profile" className="font-medium text-paper-blue underline">
                Open profile
              </Link>
            </Alert>
          )}
          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-h3">Share</h2>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm font-medium">
                <Switch.Root
                  checked={Boolean(active)}
                  disabled={sign.isPending || revoke.isPending}
                  onCheckedChange={(on) => (on ? sign.mutate() : setConfirming(true))}
                  className="relative h-6 w-10 shrink-0 cursor-pointer rounded-full bg-border transition-colors ease-standard data-[state=checked]:bg-paper-blue disabled:opacity-40"
                >
                  <Switch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-surface shadow-card transition-transform ease-standard data-[state=checked]:translate-x-4.5" />
                </Switch.Root>
                Public link on
              </label>
            </div>
            {active ? (
              <>
                <div className="flex items-end gap-2">
                  <Field label="Your link" className="min-w-0 grow">
                    <Input readOnly value={displayUrl(active.url ?? "")} className="font-mono" />
                  </Field>
                  <Button variant="secondary" onClick={copy}>
                    {copied ? (
                      <Check aria-hidden size={20} strokeWidth={1.75} />
                    ) : (
                      <Copy aria-hidden size={20} strokeWidth={1.75} />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
                {copyFailed && (
                  <FieldError>
                    We could not copy the link. Select it and copy it yourself.
                  </FieldError>
                )}
                <div className="flex flex-wrap items-start gap-4">
                  <QrImage
                    src={`/api/v1/student/portfolio/qr.svg?slug=${active.slug}`}
                    alt="QR code for your portfolio link"
                    className="size-32"
                  />
                  <div className="flex min-w-48 flex-1 flex-col gap-2">
                    <span className="text-body-sm font-semibold">QR code</span>
                    <span className="text-body-sm text-text-muted">
                      Add it to your CV or scholarship forms. Scanning it opens the verify page.
                    </span>
                    <div className="flex gap-2">
                      {(["png", "svg"] as const).map((type) => (
                        <Button key={type} asChild variant="secondary" size="sm">
                          <a
                            href={`/api/v1/student/portfolio/qr.${type}`}
                            download={`paperhouse-qr.${type}`}
                          >
                            <Download aria-hidden size={16} strokeWidth={1.75} />
                            {type.toUpperCase()}
                          </a>
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <span className="text-body-sm text-text-muted">
                    Revoking turns the link off. Anyone who opens it will see &ldquo;Revoked&rdquo;.
                  </span>
                  <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
                    <Ban aria-hidden size={16} strokeWidth={1.75} />
                    Revoke link
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-start gap-3">
                <p className="text-body-sm text-text-muted">
                  {data.link?.status === "revoked"
                    ? "Your link is revoked. Signing again creates a new link and a new QR code."
                    : "Sign your public entries to create your link and QR code."}
                </p>
                <Button
                  onClick={() => sign.mutate()}
                  loading={sign.isPending}
                  disabled={publicIds.length === 0}
                >
                  <Signature aria-hidden size={20} strokeWidth={1.75} />
                  Sign and create link
                </Button>
                {signError}
                {data.link?.status === "revoked" && (
                  <PrototypeLink href={`/verify/${data.link.slug}`}>
                    Prototype: see what a verifier sees
                  </PrototypeLink>
                )}
              </div>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-h3">Signature</h2>
              <Badge
                status={badge.status}
                icon={data.signatureStatus === "up_to_date" ? Signature : undefined}
              >
                {badge.label}
              </Badge>
            </div>
            {data.lastSignature && (
              <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
                <dt className="text-text-muted">Last signed</dt>
                <dd>
                  {formatDate(data.lastSignature.signedAt)},{" "}
                  {formatTime(data.lastSignature.signedAt)}
                </dd>
                <dt className="text-text-muted">Hash</dt>
                <dd className="font-mono text-mono">{shortHash(data.lastSignature.contentHash)}</dd>
                {data.coverage && (
                  <>
                    <dt className="text-text-muted">Covers</dt>
                    <dd>
                      {plural(data.coverage.entries ?? 0, "entry", "entries")} ·{" "}
                      {formatHours(data.coverage.minutes ?? 0)}
                    </dd>
                  </>
                )}
              </dl>
            )}
            {active && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-body-sm text-text-muted">
                  Re-sign after you change public entries or an entry gets a new version.
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => sign.mutate()}
                  loading={sign.isPending}
                >
                  <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
                  Re-sign
                </Button>
              </div>
            )}
            {active && signError}
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h3">Public entries</h2>
              <span className="text-body-sm text-text-muted">
                {verified.filter((e) => e.isPublic).length} of {verified.length} verified
              </span>
            </div>
            <span className="text-body-sm text-text-muted">
              Only verified entries appear on your public portfolio.
            </span>
            <ul className="flex flex-col">
              {data.entries.map((entry) => (
                <li key={entry.entryId} className="border-b border-border last:border-b-0">
                  {entry.selectable ? (
                    <label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-body-sm">
                      <input
                        type="checkbox"
                        className="size-5 shrink-0 accent-paper-blue"
                        checked={entry.isPublic}
                        disabled={setPublic.isPending}
                        onChange={(e) => toggle(entry.entryId, e.target.checked)}
                      />
                      <span className="min-w-0 grow">
                        Week {entry.weekNo} · {entry.title}
                      </span>
                      <span className="shrink-0 font-semibold">{formatHours(entry.minutes)}</span>
                    </label>
                  ) : (
                    <label className="flex min-h-11 items-center gap-3 py-2 text-body-sm text-text-muted">
                      <input
                        type="checkbox"
                        checked={entry.isPublic}
                        disabled={!entry.isPublic || setPublic.isPending}
                        onChange={() => setPublic.mutate(publicIds)}
                        className="size-5 shrink-0 accent-paper-blue"
                      />
                      <span className="min-w-0 grow">
                        Week {entry.weekNo} ·{" "}
                        {entry.status === "returned"
                          ? "Returned, not verified yet"
                          : entry.status === "pending"
                            ? "Pending verification"
                            : "Draft, not submitted"}
                      </span>
                      <Badge status={entry.status} />
                    </label>
                  )}
                </li>
              ))}
            </ul>
            {setPublic.error && <FieldError>{portfolioErrorMessage(setPublic.error)}</FieldError>}
          </Card>
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-24">
          <span className="text-overline text-text-muted">Live preview</span>
          <PortfolioPreview portfolio={data.preview} />
          <span className="text-body-sm text-text-muted">
            This is exactly what a verifier sees. Your email and pending entries never appear.
          </span>
        </aside>
      </div>

      {active && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          icon={Ban}
          title="Revoke your portfolio link?"
          description={`Anyone who opens ${displayUrl(active.url ?? "")} or scans its QR code will see "This link was revoked by the student". Your entries stay in your logbook. You can create a new link later; it gets a new QR code.`}
          confirmLabel="Revoke link"
          pending={revoke.isPending}
          error={revoke.error && <FieldError>{portfolioErrorMessage(revoke.error)}</FieldError>}
          onConfirm={() => revoke.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        />
      )}
    </div>
  );
}
