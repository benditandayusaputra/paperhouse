import { House, Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/domain/status-page";
import { PubBar } from "@/components/layout/pub-bar";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "No access · PaperHouse" };

export default function Forbidden() {
  return (
    <div className="flex min-h-dvh flex-col">
      <PubBar showSignIn={false} />
      <StatusPage
        icon={Lock}
        code="Error 403"
        title="You do not have access to this page"
        actions={
          <>
            <Button asChild>
              <Link href="/">
                <House aria-hidden size={20} strokeWidth={1.75} />
                Go to home
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/profile">Open your profile</Link>
            </Button>
          </>
        }
      >
        This page needs a role your account does not have. If you think you should have access, ask
        the project owner or your campus admin, or switch roles from the sidebar.
      </StatusPage>
    </div>
  );
}
