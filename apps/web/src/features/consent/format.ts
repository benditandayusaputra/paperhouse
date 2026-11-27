import type { T } from "@/i18n/i18n";
import { formatDate, formatTime } from "@/lib/format";

export function sessionTime(t: T, startsAt: string, endsAt: string) {
  return t("{date}, {start} to {end}", {
    date: formatDate(startsAt),
    start: formatTime(startsAt).replace(" WIB", ""),
    end: formatTime(endsAt),
  });
}

export function dateTime(value: string) {
  return `${formatDate(value)}, ${formatTime(value)}`;
}
