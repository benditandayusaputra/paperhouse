import type { Metadata } from "next";
import { StudentHome } from "@/features/student-home/student-home";

export const instant = false;

export const metadata: Metadata = { title: "Home · PaperHouse" };

export default function StudentHomePage() {
  return <StudentHome />;
}
