import { expect, test } from "vitest";
import {
  formatDate,
  formatDateRange,
  formatHours,
  formatRupiah,
  formatTime,
  formatWeeklyHours,
  setFormatLocale,
  shortHash,
} from "./format";

test("dates use d MMM yyyy and WIB", () => {
  expect(formatDate("2026-10-28")).toBe("28 Oct 2026");
  expect(formatDate("2026-10-27T18:30:00Z")).toBe("28 Oct 2026");
});

test("date ranges collapse the same month and year", () => {
  expect(formatDateRange("2026-09-15", "2026-09-21")).toBe("15 to 21 Sep");
  expect(formatDateRange("2026-09-01", "2026-10-27")).toBe("1 Sep to 27 Oct 2026");
  expect(formatDateRange("2026-12-01", "2027-01-26")).toBe("1 Dec 2026 to 26 Jan 2027");
});

test("times are shown in WIB", () => {
  expect(formatTime("2026-10-28T09:42:00Z")).toBe("16:42 WIB");
});

test("money, hours and hashes", () => {
  expect(formatRupiah(2700000)).toBe("Rp2.700.000");
  expect(formatRupiah(10000)).toBe("Rp10.000");
  expect(formatHours(360)).toBe("6 h");
  expect(formatHours(330)).toBe("5.5 h");
  expect(formatWeeklyHours(6)).toBe("6 h/week");
  expect(shortHash("a3f9b0c1d2e3c21e")).toBe("a3f9...c21e");
});

test("hours use Indonesian units in the Indonesian locale", () => {
  setFormatLocale("id");
  try {
    expect(formatHours(360)).toBe("6 jam");
    expect(formatHours(330)).toBe("5,5 jam");
    expect(formatWeeklyHours(6)).toBe("6 jam/minggu");
  } finally {
    setFormatLocale("en");
  }
});
