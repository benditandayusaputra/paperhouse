"use client";

import { ChevronLeft } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

export function BackButton({ fallback }: { fallback: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <Button
      variant="tertiary"
      size="sm"
      className="self-start"
      onClick={() => (window.history.length > 1 ? router.back() : router.push(fallback))}
    >
      <ChevronLeft aria-hidden size={16} strokeWidth={1.75} />
      {t("Back")}
    </Button>
  );
}
