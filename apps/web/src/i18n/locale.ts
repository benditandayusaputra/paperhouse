export type Locale = "id" | "en";

export const defaultLocale: Locale = "id";
export const localeCookie = "ph_locale";

export function parseLocale(value: string | undefined | null): Locale {
  return value === "en" ? "en" : defaultLocale;
}
