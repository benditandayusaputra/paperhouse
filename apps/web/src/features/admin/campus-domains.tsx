"use client";

import { Globe, Plus, ShieldOff, Trash2 } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, errorCode } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { useT, type T } from "@/i18n/i18n";
import {
  useAddDomain,
  useBlockedSignins,
  useDomains,
  useRemoveDomain,
  type CampusDomain,
} from "./queries";
import { DataTable, TableLoading } from "./table";

const audiences = [
  { value: "students", label: "Students" },
  { value: "staff", label: "Staff" },
] as const;

function failure(t: T, error: unknown) {
  return error instanceof ApiError ? t(error.message) : t("Something went wrong. Try again.");
}

export function CampusDomains() {
  const t = useT();
  return (
    <div className="flex max-w-content flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-h2 md:text-h1">{t("Campus domains")}</h1>
        <span className="text-text-muted">
          {t("Only these Google Workspace domains can sign in to PaperHouse.")}
        </span>
      </div>
      <AddDomain />
      <DomainList />
      <BlockedAttempts />
    </div>
  );
}

function AddDomain() {
  const t = useT();
  const add = useAddDomain();
  const [domain, setDomain] = useState("");
  const [audience, setAudience] = useState<"students" | "staff">("students");
  const fields = add.error instanceof ApiError ? add.error.fields : {};

  const submit = (event: FormEvent) => {
    event.preventDefault();
    add.mutate({ domain, audience }, { onSuccess: () => setDomain("") });
  };

  return (
    <section
      aria-labelledby="add-domain"
      className="flex flex-col gap-4 rounded-card bg-surface p-6 shadow-card"
    >
      <h2 id="add-domain" className="text-h3">
        {t("Add a domain")}
      </h2>
      <form
        noValidate
        onSubmit={submit}
        className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_auto_auto]"
      >
        <Field
          label={t("Domain")}
          required
          hint="Only add domains your university controls."
          error={fields.domain}
        >
          <Input
            value={domain}
            onChange={(e) => setDomain(e.target.value)}
            placeholder="student.university.ac.id"
            autoCapitalize="none"
            spellCheck={false}
            className="font-mono"
          />
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-body-sm font-medium">{t("Who uses it")}</legend>
          <div className="flex rounded-control border border-border bg-surface p-0.5">
            {audiences.map((a) => (
              <label
                key={a.value}
                className={cn(
                  "flex h-11 cursor-pointer items-center rounded-control px-4 text-body-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-paper-blue md:h-9",
                  audience === a.value
                    ? "bg-blue-50 text-paper-blue"
                    : "text-text-muted hover:text-ink-navy",
                )}
              >
                <input
                  type="radio"
                  name="audience"
                  value={a.value}
                  checked={audience === a.value}
                  onChange={() => setAudience(a.value)}
                  className="sr-only"
                />
                {t(a.label)}
              </label>
            ))}
          </div>
          {fields.audience && <FieldError>{fields.audience}</FieldError>}
        </fieldset>
        <Button type="submit" loading={add.isPending} className="md:mt-7">
          <Plus aria-hidden size={20} strokeWidth={1.75} />
          {t("Add domain")}
        </Button>
      </form>
      <div aria-live="polite">
        {add.isError && !Object.keys(fields).length && (
          <Alert tone="error">{failure(t, add.error)}</Alert>
        )}
        {add.isSuccess && (
          <Alert tone="success">
            {t("{domain} can sign in now.", { domain: add.data.domain })}
          </Alert>
        )}
      </div>
    </section>
  );
}

