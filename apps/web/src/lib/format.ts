const monthsByLocale = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  id: ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"],
};
const rangeWord = { en: "to", id: "sampai" };
let formatLocale: "en" | "id" = "en";
let months = monthsByLocale.en;

export function setFormatLocale(locale: "en" | "id") {
  formatLocale = locale;
  months = monthsByLocale[locale];
}
const wibOffsetMs = 7 * 60 * 60 * 1000;

function parts(value: string | Date) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return { y, m: m - 1, d, hh: 0, mm: 0 };
  }
  const wib = new Date(new Date(value).getTime() + wibOffsetMs);
  return {
    y: wib.getUTCFullYear(),
    m: wib.getUTCMonth(),
    d: wib.getUTCDate(),
    hh: wib.getUTCHours(),
    mm: wib.getUTCMinutes(),
  };
}

export function formatDate(value: string | Date) {
  const { y, m, d } = parts(value);
  return `${d} ${months[m]} ${y}`;
}

export function formatDateRange(start: string | Date, end: string | Date) {
  const a = parts(start);
  const b = parts(end);
  const to = rangeWord[formatLocale];
  if (a.y === b.y && a.m === b.m) return `${a.d} ${to} ${b.d} ${months[b.m]}`;
  if (a.y === b.y) return `${a.d} ${months[a.m]} ${to} ${b.d} ${months[b.m]} ${b.y}`;
  return `${formatDate(start)} ${to} ${formatDate(end)}`;
}

export function formatTime(value: string | Date) {
  const { hh, mm } = parts(value);
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")} WIB`;
}

export function formatRupiah(amount: number) {
  return `Rp${Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

const hourUnits = {
  en: { h: "h", perWeek: "h/week" },
  id: { h: "jam", perWeek: "jam/minggu" },
};

export function formatHours(minutes: number) {
  const hours = minutes / 60;
  const value = Number.isInteger(hours) ? String(hours) : hours.toFixed(1);
  return `${formatLocale === "id" ? value.replace(".", ",") : value} ${hourUnits[formatLocale].h}`;
}

export function formatWeeklyHours(hours: number) {
  return `${hours} ${hourUnits[formatLocale].perWeek}`;
}

export function shortHash(hash: string) {
  return hash.length <= 8 ? hash : `${hash.slice(0, 4)}...${hash.slice(-4)}`;
}
