import { describe, expect, it } from "vitest";
import { googleCalendarUrl, icsFile } from "./calendar";

const event = {
  title: "Interview: How you travel to campus",
  start: "2026-12-02T03:00:00Z",
  end: "2026-12-02T03:45:00Z",
  location: "Library room 3, floor 2",
  description: "Code INF-01; bring your KRL card",
  uid: "inf-01",
};

describe("calendar F8 add to calendar", () => {
  it("writes a valid iCalendar event in UTC with escaped text", () => {
    const ics = icsFile(event, new Date("2026-11-27T00:00:00Z"));
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("DTSTART:20261202T030000Z");
    expect(ics).toContain("DTEND:20261202T034500Z");
    expect(ics).toContain("LOCATION:Library room 3\\, floor 2");
    expect(ics).toContain(String.raw`DESCRIPTION:Code INF-01\; bring your KRL card`);
    expect(ics.split("\r\n").every((line) => line.length <= 75)).toBe(true);
  });

  it("builds a Google Calendar template link", () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.hostname).toBe("calendar.google.com");
    expect(url.searchParams.get("dates")).toBe("20261202T030000Z/20261202T034500Z");
    expect(url.searchParams.get("location")).toBe("Library room 3, floor 2");
  });
});
