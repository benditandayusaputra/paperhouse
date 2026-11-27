import type { Metadata } from "next";
import { ForbiddenView } from "./forbidden-view";

export const metadata: Metadata = { title: "No access · PaperHouse" };

export default function Forbidden() {
  return <ForbiddenView />;
}
