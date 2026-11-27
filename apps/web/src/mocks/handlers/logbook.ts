import { http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";
import { restoreMockPersona } from "../fixtures/persona";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";
import { fakeHash, owner, story, waitingFrom, weekOf } from "../fixtures/story";

restoreMockPersona();

type Entry = Schemas["Entry"];
type EntryVersion = Schemas["EntryVersion"];

function agreementOf(id: string) {
  return story.agreements.find((a) => a.id === id);
}

function termsOf(agreementId: string) {
  const agreement = agreementOf(agreementId);
  return agreement?.activeVersion ?? agreement?.versions.at(-1);
}

function setCurrent(entry: Entry, current: EntryVersion) {
  entry.current = current;
  entry.status = current.status;
  const others = (entry.versions ?? []).filter((v) => v.versionNo !== current.versionNo);
  entry.versions = [current, ...others];
  return entry;
}

function totals(entries: Entry[], agreementId: string): Schemas["LogbookTotals"] {
  const terms = termsOf(agreementId);
  const count = (status: Schemas["EntryStatus"]) =>
    entries.filter((e) => e.status === status).length;
  return {
    verifiedMinutes: entries
      .filter((e) => e.status === "verified")
      .reduce((sum, e) => sum + e.current.minutes, 0),
    verified: count("verified"),
    pending: count("pending"),
    returned: count("returned"),
    draft: count("draft"),
    agreedMinutesPerWeek: (terms?.hoursPerWeek ?? 0) * 60,
    roles: terms?.roles ?? [],
    startDate: terms?.startDate,
    weekCount: terms?.weekCount,
  };
}

function validate(input: Schemas["EntryInput"], agreementId: string) {
  const fields: Record<string, string> = {};
  const terms = termsOf(agreementId);
  if (!terms?.roles.some((r) => r.role === input.role)) {
    fields.role = "Choose a role from your agreement";
  }
  if (input.minutes < 30 || input.minutes > 2400 || input.minutes % 30 !== 0) {
    fields.hours = "Enter between 0.5 and 40 hours";
  }
  const length = input.description.trim().length;
  if (length < 10 || length > 600)
    fields.description = "Describe your work in 10 to 600 characters";
  return Object.keys(fields).length
    ? apiError(422, "validation_failed", "Check the highlighted fields.", fields)
    : null;
}

function waitingDays(submittedAt?: string) {
  if (!submittedAt) return 0;
  return Math.max(0, Math.floor((Date.parse(waitingFrom) - Date.parse(submittedAt)) / 86_400_000));
}

function queueItem(entry: Entry): Schemas["QueueItem"] {
  const agreement = agreementOf(entry.agreementId)!;
  const terms = termsOf(entry.agreementId);
  return {
    entry,
    student: agreement.student,
    project: { id: agreement.project.id, title: agreement.project.title },
    agreementRole: terms?.roles.find((r) => r.role === entry.current.role) ?? {
      role: entry.current.role,
      degree: "supporting",
    },
    agreedHoursPerWeek: terms?.hoursPerWeek,
    waitingDays: waitingDays(entry.current.submittedAt),
  };
}

const uploads = new Map<string, Schemas["FileMeta"]>();
const fileOf = (input: Schemas["EntryInput"], fallback?: Schemas["FileMeta"]) =>
  (input.fileId && uploads.get(input.fileId)) || fallback;
const now = () => new Date().toISOString();
const entryNotFound = () => apiError(404, "not_found", "We could not find this entry.");
const findEntry = (id: unknown) => story.entries.find((e) => e.id === String(id));

export const handlers: HttpHandler[] = [
  http.get(apiPath("/student/agreements/:id/entries"), async ({ params }) => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const id = String(params.id);
    const entries =
      state === "empty"
        ? []
        : story.entries.filter((e) => e.agreementId === id).sort((a, b) => b.weekNo - a.weekNo);
    return HttpResponse.json({ data: entries, meta: totals(entries, id) });
  }),
  http.post(apiPath("/student/agreements/:id/entries"), async ({ params, request }) => {
    const agreementId = String(params.id);
    const terms = termsOf(agreementId);
    if (!terms) return apiError(404, "not_found", "We could not find this agreement.");
    const input = (await request.json()) as Schemas["EntryInput"];
    const invalid = validate(input, agreementId);
    if (invalid) return invalid;
    const days = (Date.parse(input.workDate) - Date.parse(terms.startDate)) / 86_400_000;
    const weekNo = Math.floor(days / 7) + 1;
    if (weekNo < 1 || weekNo > terms.weekCount) {
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        workDate: "Choose a date inside your agreement period",
      });
    }
    const existing = story.entries.find(
      (e) => e.agreementId === agreementId && e.weekNo === weekNo,
    );
    if (existing) {
      return apiError(409, "entry_exists_for_week", `Week ${weekNo} already has an entry.`);
    }
    const created = now();
    const current: EntryVersion = {
      versionNo: 1,
      status: input.submit ? "pending" : "draft",
      workDate: input.workDate,
      minutes: input.minutes,
      role: input.role,
      description: input.description,
      evidenceUrl: input.evidenceUrl,
      file: fileOf(input),
      submittedAt: input.submit ? created : undefined,
      createdAt: created,
    };
    const entry: Entry = {
      id: crypto.randomUUID(),
      code: `PH-REC-${String(story.entries.length + 1).padStart(4, "0")}`,
      agreementId,
      weekNo,
      ...weekOf(terms.startDate, weekNo),
      status: current.status,
      current,
      versions: [current],
    };
    story.entries.push(entry);
    return HttpResponse.json({ data: entry }, { status: 201 });
  }),
  http.patch(apiPath("/student/entries/:id"), async ({ params, request }) => {
    const entry = findEntry(params.id);
    if (!entry) return entryNotFound();
    const input = (await request.json()) as Schemas["EntryInput"];
    const invalid = validate(input, entry.agreementId);
    if (invalid) return invalid;
    const fields = {
      workDate: input.workDate,
      minutes: input.minutes,
      role: input.role,
      description: input.description,
      evidenceUrl: input.evidenceUrl,
      file: fileOf(input, entry.current.file),
    };
    if (entry.status === "draft" || entry.status === "returned") {
      return HttpResponse.json({ data: setCurrent(entry, { ...entry.current, ...fields }) });
    }
    if (entry.status === "verified") {
      return HttpResponse.json({
        data: setCurrent(entry, {
          ...fields,
          versionNo: entry.current.versionNo + 1,
          status: "pending",
          submittedAt: now(),
          createdAt: now(),
        }),
      });
    }
    return apiError(409, "entry_not_editable", "This entry is waiting for verification.");
  }),
  http.delete(apiPath("/student/entries/:id"), ({ params }) => {
    const entry = findEntry(params.id);
    if (!entry) return entryNotFound();
    if (entry.status !== "draft")
      return apiError(409, "entry_not_editable", "Only drafts can be deleted.");
    story.entries.splice(story.entries.indexOf(entry), 1);
    return new HttpResponse(null, { status: 204 });
  }),
  http.post(apiPath("/student/entries/:id/submit"), ({ params }) => {
    const entry = findEntry(params.id);
    if (!entry) return entryNotFound();
    if (entry.status !== "draft" && entry.status !== "returned") {
      return apiError(409, "entry_not_editable", "This entry was already submitted.");
    }
    return HttpResponse.json({
      data: setCurrent(entry, { ...entry.current, status: "pending", submittedAt: now() }),
    });
  }),
  http.get(apiPath("/entries/:id"), ({ params }) => {
    const entry = findEntry(params.id);
    return entry ? HttpResponse.json({ data: entry }) : entryNotFound();
  }),
  http.get(apiPath("/owner/verify-queue"), async () => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    const pending =
      state === "empty"
        ? []
        : story.entries
            .filter((e) => e.status === "pending")
            .sort((a, b) =>
              (a.current.submittedAt ?? "").localeCompare(b.current.submittedAt ?? ""),
            );
    return HttpResponse.json({
      data: pending.map(queueItem),
      meta: { pending: pending.length, ...story.queueCounts },
    });
  }),
  http.post(apiPath("/owner/entries/:id/verify"), ({ params }) => {
    const entry = findEntry(params.id);
    if (!entry) return entryNotFound();
    if (entry.status !== "pending")
      return apiError(409, "entry_not_pending", "This entry is not pending.");
    story.queueCounts.verified += 1;
    return HttpResponse.json({
      data: setCurrent(entry, {
        ...entry.current,
        status: "verified",
        verifiedBy: owner,
        verifiedAt: now(),
        contentHash: fakeHash(`${entry.id}:${entry.current.versionNo}`),
      }),
    });
  }),
  http.post(apiPath("/owner/entries/:id/return"), async ({ params, request }) => {
    const entry = findEntry(params.id);
    if (!entry) return entryNotFound();
    const { note } = (await request.json()) as { note: string };
    if (!note || note.trim().length < 3 || note.length > 500) {
      return apiError(422, "validation_failed", "Check the highlighted fields.", {
        note: "Write a note between 3 and 500 characters.",
      });
    }
    if (entry.status !== "pending")
      return apiError(409, "entry_not_pending", "This entry is not pending.");
    story.queueCounts.returned += 1;
    return HttpResponse.json({
      data: setCurrent(entry, {
        ...entry.current,
        status: "returned",
        returnNote: note,
        returnedAt: now(),
      }),
    });
  }),
  http.get(apiPath("/files/:id"), ({ params }) => {
    const file = story.entries.map((e) => e.current.file).find((f) => f?.id === params.id);
    if (!file) return apiError(404, "not_found", "We could not find this file.");
    return new HttpResponse(`Mock file: ${file.name}`, {
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }),
  http.post(apiPath("/files"), async ({ request }) => {
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return apiError(422, "validation_failed", "Choose a file.", { file: "Choose a file." });
    }
    if (file.size > 10 * 1024 * 1024) {
      return apiError(413, "file_too_large", "Choose a file up to 10 MB.", {
        file: "Choose a file up to 10 MB.",
      });
    }
    const meta: Schemas["FileMeta"] = {
      id: crypto.randomUUID(),
      name: file.name,
      sizeBytes: file.size,
      mime: file.type || "application/octet-stream",
    };
    uploads.set(meta.id, meta);
    return HttpResponse.json({ data: meta }, { status: 201 });
  }),
];
