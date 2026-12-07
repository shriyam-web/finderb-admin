export type OnboardSource = "self" | "admin";

export function normalizeOnboardSource(value: unknown): OnboardSource | null {
  const source = String(value || "").trim().toLowerCase();
  if (source === "self" || source === "website" || source === "app" || source === "mobile") return "self";
  if (source === "admin" || source === "quick" || source === "quick-onboard" || source === "panel") return "admin";
  return null;
}

/** One origin for every admin surface, including older column spellings. */
export function readOnboardSource(value: unknown): OnboardSource | null {
  if (value && typeof value === "object") {
    const row = value as Record<string, unknown>;
    return (
      normalizeOnboardSource(row.onboardSource) ||
      normalizeOnboardSource(row.onboard_source) ||
      normalizeOnboardSource(row.OnboardSource) ||
      normalizeOnboardSource(row.onboardsource)
    );
  }
  return normalizeOnboardSource(value);
}

export function businessPlaceLabel(row: {
  city?: string | null;
  state?: string | null;
  location?: string | null;
}): string {
  const city = String(row.city || "").trim();
  const state = String(row.state || "").trim();
  if (city && state) return `${city}, ${state}`;
  if (city || state) return city || state;
  return String(row.location || "").trim();
}

export function onboardSourceLabel(value: unknown): string {
  const source =
    value && typeof value === "object" ? readOnboardSource(value) : normalizeOnboardSource(value);
  if (source === "self") return "Self registered";
  if (source === "admin") return "Added by admin";
  return "Origin not recorded";
}
