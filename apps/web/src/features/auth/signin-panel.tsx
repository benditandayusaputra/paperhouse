"use client";

import { useEffect, useTransition } from "react";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Mail, ScanQrCode, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { BrandMark } from "@/components/layout/brand";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { sessionHome, useConfig, useSession } from "@/features/me/queries";
import { api } from "@/lib/api/client";
import { useT } from "@/i18n/i18n";
import { ApiError, unwrap } from "@/lib/api/errors";
import { demoPersonas, safeReturnTo, signInErrors, type DemoPersona } from "./return-to";

export function AuthPage({ children }: { children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="dotgrid flex min-h-dvh flex-col bg-canvas">
      <header className="px-4 pt-4 sm:px-6">
        <Button asChild variant="tertiary" size="sm">
          <Link href="/">
            <ArrowLeft aria-hidden size={16} strokeWidth={1.75} />
            {t("Back to home")}
          </Link>
        </Button>
      </header>
      <main id="main" className="grid flex-1 place-items-center px-4 py-12">
        {children}
      </main>
      <footer className="px-6 py-4 text-caption text-text-muted">
        {t("PaperHouse · STACK 2026 prototype · Demo uses synthetic data")}
      </footer>
    </div>
  );
}

function DemoButtons({ returnTo }: { returnTo?: string }) {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [navigating, startNavigation] = useTransition();
  const demo = useMutation({
    mutationFn: async (persona: DemoPersona) =>
      unwrap(await api.POST("/auth/demo", { body: { persona } })).data,
    onSuccess: (me, persona) => {
      queryClient.clear();
      queryClient.setQueryData(["me"], me);
      const home = demoPersonas.find((p) => p.persona === persona)?.home ?? "/";
      startNavigation(() => router.replace(returnTo ?? home));
    },
  });

  return (
    <div className="flex w-full flex-col gap-3">
      <div className="flex items-center gap-3 text-caption text-text-muted">
        <span aria-hidden className="h-px grow bg-border" />
        {t("Prototype")}
        <span aria-hidden className="h-px grow bg-border" />
      </div>
      {demoPersonas.map(({ persona, label }) => (
        <Button
          key={persona}
          variant="secondary"
          className="w-full"
          loading={(demo.isPending || navigating || demo.isSuccess) && demo.variables === persona}
          disabled={demo.isPending || navigating || demo.isSuccess}
          onClick={() => demo.mutate(persona)}
        >
          {t(label)}
        </Button>
      ))}
      <p aria-live="polite" className="sr-only">
        {demo.isPending || navigating || demo.isSuccess ? t("Signing you in…") : ""}
      </p>
      {demo.isError && (
        <Alert tone="error" className="text-left">
          {demo.error instanceof ApiError
            ? t(demo.error.message)
            : t("We could not sign you in. Try again.")}
        </Alert>
      )}
    </div>
  );
}

export function SignInPanel() {
  const t = useT();
  const params = useSearchParams();
  const config = useConfig();
  const returnTo = safeReturnTo(params.get("returnTo"));
  const error = params.get("error");
  const message = error ? (signInErrors[error] ?? signInErrors.failed) : null;
  const router = useRouter();
  const session = useSession();
  const signedIn = session.data ? (returnTo ?? sessionHome(session.data)) : null;
  useEffect(() => {
    if (signedIn) router.replace(signedIn);
  }, [signedIn, router]);
  const googleHref = `/api/v1/auth/google/start${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`;

  return (
    <AuthPage>
      <Card className="flex w-full max-w-[440px] flex-col items-center gap-6 px-6 py-10 text-center shadow-modal sm:px-8">
        <BrandMark className="size-16 rounded-card [&_svg]:size-8" />
        <div className="flex flex-col gap-2">
          <h1 className="text-h2">{t("Sign in with your campus Google account")}</h1>
          <p className="text-body-sm text-text-muted">
            {t("Use your @student.demo.ac.id or @demo.ac.id address.")}
          </p>
        </div>
        {message && (
          <Alert tone="error" className="w-full text-left">
            {t(message)}
          </Alert>
        )}
        <Button asChild size="lg" className="w-full">
          <a href={googleHref}>
            <Mail aria-hidden size={20} strokeWidth={1.75} />
            {t("Continue with campus Google")}
          </a>
        </Button>
        <Alert icon={ShieldCheck} className="w-full text-left">
          {t("Only approved campus domains can sign in. We never store passwords.")}
        </Alert>
        {config.data?.demoLogin && <DemoButtons returnTo={returnTo} />}
        <hr className="w-full border-border" />
        <p className="flex items-start gap-3 text-left text-body-sm text-text-muted">
          <ScanQrCode
            aria-hidden
            size={20}
            strokeWidth={1.75}
            className="shrink-0 text-paper-blue"
          />
          <span>
            {t("Checking a portfolio? You do not need an account.")}{" "}
            <Link href="/verify" className="text-paper-blue underline">
              {t("Open the verify page")}
            </Link>
            .
          </span>
        </p>
      </Card>
    </AuthPage>
  );
}
