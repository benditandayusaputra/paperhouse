import { http, HttpResponse, type HttpHandler } from "msw";
import type { Schemas } from "@/lib/api/types";
import { formatDate } from "@/lib/format";
import { personas } from "../fixtures";
import { restoreMockPersona } from "../fixtures/persona";
import { apiError, apiPath, viewStateResponse } from "../fixtures/respond";
import {
  changedHash,
  fakeHash,
  keys,
  signedAt as storySignedAt,
  storyIds,
  story,
} from "../fixtures/story";

restoreMockPersona();

type PublicPortfolio = Schemas["PublicPortfolio"];
type VerifyResult = Schemas["VerifyResult"];

function nadiaAgreement() {
  return story.agreements.find((a) => a.id === storyIds.agreement)!;
}

function nadiaEntries() {
  return story.entries.filter((e) => e.agreementId === storyIds.agreement);
}

function terms() {
  const agreement = nadiaAgreement();
  return agreement.activeVersion ?? agreement.versions[0];
}

function buildPortfolio(
  slug: string,
  ids: string[],
  status: PublicPortfolio["status"],
  minutesFor: (weekNo: number, minutes: number) => number = (_, m) => m,
): PublicPortfolio {
  const student = personas.student;
  const base = {
    slug,
    status,
    student: {
      name: student.name,
      initials: student.initials,
      program: student.program,
      semester: student.semester,
      faculty: student.faculty,
      campus: student.campus,
    },
    verifyUrl: `/verify/${slug}`,
  };
  if (status === "revoked") {
    return { ...base, totals: { projects: 0, minutes: 0, roles: 0, entries: 0 }, projects: [] };
  }
  const agreement = nadiaAgreement();
  const version = terms();
  const entries = nadiaEntries()
    .filter((e) => ids.includes(e.id))
    .sort((a, b) => a.weekNo - b.weekNo)
    .map((e) => ({
      code: e.code,
      weekNo: e.weekNo,
      weekStart: e.weekStart,
      weekEnd: e.weekEnd,
      minutes: minutesFor(e.weekNo, e.current.minutes),
      role: e.current.role,
      description: e.current.description,
    }));
  const minutes = entries.reduce((sum, e) => sum + e.minutes, 0);
  const signature = story.portfolio.signature;
  return {
    ...base,
    totals: {
      projects: entries.length ? 1 : 0,
      minutes,
      roles: version.roles.length,
      entries: entries.length,
    },
    signature: signature && { ...signature, signedAt: signature.signedAt ?? storySignedAt },
    projects: entries.length
      ? [
          {
            title: agreement.project.title,
            startDate: version.startDate,
            endDate: version.endDate,
            owner: agreement.owner,
            agreement: {
              code: agreement.code,
              version: version.versionNo,
              hoursPerWeek: version.hoursPerWeek,
              roles: version.roles,
              recognition: version.recognition.text,
            },
            entries,
          },
        ]
      : [],
  };
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((id) => b.includes(id));
}

function signatureStatus(): Schemas["PortfolioManager"]["signatureStatus"] {
  const { link, publicIds, signedIds } = story.portfolio;
  if (!link) return "never_signed";
  if (link.status === "revoked") return "revoked";
  return sameSet(publicIds, signedIds) ? "up_to_date" : "needs_resign";
}

function absolute(path: string) {
  return typeof window === "undefined" ? path : `${window.location.origin}${path}`;
}

function manager(): Schemas["PortfolioManager"] {
  const { link, signature, publicIds, signedIds } = story.portfolio;
  const covered = nadiaEntries().filter((e) => signedIds.includes(e.id));
  return {
    mode: "share",
    link: link && {
      ...link,
      url: absolute(`/p/${link.slug}`),
      verifyUrl: absolute(`/verify/${link.slug}`),
    },
    signatureStatus: signatureStatus(),
    lastSignature: signature,
    coverage: {
      entries: covered.length,
      minutes: covered.reduce((sum, e) => sum + e.current.minutes, 0),
    },
    entries: nadiaEntries()
      .sort((a, b) => a.weekNo - b.weekNo)
      .map((e) => ({
        entryId: e.id,
        code: e.code,
        projectTitle: nadiaAgreement().project.title,
        weekNo: e.weekNo,
        title: e.current.description.split("\n")[0],
        minutes: e.current.minutes,
        status: e.status,
        isPublic: publicIds.includes(e.id),
        selectable: e.status === "verified",
      })),
    preview: buildPortfolio(link?.slug ?? "preview", publicIds, "valid"),
  };
}

function randomSlugSuffix() {
  const alphabet = "23456789abcdefghjkmnpqrstuvwxyz";
  return Array.from(
    { length: 6 },
    () => alphabet[Math.floor(Math.random() * alphabet.length)],
  ).join("");
}