function DomainList() {
  const t = useT();
  const list = useDomains();
  const [removing, setRemoving] = useState<CampusDomain | null>(null);

  let body: ReactNode;
  if (list.isPending) body = <TableLoading label={t("Loading domains")} />;
  else if (list.isError)
    body = (
      <ErrorState
        title={t("We could not load the domains")}
        description={t("Check your connection and try again.")}
        code={errorCode("ADM", list.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => list.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else if (list.data.length === 0)
    body = (
      <EmptyState
        icon={Globe}
        title={t("No campus domains yet")}
        description={t("Nobody can sign in until you add a domain.")}
      />
    );
  else
    body = (
      <DataTable
        className="min-w-[720px]"
        caption={t("Campus domains")}
        columns={[
          t("Domain"),
          t("Who"),
          t("Added by"),
          t("Date"),
          { label: t("Users"), align: "right" },
          { label: t("Actions"), hidden: true },
        ]}
        rows={list.data.map((d) => ({
          key: d.domain,
          selected: removing?.domain === d.domain,
          cells: [
            <span key="d" className="font-mono text-mono text-ink-navy">
              {d.domain}
            </span>,
            d.audience === "staff" ? t("Staff") : t("Students"),
            d.addedBy || <span className="text-text-muted">{t("Setup")}</span>,
            formatDate(d.createdAt),
            d.userCount,
            <Button
              key="r"
              variant="tertiary"
              size="sm"
              aria-label={t("Remove {domain}", { domain: d.domain })}
              onClick={() => setRemoving(d)}
            >
              {t("Remove")}
            </Button>,
          ],
        }))}
      />
    );

  return (
    <section aria-label={t("Allowed domains")} className="flex flex-col gap-3">
      {body}
      {removing && <RemoveDomain domain={removing} onClose={() => setRemoving(null)} />}
    </section>
  );
}

function RemoveDomain({ domain, onClose }: { domain: CampusDomain; onClose: () => void }) {
  const t = useT();
  const remove = useRemoveDomain();
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const matches = typed.trim().toLowerCase() === domain.domain;

  const confirm = () => {
    setTried(true);
    if (!matches) return;
    remove.mutate({ domain: domain.domain, confirm: typed }, { onSuccess: onClose });
  };

  return (
    <ConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      icon={Trash2}
      title={t("Remove {domain}?", { domain: domain.domain })}
      description={t(
        domain.userCount === 1
          ? "{count} user will no longer be able to sign in. Their verified records and signed portfolio links stay valid. You can add the domain again later."
          : "{count} users will no longer be able to sign in. Their verified records and signed portfolio links stay valid. You can add the domain again later.",
        { count: domain.userCount },
      )}
      confirmLabel={t("Remove domain")}
      pending={remove.isPending}
      onConfirm={confirm}
      error={remove.isError && <FieldError>{failure(t, remove.error)}</FieldError>}
    >
      <Field
        label={t("Type the domain to confirm")}
        required
        error={
          (tried || typed.length >= domain.domain.length) && !matches
            ? "The domain does not match yet."
            : undefined
        }
      >
        <Input
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && confirm()}
          placeholder={domain.domain}
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          className="font-mono"
        />
      </Field>
    </ConfirmDialog>
  );
}

function BlockedAttempts() {
  const t = useT();
  const blocked = useBlockedSignins();

  let body: ReactNode;
  if (blocked.isPending) body = <TableLoading label={t("Loading blocked attempts")} />;
  else if (blocked.isError)
    body = (
      <ErrorState
        title={t("We could not load blocked attempts")}
        description={t("Check your connection and try again.")}
        code={errorCode("ADM", blocked.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => blocked.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else if (blocked.data.length === 0)
    body = (
      <EmptyState
        icon={ShieldOff}
        title={t("No blocked attempts")}
        description={t("Nobody outside your campus domains tried to sign in this week.")}
      />
    );
  else
    body = (
      <DataTable
        className="min-w-[480px]"
        caption={t("Blocked sign-in attempts")}
        columns={[t("Domain"), { label: t("Attempts"), align: "right" }, t("Last attempt")]}
        rows={blocked.data.map((b) => ({
          key: b.domain,
          cells: [
            <span key="d" className="font-mono text-mono">
              {b.domain}
            </span>,
            b.attempts,
            formatDate(b.lastAttemptOn),
          ],
        }))}
      />
    );

  return (
    <section aria-labelledby="blocked" className="flex flex-col gap-3">
      <h2 id="blocked" className="text-h3">
        {t("Blocked sign-in attempts, last 7 days")}
      </h2>
      {body}
      <p className="text-body-sm text-text-muted">
        {t("Attempts are not stored with names. Add a domain above if it belongs to your campus.")}
      </p>
    </section>
  );
}
