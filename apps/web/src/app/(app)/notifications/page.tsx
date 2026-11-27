import type { Metadata } from "next";
import { NotificationsScreen } from "./notifications-screen";

export const metadata: Metadata = { title: "Notifications · PaperHouse" };

export default function NotificationsPage() {
  return <NotificationsScreen />;
}
