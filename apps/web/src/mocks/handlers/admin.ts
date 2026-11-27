import { http, HttpResponse } from "msw";
import type { Schemas } from "@/lib/api/types";
import { personas } from "../fixtures";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";

const domains: Schemas["CampusDomain"][] = [
  {
    domain: "demo.ac.id",
    audience: "staff",
    addedBy: "Yusuf Hakim",
    userCount: 14,
    createdAt: "2026-08-01T03:00:00Z",
  },
  {
    domain: "student.demo.ac.id",
    audience: "students",
    addedBy: "Yusuf Hakim",
    userCount: 186,
    createdAt: "2026-08-01T03:00:00Z",
  },
];

const blocked = [
  { domain: "gmail.com", attempts: 3, lastAttemptOn: "2026-11-25" },
  { domain: "alumni.demo.ac.id", attempts: 1, lastAttemptOn: "2026-11-21" },
];

const audit: Schemas["AuditEvent"][] = [
  {
    id: 7,
    at: "2026-11-03T02:31:00Z",
    actorLabel: "Nadia Putri",
    action: "edited",
    subjectType: "entry",
    subjectId: "e6",
    subjectLabel: "PH-REC-0006 Nadia Putri, week 6",
    hash: "71be00000000000000000000000000000000000000000000000000000000d94",
  },
  {
    id: 6,
    at: "2026-10-28T09:42:00Z",
    actorLabel: "Nadia Putri",
    action: "signed",
    subjectType: "portfolio",
    subjectId: "nadia-putri-7f3k9q",
    subjectLabel: "Nadia Putri portfolio",
    hash: "a3f90000000000000000000000000000000000000000000000000000000c21e",
  },
  {
    id: 5,
    at: "2026-10-21T07:20:00Z",
    actorLabel: "Dr. Rina Kartika",
    action: "returned",
    subjectType: "entry",
    subjectId: "e7",
    subjectLabel: "PH-REC-0007 Nadia Putri, week 7",
  },
  {
    id: 4,
    at: "2026-10-14T01:12:00Z",
    actorLabel: "Dr. Rina Kartika",
    action: "verified",
    subjectType: "entry",
    subjectId: "e6",
    subjectLabel: "PH-REC-0006 Nadia Putri, week 6",
    hash: "0b4e0000000000000000000000000000000000000000000000000000007c13",
  },
  {
    id: 3,
    at: "2026-10-07T03:03:00Z",
    actorLabel: "Dr. Rina Kartika",
    action: "verified",
    subjectType: "entry",
    subjectId: "e5",
    subjectLabel: "PH-REC-0005 Nadia Putri, week 5",
    hash: "e6a200000000000000000000000000000000000000000000000000000019bd",
  },
  {
    id: 2,
    at: "2026-09-01T02:00:00Z",
    actorLabel: "Nadia Putri",
    action: "approved",
    subjectType: "agreement",
    subjectId: "a12",
    subjectLabel: "PH-AGR-0012 v2",
    hash: "c8f10000000000000000000000000000000000000000000000000000002e05",
  },
  {
    id: 1,
    at: "2026-08-15T02:00:00Z",
    actorLabel: "Yusuf Hakim",
    action: "sign_in",
    subjectType: "user",
    subjectId: "u3",
    subjectLabel: "Yusuf Hakim",
  },
];

function users(): Schemas["AdminUser"][] {
  return Object.values(personas).map((p) => ({
    id: p.id,
    name: p.name,
    email: p.email,
    capabilities: p.capabilities,
    deletionRequested: false,
    createdAt: p.onboardedAt!,
  }));
}

function page<T>(items: T[], url: URL) {
  const n = Math.max(1, Number(url.searchParams.get("page")) || 1);
  const size = Math.max(1, Number(url.searchParams.get("pageSize")) || 20);
  return HttpResponse.json({
    data: items.slice((n - 1) * size, n * size),
    meta: { page: n, pageSize: size, total: items.length },
  });
}

export const handlers = [
  http.get(apiPath("/admin/domains"), async () => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    return HttpResponse.json({ data: state === "empty" ? [] : domains });
  }),
  http.post(apiPath("/admin/domains"), async ({ request }) => {
    const body = (await request.json()) as { domain: string; audience: "students" | "staff" };
    const domain = body.domain.trim().toLowerCase();
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain))
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        domain: "Enter a domain like student.university.ac.id.",
      });
    if (domains.some((d) => d.domain === domain))
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        domain: "This domain is already on the list.",
      });
    const added = {
      domain,
      audience: body.audience,
      addedBy: "Yusuf Hakim",
      userCount: 0,
      createdAt: new Date().toISOString(),
    };
    domains.push(added);
    domains.sort((a, b) => a.domain.localeCompare(b.domain));
    return HttpResponse.json({ data: added }, { status: 201 });
  }),
  http.delete(apiPath("/admin/domains/:domain"), async ({ params, request }) => {
    const { confirm } = (await request.json()) as { confirm: string };
    if (confirm !== params.domain)
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        confirm: "The domain does not match yet.",
      });
    const i = domains.findIndex((d) => d.domain === params.domain);
    if (i < 0) return apiError(404, "not_found", "We could not find that.");
    domains.splice(i, 1);
    return new HttpResponse(null, { status: 204 });
  }),
  http.get(apiPath("/admin/blocked-signins"), () => HttpResponse.json({ data: blocked })),
  http.get(apiPath("/admin/users"), ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    return page(
      users().filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.includes(q)),
      url,
    );
  }),
  http.get(apiPath("/admin/audit"), async ({ request }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const url = new URL(request.url);
    const actions = (url.searchParams.get("action") ?? "").split(",").filter(Boolean);
    const q = (url.searchParams.get("q") ?? "").toLowerCase();
    const rows = audit.filter(
      (e) =>
        state !== "empty" &&
        (!actions.length || actions.includes(e.action)) &&
        (!q || e.subjectLabel.toLowerCase().includes(q) || (e.hash ?? "").startsWith(q)),
    );
    return page(rows, url);
  }),
];
