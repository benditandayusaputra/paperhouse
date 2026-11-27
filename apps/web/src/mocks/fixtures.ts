import type { AppConfig, Me } from "@/lib/api/types";

const privacy = { portfolioMode: "share", discoverable: true, emailNotifications: true } as const;

export const personas = {
  student: {
    id: "019a0000-0000-7000-8000-000000000001",
    email: "nadia.putri@student.demo.ac.id",
    name: "Nadia Putri",
    initials: "NP",
    capabilities: { student: true, owner: false, admin: false },
    lastView: "student",
    program: "Information Systems",
    semester: 5,
    faculty: "Faculty of Computing",
    campus: "Universitas Demo Nusantara",
    skills: ["Python", "Survey design", "Data cleaning", "Figma"],
    privacy,
    emailDomain: "student.demo.ac.id",
    onboardedAt: "2026-09-01T02:00:00Z",
    unreadNotifications: 0,
  },
  owner: {
    id: "019a0000-0000-7000-8000-000000000002",
    email: "rina.kartika@demo.ac.id",
    name: "Dr. Rina Kartika",
    initials: "RK",
    capabilities: { student: false, owner: true, admin: false },
    lastView: "owner",
    title: "Lecturer in Information Systems",
    faculty: "Faculty of Computing",
    campus: "Universitas Demo Nusantara",
    skills: [],
    privacy,
    emailDomain: "demo.ac.id",
    onboardedAt: "2026-08-20T02:00:00Z",
    unreadNotifications: 0,
  },
  admin: {
    id: "019a0000-0000-7000-8000-000000000003",
    email: "yusuf.hakim@demo.ac.id",
    name: "Yusuf Hakim",
    initials: "YH",
    capabilities: { student: false, owner: false, admin: true },
    lastView: "owner",
    faculty: "Faculty of Computing",
    campus: "Universitas Demo Nusantara",
    skills: [],
    privacy,
    emailDomain: "demo.ac.id",
    onboardedAt: "2026-08-15T02:00:00Z",
    unreadNotifications: 0,
  },
  both: {
    id: "019a0000-0000-7000-8000-000000000004",
    email: "fajar.pratama@student.demo.ac.id",
    name: "Fajar Pratama",
    initials: "FP",
    capabilities: { student: true, owner: true, admin: false },
    lastView: "owner",
    faculty: "Faculty of Computing",
    campus: "Universitas Demo Nusantara",
    skills: [],
    privacy,
    emailDomain: "student.demo.ac.id",
    onboardedAt: "2026-09-02T02:00:00Z",
    unreadNotifications: 0,
  },
} satisfies Record<string, Me>;

export type Persona = keyof typeof personas;

export const mockConfig: AppConfig = {
  appBaseUrl: "http://localhost:3000",
  demoLogin: true,
  features: { pasteToPost: false, consent: false, funding: false },
};
