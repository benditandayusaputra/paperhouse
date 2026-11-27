"use client";

import { Ban, Check, Copy, Download, ExternalLink, RefreshCw, Signature } from "lucide-react";
import Link from "next/link";
import { Switch } from "@/components/ui/switch";
import { useState } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { PageSkeleton } from "@/components/domain/page-skeleton";
import { PortfolioPreview } from "@/components/domain/portfolio-preview";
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
import { useT } from "@/i18n/i18n";

const signatureBadges: Record<Manager["signatureStatus"], { status: BadgeStatus; label: string }> =
  {
    up_to_date: { status: "verified", label: "Up to date" },
    needs_resign: { status: "pending", label: "Needs re-sign" },
    never_signed: { status: "draft", label: "Never signed" },
    revoked: { status: "revoked", label: "Revoked" },
  };

export function PortfolioManager() {
  const t = useT();
  const portfolio = usePortfolio();
  if (portfolio.isPending) return <PageSkeleton label={t("Loading portfolio")} />;
  if (portfolio.isError) {
    return (
      <ErrorState
        title={t("We could not load your portfolio")}
        description={t("Check your connection and try again.")}
        code={errorCode("POR", portfolio.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => portfolio.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  }
  return <Manage data={portfolio.data} />;
}

function Manage({ data }: { data: Manager }) {
  const t = useT();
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
  const signError = sign.error && <FieldError>{t(portfolioErrorMessage(sign.error))}</FieldError>;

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
          <h1 className="text-h1">{t("Portfolio")}</h1>
          <p className="text-text-muted">
            {t("Choose what is public, then share one signed link.")}
          </p>
        </div>
        {active && (
          <Button asChild variant="secondary">
            <Link href={`/p/${active.slug}`}>
              <ExternalLink aria-hidden size={20} strokeWidth={1.75} />
              {t("View public portfolio")}
            </Link>
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex flex-col gap-6">
          {data.mode === "never" && (
            <Alert tone="warning" title={t("Your portfolio is set to never public")}>
              {t(portfolioMessages.portfolio_mode_never)}{" "}
              <Link href="/profile?tab=privacy" className="font-medium text-paper-blue underline">
                {t("Open profile")}
              </Link>
            </Alert>
          )}
          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-h3">{t("Share")}</h2>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-body-sm font-medium">
                <Switch
                  checked={Boolean(active)}
                  disabled={sign.isPending || revoke.isPending}
                  onCheckedChange={(on) => (on ? sign.mutate() : setConfirming(true))}
                />
                {t("Public link on")}
              </label>
            </div>
            {active ? (
              <>
                <div className="flex items-end gap-2">
                  <Field label={t("Your link")} className="min-w-0 grow">
                    <Input readOnly value={displayUrl(active.url ?? "")} className="font-mono" />
                  </Field>
                  <Button variant="secondary" onClick={copy}>
                    {copied ? (
                      <Check aria-hidden size={20} strokeWidth={1.75} />
                    ) : (
                      <Copy aria-hidden size={20} strokeWidth={1.75} />
                    )}
                    {copied ? t("Copied") : t("Copy")}
                  </Button>
                </div>
                {copyFailed && (
                  <FieldError>
                    {t("We could not copy the link. Select it and copy it yourself.")}
                  </FieldError>
                )}
                <div className="flex flex-wrap items-start gap-4">
                  <QrImage
                    src={`/api/v1/student/portfolio/qr.svg?slug=${active.slug}`}
                    alt={t("QR code for your portfolio link")}
                    className="size-32"
                  />
                  <div className="flex min-w-48 flex-1 flex-col gap-2">
                    <span className="text-body-sm font-semibold">{t("QR code")}</span>
                    <span className="text-body-sm text-text-muted">
                      {t(
                        "Add it to your CV or scholarship forms. Scanning it opens the verify page.",
                      )}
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
                    {t("Revoking turns the link off. Anyone who opens it will see “Revoked”.")}
                  </span>
                  <Button variant="destructive" size="sm" onClick={() => setConfirming(true)}>
                    <Ban aria-hidden size={16} strokeWidth={1.75} />
                    {t("Revoke link")}
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-start gap-3">
                <p className="text-body-sm text-text-muted">
                  {data.link?.status === "revoked"
                    ? t("Your link is revoked. Signing again creates a new link and a new QR code.")
                    : t("Sign your public entries to create your link and QR code.")}
                </p>
                <Button
                  onClick={() => sign.mutate()}
                  loading={sign.isPending}
                  disabled={publicIds.length === 0}
                >
                  <Signature aria-hidden size={20} strokeWidth={1.75} />
                  {t("Sign and create link")}
                </Button>
                {signError}
                {data.link?.status === "revoked" && (
                  <PrototypeLink href={`/verify/${data.link.slug}`}>
                    {t("Prototype: see what a verifier sees")}
                  </PrototypeLink>
                )}
              </div>
            )}
          </Card>

          <Card className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-h3">{t("Signature")}</h2>
              <Badge
                status={badge.status}
                icon={data.signatureStatus === "up_to_date" ? Signature : undefined}
              >
                {t(badge.label)}
              </Badge>
            </div>
            {data.lastSignature && (
              <dl className="grid grid-cols-[120px_minmax(0,1fr)] gap-x-4 gap-y-3 text-body-sm">
                <dt className="text-text-muted">{t("Last signed")}</dt>
                <dd>
                  {formatDate(data.lastSignature.signedAt)},{" "}
                  {formatTime(data.lastSignature.signedAt)}
                </dd>
                <dt className="text-text-muted">{t("Hash")}</dt>
                <dd className="font-mono text-mono">{shortHash(data.lastSignature.contentHash)}</dd>
                {data.coverage && (
                  <>
                    <dt className="text-text-muted">{t("Covers")}</dt>
                    <dd>
                      {t(data.coverage.entries === 1 ? "{count} entry" : "{count} entries", {
                        count: data.coverage.entries ?? 0,
                      })}{" "}
                      · {formatHours(data.coverage.minutes ?? 0)}
                    </dd>
                  </>
                )}
              </dl>
            )}
            {active && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-body-sm text-text-muted">
                  {t("Re-sign after you change public entries or an entry gets a new version.")}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => sign.mutate()}
                  loading={sign.isPending}
                >
                  <RefreshCw aria-hidden size={16} strokeWidth={1.75} />
                  {t("Re-sign")}
                </Button>
              </div>
            )}
            {active && signError}
          </Card>

          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h3">{t("Public entries")}</h2>
              <span className="text-body-sm text-text-muted">
                {t("{count} of {total} verified", {
                  count: verified.filter((e) => e.isPublic).length,
                  total: verified.length,
                })}
              </span>
            </div>
            <span className="text-body-sm text-text-muted">
              {t("Only verified entries appear on your public portfolio.")}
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
                        {t("Week {week}", { week: entry.weekNo })} · {entry.title}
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
                        {t("Week {week}", { week: entry.weekNo })} ·{" "}
                        {entry.status === "returned"
                          ? t("Returned, not verified yet")
                          : entry.status === "pending"
                            ? t("Pending verification")
                            : t("Draft, not submitted")}
                      </span>
                      <Badge status={entry.status} />
                    </label>
                  )}
                </li>
              ))}
            </ul>
            {setPublic.error && (
              <FieldError>{t(portfolioErrorMessage(setPublic.error))}</FieldError>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-3 lg:sticky lg:top-24">
          <span className="text-overline text-text-muted">{t("Live preview")}</span>
          <PortfolioPreview portfolio={data.preview} />
          <span className="text-body-sm text-text-muted">
            {t(
              "This is exactly what a verifier sees. Your email and pending entries never appear.",
            )}
          </span>
        </aside>
      </div>

      {active && (
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          icon={Ban}
          title={t("Revoke your portfolio link?")}
          description={t(
            'Anyone who opens {url} or scans its QR code will see "This link was revoked by the student". Your entries stay in your logbook. You can create a new link later; it gets a new QR code.',
            { url: displayUrl(active.url ?? "") },
          )}
          confirmLabel={t("Revoke link")}
          pending={revoke.isPending}
          error={revoke.error && <FieldError>{t(portfolioErrorMessage(revoke.error))}</FieldError>}
          onConfirm={() => revoke.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        />
      )}
    </div>
  );
}
