import type { Metadata } from "next";
import { VerifyLanding } from "./verify-landing";

export const metadata: Metadata = { title: "Verify a record · PaperHouse" };

export default function VerifyLandingPage() {
  return <VerifyLanding />;
}
