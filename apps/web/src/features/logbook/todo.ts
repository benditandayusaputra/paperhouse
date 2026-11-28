import type { Schemas } from "@/lib/api/types";

type Entry = Schemas["Entry"];
type Totals = Schemas["LogbookTotals"];

export type WeekTodo = {
  kind: "returned" | "missing" | "draft";
  weekNo: number;
  weekStart: string;
  weekEnd: string;
  dueDate: string;
  entryId?: string;
};

const day = 86_400_000;
const toTime = (date: string) => Date.parse(`${date}T00:00:00Z`);
const toDate = (time: number) => new Date(time).toISOString().slice(0, 10);

export function weekDates(startDate: string, weekNo: number) {
  const start = toTime(startDate) + 7 * day * (weekNo - 1);
  const daysToFriday = (5 - new Date(start).getUTCDay() + 7) % 7;
  return {
    weekStart: toDate(start),
    weekEnd: toDate(start + 6 * day),
    dueDate: toDate(start + daysToFriday * day),
  };
}

export function currentWeek(startDate: string, weekCount: number, today: string) {
  const elapsed = toTime(today) - toTime(startDate);
  if (elapsed < 0) return 0;
  return Math.min(weekCount, Math.floor(elapsed / (7 * day)) + 1);
}

const order: Record<WeekTodo["kind"], number> = { returned: 0, missing: 1, draft: 1 };

export function weekTodos(entries: Entry[], meta: Totals, today: string): WeekTodo[] {
  const todos: WeekTodo[] = [];
  const byWeek = new Map(entries.map((e) => [e.weekNo, e]));
  const last =
    meta.startDate && meta.weekCount ? currentWeek(meta.startDate, meta.weekCount, today) : 0;
  for (let weekNo = 1; weekNo <= last; weekNo++) {
    if (!byWeek.has(weekNo))
      todos.push({ kind: "missing", weekNo, ...weekDates(meta.startDate!, weekNo) });
  }
  for (const e of entries) {
    if (e.status === "draft" || e.status === "returned")
      todos.push({
        kind: e.status,
        weekNo: e.weekNo,
        weekStart: e.weekStart,
        weekEnd: e.weekEnd,
        dueDate: e.dueDate,
        entryId: e.id,
      });
  }
  return todos.sort((a, b) => order[a.kind] - order[b.kind] || a.weekNo - b.weekNo);
}

export function defaultWorkDate(todo: WeekTodo, today: string) {
  return todo.weekEnd < today ? todo.weekEnd : today;
}
