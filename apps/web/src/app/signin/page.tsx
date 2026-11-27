import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInPanel } from "@/features/auth/signin-panel";

export const metadata: Metadata = { title: "Sign in to PaperHouse" };

export default function SignInPage() {
  return (
    <Suspense>
      <SignInPanel />
    </Suspense>
  );
}
