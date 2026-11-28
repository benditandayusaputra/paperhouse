import { expect, test } from "vitest";
import type { Schemas } from "@/lib/api/types";
import { currentWeek, defaultWorkDate, weekDates, weekTodos } from "./todo";

const meta = {
  verifiedMinutes: 0,
  verified: 0,
  pending: 0,
  returned: 0,
  draft: 0,
  agreedMinutesPerWeek: 360,
  startDate: "2026-11-02",
  weekCount: 8,
} satisfies Schemas["LogbookTotals"];

const entry = (weekNo: number, status: Schemas["EntryStatus"]) =>
  ({ id: `e${weekNo}`, weekNo, status, ...weekDates("2026-11-02", weekNo) }) as Schemas["Entry"];

test("F5.2 weeks start on the agreement start date and are due on Friday", () => {
  expect(weekDates("2026-11-02", 1)).toEqual({
    weekStart: "2026-11-02",
    weekEnd: "2026-11-08",
    dueDate: "2026-11-06",
  });
  expect(currentWeek("2026-11-02", 8, "2026-11-01")).toBe(0);
  expect(currentWeek("2026-11-02", 8, "2026-11-28")).toBe(4);
  expect(currentWeek("2026-11-02", 8, "2027-03-01")).toBe(8);
});

test("F5.2 the logbook to do lists returned weeks first, then missing and draft weeks", () => {
  const todos = weekTodos(
    [entry(1, "verified"), entry(2, "returned"), entry(4, "draft")],
    meta,
    "2026-11-28",
  );
  expect(todos.map((t) => [t.kind, t.weekNo])).toEqual([
    ["returned", 2],
    ["missing", 3],
    ["draft", 4],
  ]);
  expect(defaultWorkDate(todos[1]!, "2026-11-28")).toBe("2026-11-22");
});
