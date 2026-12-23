/** Phone-only sign-in addresses are not a real inbox. */
export function isSyntheticLoginEmail(email: string | null | undefined): boolean {
  const value = String(email || "").trim().toLowerCase();
  return (
    value.endsWith("@phone.finderb.local") ||
    value.endsWith("@whatsapp.finderb.local")
  );
}

/** Real inbox only. Empty when the stored address is a phone-login placeholder. */
export function displayAccountEmail(email: string | null | undefined): string {
  const value = String(email || "").trim();
  return value && !isSyntheticLoginEmail(value) ? value : "";
}

/** Table/modal display for a user email. Missing or placeholder becomes an em dash. */
export function displayUserEmail(email: string | null | undefined): string {
  return displayAccountEmail(email) || "—";
}
