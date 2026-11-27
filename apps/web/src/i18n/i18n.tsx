"use client";

import {
  Fragment,
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { setFormatLocale } from "@/lib/format";
import { defaultLocale, localeCookie, parseLocale, type Locale } from "./locale";
import { translate, type Vars } from "./translate";

const listeners = new Set<() => void>();

function readLocale(): Locale {
  const match = document.cookie.match(new RegExp(`(?:^|; )${localeCookie}=([^;]*)`));
  return parseLocale(match?.[1]);
}

export function setLocale(locale: Locale) {
  document.cookie = `${localeCookie}=${locale}; path=/; max-age=31536000; samesite=lax`;
  listeners.forEach((l) => l());
}

function useLocaleStore(): Locale {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readLocale,
    () => defaultLocale,
  );
}

const LocaleContext = createContext<Locale>("en");

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useLocaleStore();
  setFormatLocale(locale);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return (
    <LocaleContext.Provider value={locale}>
      <Fragment key={locale}>{children}</Fragment>
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  return useContext(LocaleContext);
}

export type T = (key: string, vars?: Vars) => string;

export function useT(): T {
  const locale = useLocale();
  return (key, vars) => translate(locale, key, vars);
}
