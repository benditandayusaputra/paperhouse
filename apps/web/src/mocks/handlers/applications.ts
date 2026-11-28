import { http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";
import { personas } from "../fixtures";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";
import { bima, nadia, owner, storyIds } from "../fixtures/story";

type Need = Schemas["Need"];
type Application = Schemas["ApplicantDetail"] & { needId: string };

const projectId = "019a0000-0000-7000-8001-000000000101";
const project = {
  id: projectId,
  slug: "mapping-student-commuting-patterns-in-greater-jakarta-7f3k",
  title: "Mapping student commuting patterns in Greater Jakarta",
};
const assistantId = "019a0000-0000-7000-8001-000000000201";

const needs: Need[] = [
  {
    id: assistantId,
    projectId,
    type: "assistant",
    status: "open",
    title: "Research assistant, data collection",
    description: "Run the travel survey, organise GPS logger handovers and keep the dataset clean.",
    creditRoles: ["investigation", "data_curation"],
    skills: ["Survey design", "Python basics", "Google Sheets"],
    hoursPerWeek: 6,
    durationWeeks: 8,
    slots: 2,
    filledSlots: 0,
    workMode: "both",
    applyBy: "2026-12-30",
    recognition: {
      acknowledgement: true,
      certificate: false,
      coauthorCondition: "if the data chapter is published",
      text: "Named in acknowledgements, co-author if the data chapter is published.",
    },
    createdAt: "2026-11-25T02:00:00Z",
    source: "form",
  },
  {
    id: "019a0000-0000-7000-8001-000000000202",
    projectId,
    type: "informant",
    status: "open",
    title: "Commuting students",
    informantTarget: 20,
    informantConsented: 6,
    sessionMinutes: 45,
    informantMode: "both",
    filledSlots: 0,
    createdAt: "2026-11-25T02:00:00Z",
    source: "form",
  },
];

const matchOf: Record<string, number> = { [assistantId]: 92 };

function applicant(
  id: string,
  student: Schemas["PersonRef"],
  matchPercent: number,
  status: Application["status"],
  motivation: string,
  submittedAt: string,
): Application {
  return {
    id,
    needId: assistantId,
    student,
    matchPercent,
    status,
    motivation,
    motivationExcerpt: motivation.length > 140 ? `${motivation.slice(0, 137)}...` : motivation,
    submittedAt,
    hoursPerWeek: 6,
    availableFrom: "2026-12-01",
    preferredDays: ["weekdays", "saturday"],
    skillsAgainstNeed: [
      { skill: "Survey design", matched: true },
      { skill: "Python basics", matched: true },
      { skill: "Google Sheets", matched: false },
    ],
    shortlistedAt: status === "shortlisted" ? "2026-11-26T03:00:00Z" : undefined,
  };
}

const applications: Application[] = [
  applicant(
    "019a0000-0000-7000-8001-0000000003b1",
    bima,
    78,
    "submitted",
    "I built a Python scraper for TransJakarta schedules and can help with GPS data.",
    "2026-11-25T08:00:00Z",
  ),
];

const isStudent = (a: Application) => a.student.id === personas.student.id;

function mine(needId: string) {
  const a = applications.find(
    (x) => x.needId === needId && isStudent(x) && x.status !== "withdrawn",
  );
  return a && { id: a.id, status: a.status, submittedAt: a.submittedAt };
}

function toStudent(a: Application): Schemas["StudentApplication"] {
  const need = needs.find((n) => n.id === a.needId)!;
  const timeline: Schemas["TimelineStep"][] = [
    { status: "submitted", label: "Submitted", at: a.submittedAt },
  ];
  if (a.shortlistedAt)
    timeline.push({ status: "shortlisted", label: "Shortlisted", at: a.shortlistedAt });
  if (a.status === "accepted")
    timeline.push({
      status: "accepted",
      label: "Accepted",
      at: a.decidedAt,
      hint: "Next: review the Research Agreement.",
    });
  if (a.status === "declined" || a.status === "withdrawn")
    timeline.push({
      status: a.status,
      label: a.status === "declined" ? "Declined" : "Withdrawn",
      at: a.decidedAt,
    });
  return {
    id: a.id,
    status: a.status,
    need: { id: need.id, title: need.title, type: need.type },
    project,
    owner,
    matchPercent: a.matchPercent,
    submittedAt: a.submittedAt,
    timeline,
    canWithdraw: a.status === "submitted" || a.status === "shortlisted",
    agreementId: a.agreementId,
  };
}

const notFound = () => apiError(404, "not_found", "We could not find that.");
const find = (id: unknown) => applications.find((a) => a.id === String(id));

function decide(a: Application, action: string, reason?: string) {
  const next = { shortlist: "shortlisted", decline: "declined", accept: "accepted" }[action] as
    Application["status"] | undefined;
  if (!next || (a.status !== "submitted" && a.status !== "shortlisted")) return false;
  if (next === "shortlisted" && a.status !== "submitted") return false;
  a.status = next;
  if (next === "shortlisted") a.shortlistedAt = new Date().toISOString();
  else a.decidedAt = new Date().toISOString();
  if (next === "declined") a.declineReason = reason;
  if (next === "accepted") {
    a.agreementId = storyIds.agreement;
    a.email = isStudent(a) ? personas.student.email : "bima.santoso@student.demo.ac.id";
  }
  return true;
}

export const handlers: HttpHandler[] = [
  http.get(apiPath("/needs"), async ({ request }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const types = (url.searchParams.get("type") ?? "").split(",").filter(Boolean);
    const shown =
      state === "empty"
        ? []
        : needs.filter(
            (n) =>
              (!types.length || types.includes(n.type)) &&
              (!q || `${n.title} ${project.title}`.toLowerCase().includes(q)),
          );
    const data = shown.map((need) => ({
      need,
      project,
      owner,
      matchPercent: matchOf[need.id],
      myApplication: mine(need.id),
    }));
    return HttpResponse.json({
      data,
      meta: { page: 1, pageSize: 10, total: data.length, projectCount: data.length ? 1 : 0 },
    });
  }),
  http.get(apiPath("/student/projects/:slug"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    if (params.slug !== project.slug) return notFound();
    return HttpResponse.json({
      data: {
        ...project,
        abstract:
          "We map how students travel to campus across Greater Jakarta, using a travel survey, GPS logs and interviews, to inform shuttle routes and class scheduling.",
        status: "open",
        faculty: "Faculty of Computing",
        campus: personas.owner.campus,
        program: "Information Systems",
        startDate: "2026-12-01",
        endDate: "2027-01-26",
        owner,
        needs: needs.map((n) => ({ ...n, matchPercent: matchOf[n.id], myApplication: mine(n.id) })),
        summary: {
          assistantSlots: 2,
          informantsOpen: 14,
          informantsTarget: 20,
          resourcesOffered: 0,
          resourcesNeeded: 0,
        },
      },
    });
  }),
  http.post(apiPath("/needs/:needId/applications"), async ({ params, request }) => {
    const need = needs.find((n) => n.id === params.needId && n.type === "assistant");
    if (!need) return notFound();
    if (mine(need.id)) return apiError(409, "already_applied", "You already applied to this need.");
    const body = (await request.json()) as Schemas["ApplicationInput"];
    if (body.motivation.trim().length < 30)
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        motivation: "Write 30 to 500 characters.",
      });
    const created: Application = {
      ...applicant(
        crypto.randomUUID(),
        nadia,
        matchOf[need.id] ?? 0,
        "submitted",
        body.motivation,
        new Date().toISOString(),
      ),
      hoursPerWeek: body.hoursPerWeek,
      availableFrom: body.availableFrom,
      preferredDays: body.preferredDays,
    };
    applications.push(created);
    return HttpResponse.json({ data: toStudent(created) }, { status: 201 });
  }),
  http.get(apiPath("/student/applications"), async ({ request }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const tab = new URL(request.url).searchParams.get("tab") ?? "all";
    const all = state === "empty" ? [] : applications.filter(isStudent).map(toStudent);
    const group = (a: Schemas["StudentApplication"]) =>
      a.canWithdraw || a.status === "accepted" ? "active" : "closed";
    return HttpResponse.json({
      data: tab === "all" ? all : all.filter((a) => group(a) === tab),
      meta: {
        counts: {
          all: all.length,
          active: all.filter((a) => group(a) === "active").length,
          closed: all.filter((a) => group(a) === "closed").length,
        },
      },
    });
  }),
  http.post(apiPath("/student/applications/:id/withdraw"), ({ params }) => {
    const a = find(params.id);
    if (!a || !isStudent(a)) return notFound();
    if (a.status !== "submitted" && a.status !== "shortlisted")
      return apiError(409, "invalid_transition", "This application can no longer change.");
    a.status = "withdrawn";
    a.decidedAt = new Date().toISOString();
    return HttpResponse.json({ data: toStudent(a) });
  }),
  http.get(apiPath("/owner/needs/:needId/applications"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const list =
      state === "empty"
        ? []
        : applications.filter((a) => a.needId === params.needId && a.status !== "withdrawn");
    return HttpResponse.json({
      data: list
        .sort((a, b) => b.matchPercent - a.matchPercent)
        .map(({ id, student, matchPercent, status, motivationExcerpt, submittedAt }) => ({
          id,
          student,
          matchPercent,
          status,
          motivationExcerpt,
          submittedAt,
        })),
    });
  }),
  http.get(apiPath("/owner/applications/:id"), ({ params }) => {
    const a = find(params.id);
    return a && a.status !== "withdrawn" ? HttpResponse.json({ data: a }) : notFound();
  }),
  http.post(apiPath("/owner/applications/:id/decision"), async ({ params, request }) => {
    const a = find(params.id);
    if (!a) return notFound();
    const { action, reason } = (await request.json()) as { action: string; reason?: string };
    if (!decide(a, action, reason))
      return apiError(409, "invalid_transition", "This application can no longer change.");
    return HttpResponse.json({ data: { application: a, agreementId: a.agreementId } });
  }),
  http.post(apiPath("/owner/applications/bulk-decision"), async ({ request }) => {
    const { ids, action, reason } = (await request.json()) as {
      ids: string[];
      action: string;
      reason?: string;
    };
    return HttpResponse.json({
      data: ids.map((id) => {
        const a = find(id);
        const ok = Boolean(a && decide(a, action, reason));
        return ok ? { id, ok } : { id, ok, errorCode: "invalid_transition" };
      }),
    });
  }),
];
