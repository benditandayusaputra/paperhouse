"use client";

import { PublicLoadError } from "@/features/portfolio/public-states";

export default function Error({ retry }: { retry: () => void }) {
  return <PublicLoadError prefix="POR" retry={retry} />;
}
