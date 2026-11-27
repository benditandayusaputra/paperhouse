import { ApiError } from "@/lib/api/errors";

export const portfolioMessages: Record<string, string> = {
  portfolio_empty: "Choose at least one verified entry under Public entries, then sign.",
  portfolio_has_unverified_entries:
    "Every public entry must be verified before you sign. Uncheck entries that are waiting for verification.",
  portfolio_mode_never:
    "Your privacy setting says never public. Change it in your profile, then sign.",
};

export function portfolioErrorMessage(error: unknown) {
  if (error instanceof ApiError) return portfolioMessages[error.code] ?? error.message;
  return "Something went wrong. Try again.";
}
