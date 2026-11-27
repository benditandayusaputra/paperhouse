import type { Metadata } from "next";
import { NotAllowed } from "@/features/auth/not-allowed";

export const metadata: Metadata = { title: "This email domain cannot sign in" };

export default function NotAllowedPage() {
  return <NotAllowed />;
}
