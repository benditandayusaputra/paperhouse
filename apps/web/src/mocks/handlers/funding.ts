import { http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";

type Goal = Schemas["FundingGoal"];
type Pledge = Schemas["Pledge"];
type StoredGoal = Omit<Goal, "pledged" | "percent" | "remaining" | "supporters"> & {
  projectId: string;
};

const commutingId = "019a0000-0000-7000-8001-000000000101";
const goalId = "019a0000-0000-7000-8001-000000000901";

const goals: StoredGoal[] = [
  {
    id: goalId,
    projectId: commutingId,
    needId: "019a0000-0000-7000-8001-000000000204",
    title: "Transport vouchers for informants",
    purpose: "20 vouchers for students who give a 45-minute interview",
    targetAmount: 4_500_000,
    openUntil: "2026-12-31",
    status: "open",
    simulation: true,
  },
];

const pledge = (
  id: number,
  displayName: string,
  initials: string,
  supporterType: string,
  amount: number,
  createdAt: string,
  message?: string,
): Pledge => ({
  id: `019a0000-0000-7000-8001-00000000095${id}`,
  displayName,
  initials,
  supporterType,
  amount,
  createdAt,
  message,
  simulation: true,
});

const pledges: Record<string, Pledge[]> = {
  [goalId]: [
    pledge(1, "Sari Dewi", "SD", "alumni", 150_000, "2026-10-22T03:00:00Z"),
    pledge(2, "Anonymous", "A", "other", 250_000, "2026-10-20T03:00:00Z"),
    pledge(
      3,
      "Andi Rahman",
      "AR",
      "alumni",
      300_000,
      "2026-10-18T03:00:00Z",
      "Good luck with the data",
    ),
    pledge(4, "Koperasi Mahasiswa", "KM", "small_sponsor", 500_000, "2026-10-16T03:00:00Z"),
    pledge(
      5,
      "Lab Sistem Informasi",
      "LS",
      "lab",
      500_000,
      "2026-10-14T03:00:00Z",
      "Also lending 1 GPS logger",
    ),
    pledge(
      6,
      "Alumni IS 2019",
      "AI",
      "alumni",
      1_000_000,
      "2026-10-12T03:00:00Z",
      "Semangat, Bu Rina's team",
    ),
  ],
};

function view({ projectId: _projectId, ...goal }: StoredGoal): Goal {
  const list = pledges[goal.id] ?? [];
  const pledged = list.reduce((sum, p) => sum + p.amount, 0);
  return {
    ...goal,
    pledged,
    percent: Math.floor((100 * pledged) / goal.targetAmount),
    remaining: Math.max(0, goal.targetAmount - pledged),
    supporters: list.length,
  };
}

function goalErrors(body: Partial<Schemas["FundingGoalInput"]>) {
  const fields: Record<string, string> = {};
  const title = (body.title ?? "").trim();
  if (title.length < 3 || title.length > 120)
    fields.title = "Enter a title between 3 and 120 characters.";
  if ((body.purpose ?? "").length > 300) fields.purpose = "Use 300 characters or fewer.";
  const target = body.targetAmount ?? 0;
  if (target < 10_000 || target > 1_000_000_000)
    fields.targetAmount = "Choose a target between Rp10.000 and Rp1.000.000.000.";
  if (!body.openUntil) fields.openUntil = "Choose today or a later date.";
  return fields;
}

const invalid = (fields: Record<string, string>) =>
  apiError(422, "validation_failed", "Check the highlighted fields.", fields);

export const handlers: HttpHandler[] = [
  http.get(apiPath("/owner/projects/:projectId/funding-goals"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const list = state === "empty" ? [] : goals.filter((g) => g.projectId === params.projectId);
    return HttpResponse.json({ data: list.map(view) });
  }),
  http.post(apiPath("/owner/projects/:projectId/funding-goals"), async ({ params, request }) => {
    const body = (await request.json()) as Schemas["FundingGoalInput"];
    const fields = goalErrors(body);
    if (goals.some((g) => g.needId === body.needId))
      fields.needId = "This need already has a funding goal.";
    if (Object.keys(fields).length) return invalid(fields);
    const goal: StoredGoal = {
      ...body,
      id: crypto.randomUUID(),
      projectId: String(params.projectId),
      status: "open",
      simulation: true,
    };
    goals.push(goal);
    return HttpResponse.json({ data: view(goal) }, { status: 201 });
  }),
  http.patch(apiPath("/owner/funding-goals/:goalId"), async ({ params, request }) => {
    const goal = goals.find((g) => g.id === params.goalId);
    if (!goal) return apiError(404, "not_found", "We could not find that.");
    const body = (await request.json()) as Schemas["FundingGoalInput"] & {
      status?: Goal["status"];
    };
    const fields = goalErrors(body);
    if (Object.keys(fields).length) return invalid(fields);
    Object.assign(goal, {
      title: body.title,
      purpose: body.purpose,
      targetAmount: body.targetAmount,
      openUntil: body.openUntil,
      status: body.status ?? goal.status,
    });
    return HttpResponse.json({ data: view(goal) });
  }),
  http.get(apiPath("/owner/funding-goals/:goalId/pledges"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const list = state === "empty" ? [] : (pledges[String(params.goalId)] ?? []);
    return HttpResponse.json({ data: list });
  }),
  http.get(apiPath("/public/funding-goals/:goalId"), ({ params }) => {
    const goal = goals.find((g) => g.id === params.goalId);
    if (!goal) return apiError(404, "not_found", "We could not find that.");
    return HttpResponse.json({ data: view(goal) });
  }),
  http.post(apiPath("/public/funding-goals/:goalId/pledges"), async ({ params, request }) => {
    const goal = goals.find((g) => g.id === params.goalId);
    if (!goal) return apiError(404, "not_found", "We could not find that.");
    const body = (await request.json()) as Schemas["PledgeInput"];
    if (body.acknowledgeSimulation !== true)
      return apiError(
        422,
        "simulation_not_acknowledged",
        "Confirm that this pledge is a simulation.",
      );
    if (goal.status !== "open")
      return apiError(409, "invalid_transition", "This funding goal is closed.");
    const fields: Record<string, string> = {};
    if (body.amount < 10_000 || body.amount > 100_000_000)
      fields.amount = "Choose an amount between Rp10.000 and Rp100.000.000.";
    const name = body.anonymous ? "" : (body.displayName ?? "").trim();
    if (!body.anonymous && !name) fields.displayName = "Enter a name or pledge anonymously.";
    if ((body.message ?? "").length > 200) fields.message = "Use 200 characters or fewer.";
    if (Object.keys(fields).length) return invalid(fields);
    const displayName = name || "Anonymous";
    (pledges[goal.id] ??= []).unshift({
      id: crypto.randomUUID(),
      amount: body.amount,
      displayName,
      initials: displayName
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      supporterType: body.supporterType,
      message: body.message,
      createdAt: new Date().toISOString(),
      simulation: true,
    });
    return HttpResponse.json({ data: view(goal) }, { status: 201 });
  }),
];
