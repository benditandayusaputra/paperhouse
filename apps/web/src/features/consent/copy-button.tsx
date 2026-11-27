"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/i18n";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <Button variant="secondary" size="sm" onClick={copy} aria-live="polite">
      {copied ? (
        <Check aria-hidden size={20} strokeWidth={1.75} />
      ) : (
        <Copy aria-hidden size={20} strokeWidth={1.75} />
      )}
      {copied ? t("Link copied") : label}
    </Button>
  );
}
