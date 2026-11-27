import type { Metadata } from "next";
import { FundingGoals } from "@/features/funding/funding-goals";

export const instant = false;

export const metadata: Metadata = { title: "Funding goals · PaperHouse" };

export default function FundingGoalsPage() {
  return <FundingGoals />;
}
