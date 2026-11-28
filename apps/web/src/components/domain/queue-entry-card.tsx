"use client";

import { CircleCheck, Eye, RotateCcw } from "lucide-react";
import { useState, type Ref } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useT, type T } from "@/i18n/i18n";
import type { Schemas } from "@/lib/api/types";
import { cn } from "@/lib/cn";
import { formatDate, formatDateRange, formatHours, formatWeeklyHours } from "@/lib/format";
import { degreeLabels, roleLabel } from "./credit";
import { CreditRoleChip } from "./credit-role-chip";
import { FileRow } from "./evidence-picker";
import { recordSurface } from "./record-card";

type QueueItem = Schemas["QueueItem"];

export function waitingText(days: number, t: T) {
  if (days <= 0) return t("today");
  return days === 1
    ? t("waiting {count} day", { count: days })
    : t("waiting {count} days", { count: days });
}

type QueueEntryCardProps = {
  item: QueueItem;
  selected: boolean;
  returning: boolean;
  returnError?: string;
  busy?: boolean;
  onSelect: () => void;
  onVerify: () => void;
  onStartReturn: () => void;
  onCancelReturn: () => void;
  onReturn: (note: string) => void;
  checked?: boolean;
  onCheckedChange?: (on: boolean) => void;
  ref?: Ref<HTMLElement>;
};

export function HandledEntryCard({ item }: { item: QueueItem }) {
  const t = useT();
  const { entry, student, agreementRole } = item;
  const version = entry.current;
  return (
    <article
      aria-label={t("{name}, week {week}", { name: student.name, week: entry.weekNo })}
      className={cn(recordSurface, "flex flex-col gap-4 p-6")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pr-4">
        <div className="flex items-center gap-3">
          <Avatar initials={student.initials} />
          <div className="flex flex-col">
            <span className="text-body-sm font-semibold">
              {t("{name} · Week {week}, {range}", {
                name: student.name,
                week: entry.weekNo,
                range: formatDateRange(entry.weekStart, entry.weekEnd),
              })}
            </span>
            <span className="text-caption text-text-muted">{item.project.title}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CreditRoleChip role={version.role} degree={agreementRole.degree} />
          <span className="text-h3 text-ink-navy tabular-nums">{formatHours(version.minutes)}</span>
        </div>
      </div>
      <p className="text-body-sm whitespace-pre-line">{version.description}</p>
      <div className="flex flex-wrap items-center gap-2 text-caption text-text-muted">
        <Badge status={entry.status === "verified" ? "verified" : "returned"} />
        {entry.status === "verified" && version.verifiedAt && (
          <span>
            {t("Verified {date} by {name}", {
              date: formatDate(version.verifiedAt),
              name: version.verifiedBy?.name ?? t("you"),
            })}
          </span>
        )}
        {entry.status === "returned" && version.returnedAt && (
          <span>{t("Returned {date}", { date: formatDate(version.returnedAt) })}</span>
        )}
      </div>
      {entry.status === "returned" && version.returnNote && (
        <div className="flex flex-col gap-1 rounded-control border border-border bg-canvas p-3">
          <span className="text-caption text-text-muted">{t("Your note")}</span>
          <p className="text-body-sm break-words whitespace-pre-line">{version.returnNote}</p>
        </div>
      )}
    </article>
  );
}

export function QueueEntryCard({
  item,
  selected,
  returning,
  returnError,
  busy,
  onSelect,
  onVerify,
  onStartReturn,
  onCancelReturn,
  onReturn,
  checked,
  onCheckedChange,
  ref,
}: QueueEntryCardProps) {
  const t = useT();
  const { entry, student, agreementRole } = item;
  const [note, setNote] = useState("");
  const firstName = student.name.split(" ")[0];
  const submittedAt = entry.current.submittedAt;
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-current={selected ? "true" : undefined}
      aria-label={t("{name}, week {week}", { name: student.name, week: entry.weekNo })}
      onFocus={onSelect}
      onClick={onSelect}
      className={cn(
        recordSurface,
        "flex flex-col gap-4 p-6 outline-none",
        selected && "border-paper-blue outline-2 outline-paper-blue",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pr-4">
        <div className="flex items-center gap-3">
          {onCheckedChange && (
            <label className="-m-3 flex size-11 shrink-0 cursor-pointer items-center justify-center">
              <input
                type="checkbox"
                aria-label={t("Select {name}, week {week}", {
                  name: student.name,
                  week: entry.weekNo,
                })}
                checked={Boolean(checked)}
                onChange={(e) => onCheckedChange(e.target.checked)}
                className="size-5 accent-paper-blue"
              />
            </label>
          )}
          <Avatar initials={student.initials} />
          <div className="flex flex-col">
            <span className="text-body-sm font-semibold">
              {t("{name} · Week {week}, {range}", {
                name: student.name,
                week: entry.weekNo,
                range: formatDateRange(entry.weekStart, entry.weekEnd),
              })}
            </span>
            <span className="text-caption text-text-muted">
              {submittedAt && t("Submitted {date} · ", { date: formatDate(submittedAt) })}
              {waitingText(item.waitingDays, t)}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <CreditRoleChip role={entry.current.role} degree={agreementRole.degree} />
          <span className="text-h3 text-ink-navy tabular-nums">
            {formatHours(entry.current.minutes)}
          </span>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-2">
          <span className="text-caption text-text-muted">{t("Description")}</span>
          <p className="text-body-sm whitespace-pre-line">{entry.current.description}</p>
          {item.agreedHoursPerWeek !== undefined && (
            <span className="text-caption text-text-muted">
              {t("Agreement: {hours} · {role} ({degree})", {
                hours: formatWeeklyHours(item.agreedHoursPerWeek),
                role: t(roleLabel(agreementRole.role)),
                degree: t(degreeLabels[agreementRole.degree]),
              })}
            </span>
          )}
        </div>
        {entry.current.file && (
          <div className="flex flex-col gap-2">
            <span className="text-caption text-text-muted">{t("Attachment")}</span>
            <FileRow file={entry.current.file} />
            <Button asChild variant="tertiary" size="sm" className="self-start">
              <a href={`/api/v1/files/${entry.current.file.id}`} target="_blank" rel="noreferrer">
                <Eye aria-hidden size={16} strokeWidth={1.75} />
                {t("Open")}
              </a>
            </Button>
          </div>
        )}
      </div>
      {returning ? (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            onReturn(note);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCancelReturn();
          }}
        >
          <Field
            label={t("Note to {name} (required to return)", { name: firstName })}
            error={returnError}
          >
            <Textarea
              autoFocus
              rows={3}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t("What should {name} fix or add?", { name: firstName })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="tertiary" onClick={onCancelReturn}>
              {t("Cancel")}
            </Button>
            <Button type="submit" variant="destructive" loading={busy}>
              <RotateCcw aria-hidden size={20} strokeWidth={1.75} />
              {t("Return with note")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-caption text-text-muted">
            {t("Verifying signs this entry with your name and today's date.")}
          </span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onStartReturn}>
              <RotateCcw aria-hidden size={20} strokeWidth={1.75} />
              {t("Return")}
            </Button>
            <Button onClick={onVerify}>
              <CircleCheck aria-hidden size={20} strokeWidth={1.75} />
              {t("Verify")}
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
