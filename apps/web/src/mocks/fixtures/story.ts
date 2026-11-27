import type { Schemas } from "@/lib/api/types";
import { personas } from "../fixtures";

type Agreement = Schemas["Agreement"];
type AgreementVersion = Schemas["AgreementVersion"];
type Entry = Schemas["Entry"];
type PersonRef = Schemas["PersonRef"];
type RoleWithDegree = Schemas["RoleWithDegree"];

export const storyIds = {
  agreement: "019a0000-0000-7000-8000-00000000a012",
  bimaAgreement: "019a0000-0000-7000-8000-00000000a013",
  project: "019a0000-0000-7000-8000-000000000101",
  slug: "nadia-putri-7f3k9q",
  changedSlug: "nadia-putri-changed",
  revokedSlug: "nadia-putri-revoked",
  tamperedSlug: "nadia-putri-tampered",
};

export const owner: PersonRef = {
  id: personas.owner.id,
  name: personas.owner.name,
  initials: personas.owner.initials,
  title: personas.owner.title,
};

export const nadia: PersonRef = {
  id: personas.student.id,
  name: personas.student.name,
  initials: personas.student.initials,
  program: personas.student.program,
  semester: personas.student.semester,
};

export const bima: PersonRef = {
  id: "019a0000-0000-7000-8000-000000000005",
  name: "Bima Santoso",
  initials: "BS",
  program: "Information Systems",
  semester: 5,
};

export const project = {
  id: storyIds.project,
  slug: "mapping-student-commuting-patterns",
  title: "Mapping student commuting patterns in Greater Jakarta",
};

const nadiaRoles: RoleWithDegree[] = [
  { role: "investigation", degree: "lead" },
  { role: "data_curation", degree: "equal" },
  { role: "visualization", degree: "supporting" },
];

const bimaRoles: RoleWithDegree[] = [
  { role: "data_curation", degree: "equal" },
  { role: "software", degree: "lead" },
];

const recognition = {
  acknowledgement: true,
  coauthorCondition: "if the data chapter is published",
  certificate: false,
};

export function recognitionText(value: Schemas["Recognition"]) {
  const parts = [
    value.acknowledgement && "named in acknowledgements",
    value.coauthorCondition && `co-author ${value.coauthorCondition}`,
    value.certificate && "certificate from the faculty",
  ].filter(Boolean);
  if (parts.length === 0) return "";
  const sentence = parts.join(", ");
  return `${sentence[0].toUpperCase()}${sentence.slice(1)}.`;
}

function version(overrides: Partial<AgreementVersion> & { versionNo: number }): AgreementVersion {
  return {
    status: "draft",
    roles: nadiaRoles,
    hoursPerWeek: 6,
    startDate: "2026-09-01",
    endDate: "2026-10-27",
    weekCount: 8,
    recognition: { ...recognition, text: recognitionText(recognition) },
    createdAt: "2026-08-31T02:00:00Z",
    ...overrides,
  };
}

function initialAgreement(): Agreement {
  return {
    id: storyIds.agreement,
    code: "PH-AGR-0012",
    status: "draft",
    activeVersionNo: null,
    pendingVersionNo: 2,
    project,
    needTitle: "Research assistant, data collection",
    owner,
    student: nadia,
    weekCount: 8,
    versions: [
      version({ versionNo: 2 }),
      version({
        versionNo: 1,
        status: "change_requested",
        hoursPerWeek: 8,
        createdAt: "2026-08-29T02:00:00Z",
        sentAt: "2026-08-30T02:00:00Z",
        ownerApprovedAt: "2026-08-30T02:00:00Z",
        changeNote: "Lowered so it fits around midterms.",
        changeRequestedAt: "2026-08-30T09:00:00Z",
      }),
    ],
    latestChanges: [
      { field: "hoursPerWeek", label: "Weekly hours", before: "8 h/week", after: "6 h/week" },
    ],
    firstLogDue: "2026-09-04",
  };
}