function qrSvg(seed: string) {
  const size = 25;
  const hash = fakeHash(seed) + fakeHash(`${seed}:b`) + fakeHash(`${seed}:c`);
  const finder = (x: number, y: number) =>
    [
      [0, 0],
      [size - 7, 0],
      [0, size - 7],
    ].some(([fx, fy]) => {
      const dx = x - fx;
      const dy = y - fy;
      if (dx < 0 || dy < 0 || dx > 6 || dy > 6) return false;
      return (
        dx === 0 || dy === 0 || dx === 6 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
      );
    });
  const nearFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > size - 9 && y < 8) || (x < 8 && y > size - 9);
  const cells: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const on = nearFinder(x, y)
        ? finder(x, y)
        : parseInt(hash[(y * size + x) % hash.length], 16) % 2 === 0;
      if (on) cells.push(`<rect x="${x + 4}" y="${y + 4}" width="1" height="1"/>`);
    }
  }
  const box = size + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${box} ${box}" shape-rendering="crispEdges"><rect width="${box}" height="${box}" fill="white"/><g fill="black">${cells.join("")}</g></svg>`;
}

const checksPassed: Schemas["VerifyCheck"][] = [
  {
    key: "signature",
    result: "pass",
    title: "Signature matches",
    detail: "Signed with both PaperHouse keys (Ed25519 and ML-DSA-65).",
  },
  {
    key: "unchanged",
    result: "pass",
    title: `Unchanged since ${formatDate(storySignedAt)}`,
    detail: "Every entry matches the signed snapshot.",
  },
  {
    key: "linkActive",
    result: "pass",
    title: "Link active",
    detail: "The student has not revoked this link.",
  },
];

function summaryOf(portfolio: PublicPortfolio): VerifyResult["summary"] {
  return {
    student: {
      name: portfolio.student.name,
      initials: portfolio.student.initials,
      program: portfolio.student.program,
      campus: portfolio.student.campus,
    },
    totals: {
      projects: portfolio.totals.projects,
      minutes: portfolio.totals.minutes,
      entries: portfolio.totals.entries,
    },
    projects: portfolio.projects.map((p) => ({
      title: p.title,
      roles: p.agreement.roles?.map((r) => r.role),
      verifiedBy: p.owner.name,
      startDate: p.startDate,
      endDate: p.endDate,
    })),
  };
}

function technical(slug: string, currentHash: string | null) {
  return {
    link: absolute(`/p/${slug}`),
    recordHash: story.portfolio.signature?.contentHash,
    currentHash,
    signedAt: story.portfolio.signature?.signedAt,
    keys,
  };
}

function revokedResult(slug: string, revokedAt: string): VerifyResult {
  return {
    status: "revoked",
    headline: "This link was revoked by the student",
    subline:
      "The student turned off this public link. It does not say anything about the work itself.",
    checks: [
      {
        key: "linkActive",
        result: "fail",
        title: "Link revoked",
        detail: `Revoked by the student on ${formatDate(revokedAt)}. The record is no longer shown.`,
      },
      {
        key: "signature",
        result: "skipped",
        title: "Signature not checked",
        detail: "There is nothing public to check while the link is revoked.",
      },
    ],
    revokedAt,
    advice:
      "Ask the student for a current portfolio link. If they share a new one, it will carry a new signature and QR code.",
    checkedAt: new Date().toISOString(),
    technical: technical(slug, null),
  };
}

function changedResult(slug: string): VerifyResult {
  const signed = formatDate(storySignedAt);
  return {
    status: "changed",
    headline: "This record changed after it was signed",
    subline: `One entry was edited after ${signed}, so the signature no longer matches. The highlighted field shows what changed.`,
    checks: [
      {
        key: "signature",
        result: "fail",
        title: "Signature does not match",
        detail: `The current record differs from the snapshot signed on ${signed}.`,
      },
      {
        key: "unchanged",
        result: "fail",
        title: "Changed after signing",
        detail: "1 field changed on 3 Nov 2026.",
      },
      checksPassed[2],
    ],
    diff: [
      {
        path: "projects[0].entries[5].minutes",
        context: "Mapping student commuting patterns in Greater Jakarta · Week 6 · 6 to 12 Oct",
        label: "Hours",
        before: "6 h",
        after: "9 h",
        changedAt: "2026-11-03T04:00:00Z",
      },
    ],
    advice:
      "Ask the student to re-sign their portfolio. The owner must verify the edited entry first, then the student re-signs. The link and QR code stay the same.",
    checkedAt: new Date().toISOString(),
    technical: technical(slug, changedHash),
  };
}

function tamperedResult(slug: string): VerifyResult {
  return {
    ...changedResult(slug),
    status: "invalid_signature",
    headline: "This record's signature does not match",
    subline: "The stored snapshot does not match its signature. Do not rely on this record.",
    checks: [
      {
        key: "signature",
        result: "fail",
        title: "Signature does not match",
        detail: "The signed snapshot was altered after signing.",
      },
      checksPassed[2],
    ],
    diff: [],
    advice: "Ask the student for a current portfolio link and contact PaperHouse if this repeats.",
  };
}

