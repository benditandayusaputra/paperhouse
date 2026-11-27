import { http, HttpResponse, type HttpHandler } from "msw";
import { degreeLabels, roleLabel } from "@/components/domain/credit";
import type { Schemas } from "@/lib/api/types";
import { formatDateRange, formatWeeklyHours } from "@/lib/format";
import { weekCount } from "@/features/agreements/schema";
import { restoreMockPersona } from "../fixtures/persona";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";
import { fakeHash, recognitionText, story, weekOf } from "../fixtures/story";

restoreMockPersona();

type Agreement = Schemas["Agreement"];
type AgreementVersion = Schemas["AgreementVersion"];

function find(id: string) {
  return story.agreements.find((a) => a.id === id);
}

function rolesText(version: AgreementVersion) {
  return version.roles.map((r) => `${roleLabel(r.role)} (${degreeLabels[r.degree]})`).join(", ");
}

export function agreementChanges(
  before: AgreementVersion | undefined,
  after: AgreementVersion,
): Schemas["AgreementChange"][] {
  if (!before) return [];
  const changes: Schemas["AgreementChange"][] = [];
  if (before.hoursPerWeek !== after.hoursPerWeek) {
    changes.push({
      field: "hoursPerWeek",
      label: "Weekly hours",
      before: formatWeeklyHours(before.hoursPerWeek),
      after: formatWeeklyHours(after.hoursPerWeek),
    });
  }
  if (before.startDate !== after.startDate || before.endDate !== after.endDate) {
    changes.push({
      field: before.startDate !== after.startDate ? "startDate" : "endDate",
      label: "Period",
      before: formatDateRange(before.startDate, before.endDate),
      after: formatDateRange(after.startDate, after.endDate),
    });
  }
  if (rolesText(before) !== rolesText(after)) {
    changes.push({
      field: "roles",
      label: "Roles",
      before: rolesText(before),
      after: rolesText(after),
    });
  }
  if (before.recognition.text !== after.recognition.text) {
    changes.push({
      field: "recognition",
      label: "Recognition",
      before: before.recognition.text ?? "",
      after: after.recognition.text ?? "",
    });
  }
  return changes;
}

function refresh(agreement: Agreement) {
  const [latest, previous] = agreement.versions;
  agreement.latestChanges = agreementChanges(previous, latest);
  const active = agreement.versions.find((v) => v.status === "approved");
  agreement.activeVersion = active;
  agreement.activeVersionNo = active?.versionNo ?? null;
  agreement.pendingVersionNo =
    latest.status === "approved" || latest.status === "superseded" ? null : latest.versionNo;
  agreement.status = active
    ? "active"
    : latest.status === "sent"
      ? "awaiting_student"
      : latest.status === "change_requested"
        ? "change_requested"
        : "draft";
  agreement.weekCount = active?.weekCount;
  agreement.weekNo = active ? currentWeek(active) : undefined;
  agreement.firstLogDue = active ? weekOf(active.startDate, 1).dueDate : undefined;
  return agreement;
}

function currentWeek(version: AgreementVersion) {
  const days = Math.floor((Date.now() - Date.parse(version.startDate)) / 86_400_000);
  return days < 0 ? undefined : Math.min(Math.floor(days / 7) + 1, version.weekCount);
}

function summary(agreement: Agreement): Schemas["AgreementSummary"] {
  const { versions, latestChanges, firstLogDue, ...rest } = refresh(agreement);
  void versions;
  void latestChanges;
  void firstLogDue;
  return rest;
}

async function latestFor(
  agreement: Agreement,
  request: Request,
  status: AgreementVersion["status"],
) {
  const { version } = (await request.clone().json()) as { version: number };
  const [latest] = agreement.versions;
  if (version !== latest.versionNo) {
    return apiError(
      409,
      "version_conflict",
      "This version is no longer the latest. Reload to see the current one.",
    );
  }
  if (latest.status !== status) {
    return apiError(409, "invalid_transition", "This action is not possible right now.");
  }
  return latest;
}

const ok = (agreement: Agreement) => HttpResponse.json({ data: refresh(agreement) });
const notFound = () => apiError(404, "not_found", "We could not find this agreement.");

export const handlers: HttpHandler[] = [
  http.get(apiPath("/agreements"), async ({ request }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const as = new URL(request.url).searchParams.get("as");
    const onListPage =
      typeof window !== "undefined" && window.location.pathname.endsWith("/agreements");
    const list = state === "empty" && onListPage ? [] : story.agreements;
    const visible = as === "student" ? list.filter((a) => a.student.name === "Nadia Putri") : list;
    return HttpResponse.json({ data: visible.map(summary) });
  }),
  http.get(apiPath("/agreements/:id"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const agreement = find(String(params.id));
    return agreement ? ok(agreement) : notFound();
  }),
  http.put(apiPath("/owner/agreements/:id/draft"), async ({ params, request }) => {
    const agreement = find(String(params.id));
    if (!agreement) return notFound();
    const input = (await request.json()) as Schemas["AgreementDraftInput"];
    const roles = new Set(input.roles.map((r) => r.role));
    if (roles.size !== input.roles.length) {
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        roles: "Each role can appear once.",
      });
    }
    const [latest] = agreement.versions;
    const fields = {
      roles: input.roles,
      hoursPerWeek: input.hoursPerWeek,
      startDate: input.startDate,
      endDate: input.endDate,
      weekCount: weekCount(input.startDate, input.endDate),
      recognition: { ...input.recognition, text: recognitionText(input.recognition) },
    };
    if (latest.status === "draft") Object.assign(latest, fields);
    else if (latest.status === "change_requested" || latest.status === "approved") {
      agreement.versions.unshift({
        ...fields,
        versionNo: latest.versionNo + 1,
        status: "draft",
        createdAt: new Date().toISOString(),
      });
    } else {
      return apiError(
        409,
        "invalid_transition",
        "The student is reviewing this version. Wait for their answer before editing.",
      );
    }
    return ok(agreement);
  }),
  http.post(apiPath("/owner/agreements/:id/send"), async ({ params, request }) => {
    const agreement = find(String(params.id));
    if (!agreement) return notFound();
    const latest = await latestFor(agreement, request, "draft");
    if (latest instanceof Response) return latest;
    latest.status = "sent";
    latest.sentAt = "2026-08-31T02:00:00Z";
    latest.ownerApprovedAt = latest.sentAt;
    return ok(agreement);
  }),
  http.post(apiPath("/student/agreements/:id/approve"), async ({ params, request }) => {
    const agreement = find(String(params.id));
    if (!agreement) return notFound();
    const latest = await latestFor(agreement, request, "sent");
    if (latest instanceof Response) return latest;
    for (const v of agreement.versions) if (v.status === "approved") v.status = "superseded";
    latest.status = "approved";
    latest.studentApprovedAt = "2026-09-01T02:00:00Z";
    latest.signedAt = latest.studentApprovedAt;
    latest.contentHash = fakeHash(`${agreement.id}:${latest.versionNo}`);
    return ok(agreement);
  }),
  http.post(apiPath("/student/agreements/:id/request-change"), async ({ params, request }) => {
    const agreement = find(String(params.id));
    if (!agreement) return notFound();
    const latest = await latestFor(agreement, request, "sent");
    if (latest instanceof Response) return latest;
    const { note } = (await request.json()) as { note: string };
    const length = note?.trim().length ?? 0;
    if (length < 10 || length > 500) {
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        note: "Write 10 to 500 characters.",
      });
    }
    latest.status = "change_requested";
    latest.changeNote = note;
    latest.changeRequestedAt = new Date().toISOString();
    return ok(agreement);
  }),
];
