import { delay, http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";
import { personas } from "../fixtures";

type Project = Schemas["Project"];
type Need = Schemas["Need"];

const api = (path: string) => `*/api/v1${path}`;
const owner = {
  id: personas.owner.id,
  name: personas.owner.name,
  initials: personas.owner.initials,
  title: personas.owner.title,
};
const commutingId = "019a0000-0000-7000-8001-000000000101";

function need(
  projectId: string,
  id: string,
  fields: Partial<Need> & Pick<Need, "type" | "title">,
): Need {
  return {
    id,
    projectId,
    status: "open",
    filledSlots: 0,
    createdAt: "2026-11-25T02:00:00Z",
    ...fields,
    source: fields.source ?? "form",
  };
}

function seedProjects(): Project[] {
  return [
    {
      id: commutingId,
      slug: "mapping-student-commuting-patterns-in-greater-jakarta-7f3k",
      title: "Mapping student commuting patterns in Greater Jakarta",
      abstract:
        "We map how students travel to campus across Greater Jakarta, using a travel survey, GPS logs and interviews, to inform shuttle routes and class scheduling.",
      status: "open",
      faculty: "Faculty of Computing",
      program: "Information Systems",
      startDate: "2026-11-25",
      endDate: "2027-02-09",
      needCount: 3,
      applicantCount: 2,
      updatedAt: "2026-11-25T02:00:00Z",
      publishedAt: "2026-11-25T02:00:00Z",
      owner,
      needs: [
        need(commutingId, "019a0000-0000-7000-8001-000000000201", {
          type: "assistant",
          title: "Research assistant, data collection",
          description:
            "Run the travel survey, organise GPS logger handovers and keep the dataset clean.",
          creditRoles: ["investigation", "data_curation", "visualization"],
          skills: ["Survey design", "Python basics", "Google Sheets"],
          hoursPerWeek: 8,
          durationWeeks: 8,
          slots: 2,
          workMode: "both",
          applyBy: "2026-12-30",
          recognition: {
            acknowledgement: true,
            certificate: false,
            coauthorCondition: "if the data chapter is published",
            text: "Named in acknowledgements, co-author if the data chapter is published.",
          },
        }),
        need(commutingId, "019a0000-0000-7000-8001-000000000202", {
          type: "informant",
          title: "Commuting students",
          description: "Students who travel more than 45 minutes to campus.",
          informantTarget: 20,
          sessionMinutes: 30,
          informantMode: "both",
          informantConsented: 0,
        }),
        need(commutingId, "019a0000-0000-7000-8001-000000000203", {
          type: "resources",
          title: "GPS loggers",
          description: "Battery-powered GPS loggers lent for two weeks.",
          resourceItem: "GPS logger",
          resourceQtyNeeded: 2,
          resourceQtyOffered: 0,
        }),
      ],
    },
    {
      id: "019a0000-0000-7000-8001-000000000103",
      slug: "wayfinding-for-first-year-students-p4q9",
      title: "Wayfinding for first-year students",
      abstract: "How first-year students find rooms in their first month.",
      status: "draft",
      faculty: "Faculty of Computing",
      program: "Information Systems",
      needCount: 0,
      applicantCount: 0,
      updatedAt: "2026-11-20T02:00:00Z",
      publishedAt: null,
      owner,
      needs: [],
    },
  ];
}

let projects = seedProjects();

function mockState() {
  if (typeof window === "undefined") return null;
  return new URLSearchParams(window.location.search).get("state");
}

async function stateResponse() {
  const state = mockState();
  if (state === "loading") await delay("infinite");
  if (state === "error")
    return HttpResponse.json(
      {
        error: { code: "internal", message: "Something went wrong. Try again.", requestId: "mock" },
      },
      { status: 503 },
    );
  return null;
}

function notFound() {
  return HttpResponse.json(
    { error: { code: "not_found", message: "We could not find that.", requestId: "mock" } },
    { status: 404 },
  );
}

function summary(p: Project): Schemas["ProjectSummary"] {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    status: p.status,
    startDate: p.startDate,
    endDate: p.endDate,
    needCount: p.needs.length,
    applicantCount: p.applicantCount,
    updatedAt: p.updatedAt,
  };
}

function slugify(title: string) {
  return `${title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60)}-m0ck`;
}

function toPublic(p: Project): Schemas["PublicProject"] {
  const of = (type: string) => p.needs.filter((n) => n.type === type);
  return {
    ...p,
    campus: personas.owner.campus,
    summary: {
      assistantSlots: of("assistant").reduce((t, n) => t + (n.slots ?? 0) - n.filledSlots, 0),
      informantsOpen: of("informant").reduce(
        (t, n) => t + (n.informantTarget ?? 0) - (n.informantConsented ?? 0),
        0,
      ),
      informantsTarget: of("informant").reduce((t, n) => t + (n.informantTarget ?? 0), 0),
      resourcesOffered: of("resources").reduce((t, n) => t + (n.resourceQtyOffered ?? 0), 0),
      resourcesNeeded: of("resources").reduce((t, n) => t + (n.resourceQtyNeeded ?? 0), 0),
    },
  };
}

function validationError(fields: Record<string, string>) {
  return HttpResponse.json(
    {
      error: {
        code: "validation_failed",
        message: "Check the highlighted fields.",
        fields,
        requestId: "mock",
      },
    },
    { status: 422 },
  );
}