function resolve(slug: string) {
  const { link, signedIds } = story.portfolio;
  if (slug === storyIds.changedSlug) {
    return {
      portfolio: buildPortfolio(slug, signedIds, "changed", (week, m) => (week === 6 ? 540 : m)),
      verify: changedResult(slug),
    };
  }
  if (slug === storyIds.tamperedSlug) {
    return {
      portfolio: buildPortfolio(slug, signedIds, "invalid_signature"),
      verify: tamperedResult(slug),
    };
  }
  const revokedAt = story.portfolio.revoked[slug];
  if (revokedAt) {
    return {
      portfolio: buildPortfolio(slug, [], "revoked"),
      verify: revokedResult(slug, revokedAt),
    };
  }
  if (link?.slug !== slug || link.status !== "active") return null;
  const portfolio = buildPortfolio(slug, signedIds, "valid");
  const signed = formatDate(story.portfolio.signature?.signedAt ?? storySignedAt);
  return {
    portfolio,
    verify: {
      status: "valid",
      headline: "This record is genuine",
      subline: `Signed by PaperHouse on ${signed} and unchanged since. Checked just now.`,
      checks: checksPassed.map((c) =>
        c.key === "unchanged" ? { ...c, title: `Unchanged since ${signed}` } : c,
      ),
      summary: summaryOf(portfolio),
      checkedAt: new Date().toISOString(),
      technical: technical(slug, story.portfolio.signature?.contentHash ?? null),
    } satisfies VerifyResult,
  };
}

const linkNotFound = () => apiError(404, "not_found", "We could not find this link.");

export const handlers: HttpHandler[] = [
  http.get(apiPath("/student/portfolio"), async () => {
    const state = await viewStateResponse();
    if (state instanceof Response) return state;
    return HttpResponse.json({ data: manager() });
  }),
  http.put(apiPath("/student/portfolio/public-entries"), async ({ request }) => {
    const { entryIds } = (await request.json()) as { entryIds: string[] };
    const allowed = nadiaEntries()
      .filter((e) => e.status === "verified")
      .map((e) => e.id);
    if (entryIds.some((id) => !allowed.includes(id))) {
      return apiError(
        422,
        "portfolio_has_unverified_entries",
        "Only verified entries can be public.",
      );
    }
    story.portfolio.publicIds = entryIds;
    return HttpResponse.json({ data: manager() });
  }),
  http.post(apiPath("/student/portfolio/sign"), () => {
    const { publicIds } = story.portfolio;
    if (publicIds.length === 0) {
      return apiError(422, "portfolio_empty", "Choose at least one verified entry.");
    }
    if (!story.portfolio.link || story.portfolio.link.status === "revoked") {
      const slug = `nadia-putri-${randomSlugSuffix()}`;
      story.portfolio.link = {
        slug,
        url: `/p/${slug}`,
        verifyUrl: `/verify/${slug}`,
        status: "active",
        createdAt: new Date().toISOString(),
      };
    }
    story.portfolio.signedIds = [...publicIds];
    story.portfolio.signature = {
      contentHash: fakeHash(`${story.portfolio.link.slug}:${publicIds.join(",")}:${Date.now()}`),
      signedAt: new Date().toISOString(),
      keyIdEd25519: keys[0].keyId,
      keyIdMldsa: keys[1].keyId,
    };
    return HttpResponse.json({ data: manager() });
  }),
  http.post(apiPath("/student/portfolio/revoke"), () => {
    const { link } = story.portfolio;
    if (!link || link.status !== "active") {
      return apiError(409, "link_not_active", "There is no active link to revoke.");
    }
    link.status = "revoked";
    story.portfolio.revoked[link.slug] = new Date().toISOString();
    return HttpResponse.json({ data: manager() });
  }),
  http.get(apiPath("/student/portfolio/qr.svg"), () => {
    const { link } = story.portfolio;
    if (!link || link.status !== "active")
      return apiError(409, "link_not_active", "No active link.");
    return new HttpResponse(qrSvg(link.slug), { headers: { "Content-Type": "image/svg+xml" } });
  }),
  http.get(apiPath("/student/portfolio/qr.png"), () => {
    const { link } = story.portfolio;
    if (!link || link.status !== "active")
      return apiError(409, "link_not_active", "No active link.");
    return new HttpResponse(qrSvg(link.slug), { headers: { "Content-Type": "image/svg+xml" } });
  }),
  http.get(apiPath("/public/portfolios/:slug"), ({ params }) => {
    const found = resolve(String(params.slug));
    return found ? HttpResponse.json({ data: found.portfolio }) : linkNotFound();
  }),
  http.get(apiPath("/public/verify/:slug"), ({ params }) => {
    const found = resolve(String(params.slug));
    return found
      ? HttpResponse.json({ data: found.verify }, { headers: { "Cache-Control": "no-store" } })
      : linkNotFound();
  }),
];
