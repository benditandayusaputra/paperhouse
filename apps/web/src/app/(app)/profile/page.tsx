import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileSettings } from "@/features/profile/profile-settings";

export const instant = false;

export const metadata: Metadata = { title: "Profile and settings · PaperHouse" };

export default function ProfilePage() {
  return (
    <Suspense>
      <ProfileSettings />
    </Suspense>
  );
}
