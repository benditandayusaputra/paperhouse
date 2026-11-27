import { id } from "./id";
import type { Locale } from "./locale";

export type Vars = Record<string, string | number>;

function fill(text: string, vars?: Vars) {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export function translate(locale: Locale, key: string, vars?: Vars) {
  return fill(locale === "id" ? (id[key] ?? key) : key, vars);
}