export const handlers: HttpHandler[] = [
  http.get(api("/auth/blocked"), () =>
    HttpResponse.json({
      data: {
        email: "nadia.putri@gmail.com",
        domain: "gmail.com",
        allowedDomains: ["student.demo.ac.id", "demo.ac.id"],
      },
    }),
  ),
  http.post(api("/me/onboarding"), async ({ request }) => {
    const body = (await request.json()) as Schemas["OnboardingInput"];
    const base = body.role === "owner" ? personas.owner : personas.student;
    return HttpResponse.json({
      data: {
        ...base,
        name: body.profile.name ?? base.name,
        capabilities: {
          student: body.role !== "owner",
          owner: body.role !== "student",
          admin: false,
        },
        lastView: body.role === "student" || body.role === "both" ? "student" : "owner",
        onboardedAt: new Date().toISOString(),
      },
    });
  }),
  http.get(api("/reference/programs"), () =>
    HttpResponse.json({
      data: ["Information Systems", "Computer Science", "Informatics Engineering"],
    }),
  ),
  http.get(api("/reference/skills"), () =>
    HttpResponse.json({
      data: ["Python", "Survey design", "Data cleaning", "Figma", "Google Sheets"],
    }),
  ),
  http.get(api("/owner/dashboard"), async () => {
    const state = await stateResponse();
    if (state) return state;
    const shown = mockState() === "empty" ? [] : projects;
    const openNeeds = shown.filter((p) => p.status === "open").flatMap((p) => p.needs);
    return HttpResponse.json({
      data: {
        greetingName: "Dr. Kartika",
        today: "2026-11-26",
        counters: {
          openNeeds: openNeeds.length,
          openNeedsProjects: shown.filter((p) => p.status === "open").length,
          applicants: shown.length ? 2 : 0,
          applicantsAssistant: shown.length ? 2 : 0,
          applicantsInformant: 0,
          logsToVerify: shown.length ? 3 : 0,
          oldestWaitingDays: shown.length ? 3 : undefined,
          agreementsAwaiting: shown.length ? 1 : 0,
        },
        todo: shown.length
          ? [
              { kind: "verify_logs", title: "Verify 3 log entries", link: "/owner/verify" },
              {
                kind: "review_applicants",
                title: "Review 2 new applicants",
                link: "/owner/applicants",
              },
            ]
          : [],
        projects: shown.map(summary),
      },
    });
  }),
  http.get(api("/owner/projects"), async () => {
    const state = await stateResponse();
    if (state) return state;
    const shown = mockState() === "empty" ? [] : projects.map(summary);
    return HttpResponse.json({
      data: shown,
      meta: { page: 1, pageSize: 100, total: shown.length },
    });
  }),
  http.post(api("/owner/projects"), async ({ request }) => {
    const body = (await request.json()) as Schemas["ProjectInput"];
    if (!body.title || body.title.trim().length < 5)
      return validationError({ title: "Enter a title between 5 and 140 characters." });
    const project: Project = {
      id: crypto.randomUUID(),
      slug: slugify(body.title),
      title: body.title,
      abstract: body.abstract ?? "",
      faculty: body.faculty,
      program: body.program,
      startDate: body.startDate,
      endDate: body.endDate,
      status: "draft",
      needCount: 0,
      applicantCount: 0,
      updatedAt: new Date().toISOString(),
      publishedAt: null,
      owner,
      needs: [],
    };
    projects = [project, ...projects];
    return HttpResponse.json({ data: project }, { status: 201 });
  }),
  http.get(api("/owner/projects/:projectId"), async ({ params }) => {
    const state = await stateResponse();
    if (state) return state;
    const project = projects.find((p) => p.id === params.projectId);
    return project ? HttpResponse.json({ data: project }) : notFound();
  }),
  http.patch(api("/owner/projects/:projectId"), async ({ params, request }) => {
    const project = projects.find((p) => p.id === params.projectId);
    if (!project) return notFound();
    Object.assign(project, (await request.json()) as Schemas["ProjectInput"], {
      updatedAt: new Date().toISOString(),
    });
    return HttpResponse.json({ data: project });
  }),
  http.post(api("/owner/projects/:projectId/publish"), ({ params }) => {
    const project = projects.find((p) => p.id === params.projectId);
    if (!project) return notFound();
    if (project.needs.length === 0)
      return HttpResponse.json(
        {
          error: {
            code: "project_has_no_needs",
            message: "Add at least one need before you publish.",
            requestId: "mock",
          },
        },
        { status: 422 },
      );
    project.status = "open";
    project.publishedAt = new Date().toISOString();
    project.needs.forEach((n) => (n.status = "open"));
    return HttpResponse.json({ data: project });
  }),
  http.post(api("/owner/projects/:projectId/needs"), async ({ params, request }) => {
    const project = projects.find((p) => p.id === params.projectId);
    if (!project) return notFound();
    const body = (await request.json()) as Schemas["NeedInput"];
    const created = need(project.id, crypto.randomUUID(), {
      ...body,
      status: project.status === "draft" ? "draft" : "open",
      recognition: body.recognition && { ...body.recognition, text: "Named in acknowledgements." },
    });
    project.needs.push(created);
    return HttpResponse.json({ data: created }, { status: 201 });
  }),
  http.patch(api("/owner/needs/:needId"), async ({ params, request }) => {
    const found = projects.flatMap((p) => p.needs).find((n) => n.id === params.needId);
    if (!found) return notFound();
    Object.assign(found, (await request.json()) as Schemas["NeedInput"]);
    return HttpResponse.json({ data: found });
  }),
  http.get(api("/public/projects/:slug"), ({ params }) => {
    const project = projects.find((p) => p.slug === params.slug && p.status !== "draft");
    return project ? HttpResponse.json({ data: toPublic(project) }) : notFound();
  }),
];
