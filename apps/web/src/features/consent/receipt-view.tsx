"use client";

import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { useT } from "@/i18n/i18n";
import { errorCode } from "@/lib/api/errors";
import { ConsentLoading, consentMain, isNotFound } from "./consent-view";
import { useReceipt } from "./queries";
import { ReceiptBody } from "./receipt";

export function ReceiptView({ token }: { token: string }) {
  const t = useT();
  const receipt = useReceipt(token);

  let body;
  if (receipt.isPending) body = <ConsentLoading label="Loading your receipt" />;
  else if (receipt.isError)
    body = isNotFound(receipt.error) ? (
      <EmptyState
        icon={SearchX}
        title={t("We could not find this receipt")}
        description={t("Check that you opened the full link you saved when you agreed.")}
      />
    ) : (
      <ErrorState
        title={t("We could not load your receipt")}
        description={t("Check your connection and try again.")}
        code={errorCode("CON", receipt.error)}
        action={
          <Button variant="secondary" size="sm" onClick={() => receipt.refetch()}>
            {t("Try again")}
          </Button>
        }
      />
    );
  else body = <ReceiptBody token={token} receipt={receipt.data} />;

  return (
    <main id="main" className={consentMain}>
      <h1 className="text-h2 md:text-h1">{t("Your consent receipt")}</h1>
      {body}
    </main>
  );
}
