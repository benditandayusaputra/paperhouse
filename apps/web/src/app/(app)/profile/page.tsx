import type { Metadata } from "next";
import { ProfileSettings } from "@/features/profile/profile-settings";

export const metadata: Metadata = { title: "Profile and settings · PaperHouse" };

export default function ProfilePage() {
  return <ProfileSettings />;
}
