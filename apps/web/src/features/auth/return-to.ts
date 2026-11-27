export function safeReturnTo(path: string | null | undefined) {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\r\n]/.test(path))
    return undefined;
  return path;
}

export const demoPersonas = [
  { persona: "student", label: "Demo account: student", home: "/student" },
  { persona: "owner", label: "Demo account: owner", home: "/owner" },
  { persona: "admin", label: "Demo account: admin", home: "/admin/domains" },
] as const;

export type DemoPersona = (typeof demoPersonas)[number]["persona"];

export const signInErrors: Record<string, string> = {
  cancelled: "Sign-in was cancelled. Try again when you are ready.",
  expired: "Your sign-in session expired. Start again.",
  failed: "We could not sign you in with Google. Try again.",
  unverified: "Your Google email address is not verified. Verify it with Google, then try again.",
  google_unavailable: "Google sign-in is not available right now. Try again in a few minutes.",
};
