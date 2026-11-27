"use client";

import { CalendarDays, Mail, MapPin, UserRoundX, Video } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/domain/confirm-dialog";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FieldError } from "@/components/ui/field";
import { useT } from "@/i18n/i18n";
import { AddToCalendar } from "./add-to-calendar";
import { ApiError } from "@/lib/api/errors";
import { formatDate } from "@/lib/format";
import { dateTime, sessionTime } from "./format";
import { useWithdrawConsent, type ConsentReceipt } from "./queries";

export function ReceiptBody({ token, receipt }: { token: string; receipt: ConsentReceipt }) {
  const withdraw = useWithdrawConsent(token);
  const current = withdraw.data ?? receipt;
  return current.status === "withdrawn" ? (
    <Withdrawn receipt={current} />
  ) : (
    <Agreed receipt={current} withdraw={withdraw} />
  );
}

function Agreed({
  receipt,
  withdraw,
}: {
  receipt: ConsentReceipt;
  withdraw: ReturnType<typeof useWithdrawConsent>;
}) {
  const t = useT();
  const [confirming, setConfirming] = useState(false);
  const session = receipt.session;
  const iconClass = "mt-0.5 shrink-0 text-paper-blue";
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="success" title={t("Thank you. Your consent is recorded.")}>
        {t("{time} · consent {version} · your code", {
          time: dateTime(receipt.agreedAt),
          version: receipt.consentVersion,
        })}{" "}
        <span className="font-mono text-mono font-medium">{receipt.code}</span>
      </Alert>
      {session && (
        <section
          aria-labelledby="your-session"
          className="flex flex-col gap-3 rounded-card bg-surface p-6 shadow-card"
        >
          <h2 id="your-session" className="text-h3">
            {t("Your session")}
          </h2>
          <p className="flex items-start gap-3 text-body-sm">
            <CalendarDays aria-hidden size={20} strokeWidth={1.75} className={iconClass} />
            <span>
              <span className="font-medium">{session.topic}</span>
              <br />
              {session.startsAt &&
                session.endsAt &&
                sessionTime(t, session.startsAt, session.endsAt)}
            </span>
          </p>
          {session.onlineLink ? (
            <p className="flex items-start gap-3 text-body-sm">
              <Video aria-hidden size={20} strokeWidth={1.75} className={iconClass} />
              <a
                href={session.onlineLink}
                className="break-all text-paper-blue underline"
                rel="noreferrer"
                target="_blank"
              >
                {session.onlineLink}
              </a>
            </p>
          ) : (
            session.place && (
              <p className="flex items-start gap-3 text-body-sm">
                <MapPin aria-hidden size={20} strokeWidth={1.75} className={iconClass} />
                <span>{session.place}</span>
              </p>
            )
          )}
          <p className="flex items-start gap-3 text-body-sm">
            <Mail aria-hidden size={20} strokeWidth={1.75} className={iconClass} />
            <span>
              {session.ownerName} ·{" "}
              <a href={`mailto:${session.ownerEmail}`} className="font-mono text-mono break-all">
                {session.ownerEmail}
              </a>
            </span>
          </p>
          {session.startsAt && session.endsAt && (
            <AddToCalendar
              event={{
                uid: `paperhouse-${receipt.code.toLowerCase()}-${session.startsAt.slice(0, 10)}`,
                title: t("PaperHouse interview: {topic}", { topic: session.topic ?? "" }),
                start: session.startsAt,
                end: session.endsAt,
                location: session.onlineLink ?? session.place,
                description: t("Your informant code is {code}. Contact: {name}, {email}.", {
                  code: receipt.code,
                  name: session.ownerName ?? "",
                  email: session.ownerEmail ?? "",
                }),
              }}
            />
          )}
        </section>
      )}
      <Card variant="flat" className="flex flex-col gap-3">
        <h2 className="text-h3">{t("Changed your mind?")}</h2>
        <p className="text-body-sm text-text-muted">
          {t(
            "You can withdraw at any time, before or after the interview. We delete your notes within 7 days.",
          )}
        </p>
        <Button variant="destructive" className="self-start" onClick={() => setConfirming(true)}>
          <UserRoundX aria-hidden size={20} strokeWidth={1.75} />
          {t("Withdraw consent")}
        </Button>
      </Card>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        icon={UserRoundX}
        title={t("Withdraw your consent?")}
        description={t(
          "Your seat in the session is cancelled and your notes are deleted within 7 days. You cannot undo this.",
        )}
        confirmLabel={t("Withdraw consent")}
        pending={withdraw.isPending}
        onConfirm={() => withdraw.mutate(undefined, { onSuccess: () => setConfirming(false) })}
        error={
          withdraw.isError && (
            <FieldError>
              {withdraw.error instanceof ApiError
                ? withdraw.error.message
                : "Something went wrong. Try again."}
            </FieldError>
          )
        }
      />
    </div>
  );
}

function Withdrawn({ receipt }: { receipt: ConsentReceipt }) {
  const t = useT();
  return (
    <Card className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span className="flex size-12 items-center justify-center rounded-full bg-returned-bg text-returned">
        <UserRoundX aria-hidden size={24} strokeWidth={1.75} />
      </span>
      <Badge status="returned" icon={UserRoundX}>
        {t("Withdrawn")}
      </Badge>
      <h2 className="text-h2">{t("You have withdrawn")}</h2>
      <p className="max-w-md text-body-sm text-text-muted">
        {t(
          "Withdrawn on {date}. Your session is cancelled and your notes will be deleted by {deleteBy}. Thank you for considering it.",
          {
            date: receipt.withdrawnAt ? dateTime(receipt.withdrawnAt) : "",
            deleteBy: receipt.deleteBy ? formatDate(receipt.deleteBy) : "",
          },
        )}
      </p>
      <p className="text-body-sm text-text-muted">
        {t("Your code")} <span className="font-mono text-mono">{receipt.code}</span>
      </p>
    </Card>
  );
}
