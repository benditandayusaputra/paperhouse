"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

export function ShareButton() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={share} aria-live="polite">
      {copied ? (
        <Check aria-hidden size={20} strokeWidth={1.75} />
      ) : (
        <Share2 aria-hidden size={20} strokeWidth={1.75} />
      )}
      {copied ? t("Link copied") : t("Share")}
    </Button>
  );
}