function bimaAgreement(): Agreement {
  const active = version({
    versionNo: 1,
    status: "approved",
    roles: bimaRoles,
    sentAt: "2026-09-02T02:00:00Z",
    ownerApprovedAt: "2026-09-02T02:00:00Z",
    studentApprovedAt: "2026-09-03T02:00:00Z",
    signedAt: "2026-09-03T02:00:00Z",
  });
  return {
    id: storyIds.bimaAgreement,
    code: "PH-AGR-0013",
    status: "active",
    activeVersionNo: 1,
    pendingVersionNo: null,
    project,
    needTitle: "Research assistant, data collection",
    owner,
    student: bima,
    activeVersion: active,
    weekCount: 8,
    versions: [active],
    latestChanges: [],
  };
}

const verifiedOn = ["09", "16", "23", "30"].map((d) => `2026-09-${d}T02:10:00Z`);
verifiedOn.push("2026-10-07T02:10:00Z", "2026-10-14T02:10:00Z");

const nadiaWork: [Schemas["CreditRoleKey"], string][] = [
  ["investigation", "Drafted survey questions and pilot-tested them with 5 students"],
  ["investigation", "Set up GPS loggers and recruited 12 informants"],
  ["investigation", "Ran 6 commuter interviews in Depok and Bekasi"],
  ["investigation", "Ran 8 interviews and transcribed field notes"],
  ["data_curation", "Cleaned survey wave 1 in Python and wrote the codebook"],
  ["visualization", "Drew route maps for 3 commuting corridors"],
  ["data_curation", "Cleaned survey wave 2 and merged it with the GPS logs from 14 loggers."],
  [
    "visualization",
    "Drafted commute time charts for the three corridors: median door-to-door time, transfers and cost per trip. Shared draft in the team folder.",
  ],
];

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function weekOf(startDate: string, weekNo: number) {
  const weekStart = addDays(startDate, 7 * (weekNo - 1));
  const day = new Date(`${weekStart}T00:00:00Z`).getUTCDay();
  return {
    weekStart,
    weekEnd: addDays(weekStart, 6),
    dueDate: addDays(weekStart, (5 - day + 7) % 7),
  };
}

