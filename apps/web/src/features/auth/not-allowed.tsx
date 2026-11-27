"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Ban, CircleCheck, Mail } from "lucide-react";
import Link from "next/link";
import { BrandMark } from "@/components/layout/brand";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ErrorState } from "@/components/ui/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api/client";
import { useT } from "@/i18n/i18n";
import { ApiError, errorCode, unwrap } from "@/lib/api/errors";
import { cn } from "@/lib/cn";
import { AuthPage } from "./signin-panel";

export type Blocked = { email: string; domain: string; allowedDomains: string[] };

const adminEmail = "paperhouse-admin@demo.ac.id";

export function NotAllowedCard({ blocked }: { blocked?: Blocked }) {
  const t = useT();
  const rows = blocked
    ? [
        { domain: blocked.domain, allowed: false },
        ...blocked.allowedDomains.map((domain) => ({ domain, allowed: true })),
      ]
    : [];
  return (
    <Card className="flex w-full max-w-[480px] flex-col gap-6 px-6 py-10 shadow-modal sm:px-8">
      <span className="flex items-center gap-3 text-h3 text-ink-navy">
        <BrandMark className="size-10" />
        PaperHouse
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-h2">{t("This email domain is not on the campus list yet")}</h1>
        <p className="text-body-sm text-text-muted">
          {blocked && (
            <>
              {t("You signed in as")}{" "}
              <span className="font-mono text-mono text-text">{blocked.email}</span>.{" "}
            </>
          )}
          {t("Only approved campus domains can use PaperHouse, so your account was not created.")}
        </p>
      </div>
      {rows.length > 0 && (
        <div className="overflow-x-auto rounded-card border border-border">
          <table className="w-full text-left text-body-sm">
            <thead className="bg-canvas text-text-muted">
              <tr>
                <th scope="col" className="px-4 py-2 font-medium">
                  {t("Domain")}
                </th>
                <th scope="col" className="px-4 py-2 font-medium">
                  {t("Status")}
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ domain, allowed }) => (
                <tr key={domain} className={cn("border-t border-border", !allowed && "bg-blue-50")}>
                  <td className="px-4 py-3 font-mono text-mono">{domain}</td>
                  <td className="px-4 py-3">
                    {allowed ? (
                      <Badge status="verified" icon={CircleCheck}>
                        {t("Allowed")}
                      </Badge>
                    ) : (
                      <Badge status="notValid" icon={Ban}>
                        {t("Not allowed")}
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-col gap-2">
        <span className="text-body-sm font-semibold">{t("What you can do")}</span>
        <ol className="flex list-decimal flex-col gap-2 pl-5 text-body-sm text-text-muted">
          <li>{t("Sign in again with your campus Google account.")}</li>
          <li>
            {t(
              "If your faculty uses another domain, ask the PaperHouse admin to add it. Include the domain and your study program.",
            )}
          </li>
        </ol>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Button asChild>
          <Link href="/signin">
            <ArrowLeft aria-hidden size={20} strokeWidth={1.75} />
            {t("Use a campus account")}
          </Link>
        </Button>
        <Button asChild variant="secondary">
          <a href={`mailto:${adminEmail}`}>
            <Mail aria-hidden size={20} strokeWidth={1.75} />
            {t("Email the admin")}
          </a>
        </Button>
      </div>
      <span className="text-caption text-text-muted">
        {t("Admin contact: {email} · Faculty of Computing", { email: adminEmail })}
      </span>
    </Card>
  );
}

export function NotAllowed() {
  const t = useT();
  const blocked = useQuery({
    queryKey: ["auth", "blocked"],
    queryFn: async () => unwrap(await api.GET("/auth/blocked")).data,
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const missing = blocked.error instanceof ApiError && blocked.error.status === 404;

  return (
    <AuthPage>
      {blocked.isPending ? (
        <Card
          role="status"
          aria-busy="true"
          aria-label={t("Loading")}
          className="flex w-full max-w-[480px] flex-col gap-4 px-8 py-10 shadow-modal"
        >
          <Skeleton className="h-8 w-3/4" />
          <Skeleton className="w-full" />
          <Skeleton className="h-32 w-full rounded-card" />
        </Card>
      ) : blocked.isError && !missing ? (
        <div className="w-full max-w-[480px]">
          <ErrorState
            title={t("We could not load the sign-in details")}
            description={t("Check your connection and try again.")}
            code={errorCode("AUTH", blocked.error)}
            action={
              <Button variant="secondary" size="sm" onClick={() => blocked.refetch()}>
                {t("Try again")}
              </Button>
            }
          />
        </div>
      ) : (
        <NotAllowedCard blocked={blocked.data} />
      )}
    </AuthPage>
  );
}
