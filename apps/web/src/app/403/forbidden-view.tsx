"use client";

import { House, Lock } from "lucide-react";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { PubBar } from "@/components/layout/pub-bar";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

export function ForbiddenView() {
  const t = useT();
  return (
    <div className="flex min-h-dvh flex-col">
      <PubBar showSignIn={false} />
      <StatusPage
        icon={Lock}
        code={t("Error 403")}
        title={t("You do not have access to this page")}
        actions={
          <>
            <Button asChild>
              <Link href="/">
                <House aria-hidden size={20} strokeWidth={1.75} />
                {t("Go to home")}
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/profile">{t("Open your profile")}</Link>
            </Button>
          </>
        }
      >
        {t(
          "This page needs a role your account does not have. If you think you should have access, ask the project owner or your campus admin, or switch roles from the sidebar.",
        )}
      </StatusPage>
    </div>
  );
}
