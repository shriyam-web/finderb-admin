export type SignupClient = "website" | "mobile";

export function normalizeSignupClient(value: unknown): SignupClient | null {
  const raw = String(value || "")
    .trim()
    .toLowerCase();
  if (raw === "website" || raw === "web" || raw === "browser") return "website";
  if (raw === "mobile" || raw === "app" || raw === "android" || raw === "ios") return "mobile";
  return null;
}

/** Prefer signupClient; fall back to older spellings on a row object. */
export function readSignupClient(value: unknown): SignupClient | null {
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return (
      normalizeSignupClient(row.signupClient) ||
      normalizeSignupClient(row.signup_client) ||
      normalizeSignupClient(row.SignupClient)
    );
  }
  return normalizeSignupClient(value);
}

export function signupClientLabel(value: unknown): string {
  const client =
    value && typeof value === "object" ? readSignupClient(value) : normalizeSignupClient(value);
  if (client === "website") return "Website";
  if (client === "mobile") return "Mobile app";
  return "Not recorded";
}

export function signupClientSourceLabel(value: unknown): string {
  const client =
    value && typeof value === "object" ? readSignupClient(value) : normalizeSignupClient(value);
  if (client === "website") return "Website";
  if (client === "mobile") return "App";
  return "Not recorded";
}
