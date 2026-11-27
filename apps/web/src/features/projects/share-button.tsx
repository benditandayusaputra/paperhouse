"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

type ShareButtonProps = {
  url?: string;
  title?: string;
  label?: string;
  variant?: "secondary" | "tertiary";
};

export function ShareButton({ url, title, label, variant = "secondary" }: ShareButtonProps) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const link = url ? new URL(url, window.location.origin).toString() : window.location.href;
    if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({ title, url: link });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button variant={variant} size="sm" onClick={share} aria-live="polite">
      {copied ? (
        <Check aria-hidden size={20} strokeWidth={1.75} />
      ) : (
        <Share2 aria-hidden size={20} strokeWidth={1.75} />
      )}
      {copied ? t("Link copied") : (label ?? t("Share"))}
    </Button>
  );
}
