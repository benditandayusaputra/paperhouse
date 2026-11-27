"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useT } from "@/i18n/i18n";

const slugPattern = /^[a-z0-9-]{3,80}$/;

export function slugFrom(input: string) {
  const value = input
    .trim()
    .toLowerCase()
    .replace(/[?#].*$/, "")
    .replace(/\/+$/, "");
  const last = value.split("/").pop() ?? "";
  return slugPattern.test(last) ? last : null;
}

export function VerifyLookup() {
  const t = useT();
  const router = useRouter();
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const slug = slugFrom(value);
    if (!slug) {
      setError(
        "Paste a PaperHouse portfolio or verify link, for example …/verify/nadia-putri-7f3k9q.",
      );
      return;
    }
    router.push(`/verify/${slug}`);
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex w-full flex-col gap-3 text-left sm:flex-row sm:items-start"
    >
      <Field label={t("Portfolio link")} error={error ?? undefined} className="grow">
        <Input
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="https://…/p/name-xxxxxx"
          autoCapitalize="none"
          spellCheck={false}
          className="font-mono"
        />
      </Field>
      <Button type="submit" className="sm:mt-7">
        <Search aria-hidden size={20} strokeWidth={1.75} />
        {t("Verify")}
      </Button>
    </form>
  );
}