export function fakeHash(seed: string) {
  let h = 0x811c9dc5;
  let out = "";
  for (let round = 0; out.length < 64; round++) {
    for (const ch of `${seed}:${round}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    out += h.toString(16).padStart(8, "0");
  }
  return out.slice(0, 64);
}

function nadiaEntry(weekNo: number): Entry {
  const [role, description] = nadiaWork[weekNo - 1];
  const week = weekOf("2026-09-01", weekNo);
  const workDate = addDays(week.weekStart, 2);
  const id = `019a0000-0000-7000-8000-00000000e00${weekNo}`;
  const base = {
    versionNo: 1,
    workDate,
    minutes: 360,
    role,
    description,
    createdAt: `${workDate}T08:00:00Z`,
    submittedAt: `${addDays(week.weekStart, 6)}T08:00:00Z`,
  };
  const current: Schemas["EntryVersion"] =
    weekNo <= 6
      ? {
          ...base,
          status: "verified",
          verifiedBy: owner,
          verifiedAt: verifiedOn[weekNo - 1],
          contentHash: fakeHash(id),
        }
      : weekNo === 7
        ? {
            ...base,
            status: "returned",
            submittedAt: "2026-10-20T08:00:00Z",
            returnedAt: "2026-10-21T03:00:00Z",
            returnNote: "Please attach the cleaned CSV.",
          }
        : {
            ...base,
            status: "pending",
            submittedAt: "2026-10-22T08:00:00Z",
            file: {
              id: "019a0000-0000-7000-8000-00000000f008",
              name: "commute_time_charts_v1.png",
              sizeBytes: 182_000,
              mime: "image/png",
            },
          };
  return {
    id,
    code: `PH-REC-000${weekNo}`,
    agreementId: storyIds.agreement,
    weekNo,
    ...week,
    status: current.status,
    current,
    versions: [current],
    isPublic: weekNo <= 6,
  };
}

function bimaEntry(
  weekNo: number,
  role: Schemas["CreditRoleKey"],
  minutes: number,
  description: string,
  submittedAt: string,
  file?: Schemas["FileMeta"],
): Entry {
  const week = weekOf("2026-09-01", weekNo);
  const current: Schemas["EntryVersion"] = {
    versionNo: 1,
    status: "pending",
    workDate: addDays(week.weekStart, 1),
    minutes,
    role,
    description,
    submittedAt,
    file,
    createdAt: submittedAt,
  };
  return {
    id: `019a0000-0000-7000-8000-00000000e10${weekNo}`,
    code: `PH-REC-01${weekNo}${weekNo}`,
    agreementId: storyIds.bimaAgreement,
    weekNo,
    ...week,
    status: "pending",
    current,
    versions: [current],
  };
}

type Link = NonNullable<Schemas["PortfolioManager"]["link"]> & { slug: string };

export type Story = {
  agreements: Agreement[];
  entries: Entry[];
  portfolio: {
    publicIds: string[];
    signedIds: string[];
    link: Link | null;
    signature?: Schemas["SignatureInfo"];
    revoked: Record<string, string>;
  };
  queueCounts: { verified: number; returned: number };
};

export const signedAt = "2026-10-28T09:42:00Z";

export const keys: Schemas["PublicKey"][] = [
  {
    keyId: "ed25519-2026-08",
    algorithm: "ed25519",
    fingerprint: "SHA256 9C:41:7B:E2:0D:5A:3F:18:B6:E4:77:C0:2A:19:E5:D3",
    publicKey: "bW9jay1lZDI1NTE5LXB1YmxpYy1rZXk=",
    createdAt: "2026-08-01T00:00:00Z",
    retiredAt: null,
  },
  {
    keyId: "mldsa65-2026-08",
    algorithm: "ml-dsa-65",
    fingerprint: "SHA256 4E:B2:91:0C:7F:33:A8:5D:E1:06:C9:72:1B:FA:48:6E",
    publicKey: "bW9jay1tbC1kc2EtNjUtcHVibGljLWtleQ==",
    createdAt: "2026-08-01T00:00:00Z",
    retiredAt: null,
  },
];

export const signedHash = `a3f9${fakeHash("snapshot").slice(4, 60)}c21e`;
export const changedHash = `71be${fakeHash("changed").slice(4, 60)}0d94`;

export function createStory(): Story {
  const entries = [1, 2, 3, 4, 5, 6, 7, 8].map(nadiaEntry);
  entries.push(
    bimaEntry(
      7,
      "data_curation",
      360,
      "Merged GPS logs from loggers 1 to 7 with the survey IDs. Fixed time zone offsets.",
      "2026-10-20T03:00:00Z",
      {
        id: "019a0000-0000-7000-8000-00000000f107",
        name: "gps_merge_notes.md",
        sizeBytes: 8_000,
        mime: "text/markdown",
      },
    ),
    bimaEntry(
      8,
      "software",
      300,
      "Wrote a script that flags GPS gaps longer than 10 minutes.",
      "2026-10-23T03:00:00Z",
    ),
  );
  const publicIds = entries.filter((e) => e.isPublic).map((e) => e.id);
  return {
    agreements: [initialAgreement(), bimaAgreement()],
    entries,
    portfolio: {
      publicIds,
      signedIds: [...publicIds],
      link: {
        slug: storyIds.slug,
        url: `/p/${storyIds.slug}`,
        verifyUrl: `/verify/${storyIds.slug}`,
        status: "active",
        createdAt: signedAt,
      },
      signature: {
        contentHash: signedHash,
        signedAt,
        keyIdEd25519: keys[0].keyId,
        keyIdMldsa: keys[1].keyId,
      },
      revoked: { [storyIds.revokedSlug]: "2026-11-02T03:00:00Z" },
    },
    queueCounts: { verified: 18, returned: 1 },
  };
}

export const story: Story = createStory();

export function resetStory() {
  Object.assign(story, createStory());
}

export const waitingFrom = "2026-10-23T12:00:00Z";
