"use client";

import { X } from "lucide-react";
import { useId, useState, type ComponentProps, type KeyboardEvent } from "react";
import { useT } from "@/i18n/i18n";
import { cn } from "@/lib/cn";

type SkillsInputProps = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  value: string[];
  onChange: (skills: string[]) => void;
  suggestions?: string[];
};

export function SkillsInput({
  value,
  onChange,
  suggestions = [],
  className,
  onBlur,
  ...props
}: SkillsInputProps) {
  const t = useT();
  const [draft, setDraft] = useState("");
  const listId = useId();

  const add = () => {
    const skill = draft.trim().replace(/\s+/g, " ");
    setDraft("");
    if (!skill || value.some((s) => s.toLowerCase() === skill.toLowerCase())) return;
    onChange([...value, skill]);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    } else if (event.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div
      className={cn(
        "flex min-h-12 w-full flex-wrap items-center gap-2 rounded-control border border-border bg-surface px-2 py-1.5 focus-within:border-paper-blue has-aria-invalid:border-returned md:min-h-10",
        className,
      )}
    >
      {value.map((skill) => (
        <span
          key={skill}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-blue-50 pr-1 pl-3 text-body-sm text-ink-navy"
        >
          {skill}
          <button
            type="button"
            aria-label={t("Remove {skill}", { skill })}
            onClick={() => onChange(value.filter((s) => s !== skill))}
            className="relative flex size-6 cursor-pointer items-center justify-center rounded-full hover:bg-blue-100 after:absolute after:-inset-2.5 after:content-['']"
          >
            <X aria-hidden size={16} strokeWidth={1.75} />
          </button>
        </span>
      ))}
      <input
        {...props}
        list={suggestions.length ? listId : undefined}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={(event) => {
          add();
          onBlur?.(event);
        }}
        placeholder={t("Add a skill")}
        className="h-8 min-w-32 grow bg-transparent px-1 text-body outline-none placeholder:text-text-muted md:text-body-sm"
      />
      {suggestions.length > 0 && (
        <datalist id={listId}>
          {suggestions.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </div>
  );
}
