export const ECOSYSTEM = [
  {
    id: "website",
    name: "FinderB Website",
    url: "https://finderb.com",
    place: "finderb.com",
  },
  {
    id: "app",
    name: "FinderB Mobile App",
    url: "https://play.google.com/store/apps/details?id=com.finderb.app&pcampaignid=web_share",
    place: "Play Store",
  },
  {
    id: "business",
    name: "FinderB Business",
    url: "https://business.finderb.com",
    place: "business.finderb.com",
  },
  {
    id: "admin",
    name: "FinderB Admin Panel",
    url: "https://admin.finderb.com",
    place: "admin.finderb.com",
  },
] as const;

export type EcosystemId = (typeof ECOSYSTEM)[number]["id"];
export type EcosystemState = "up" | "slow" | "down";

export const ECOSYSTEM_SLOW_MS = 2500;
export const ECOSYSTEM_CHECKS_PER_DAY = 2;

export function ecosystemState(status: number, ms: number): EcosystemState {
  if (status < 200 || status >= 400) return "down";
  if (ms >= ECOSYSTEM_SLOW_MS) return "slow";
  return "up";
}

export function checksRemaining(used: number): number {
  const safe = Number.isFinite(used) ? Math.max(0, Math.floor(used)) : 0;
  return Math.max(0, ECOSYSTEM_CHECKS_PER_DAY - safe);
}

/** Midnight in India, as a UTC timestamp. The daily check limit resets then. */
export function istDayStartIso(now = new Date()): string {
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${day}T00:00:00+05:30`).toISOString();
}

/** Short host and path when the public address redirects somewhere else. */
export function ecosystemLanded(requested: string, finalUrl: string): string | null {
  try {
    const from = new URL(requested);
    const to = new URL(finalUrl);
    const fromPath = from.pathname.replace(/\/$/, "") || "/";
    const toPath = to.pathname.replace(/\/$/, "") || "/";
    if (from.origin === to.origin && fromPath === toPath) return null;
    return toPath === "/" ? to.host : `${to.host}${toPath}`;
  } catch {
    return null;
  }
}

/** Bar length from the response time. A fast page fills the bar. */
export function ecosystemMeter(state: EcosystemState, ms: number | null): number {
  if (state === "down" || ms == null || ms < 0) return 8;
  if (ms <= 300) return 100;
  const ratio = Math.log(ms / 300) / Math.log(8000 / 300);
  return Math.max(15, Math.min(100, Math.round(100 - ratio * 85)));
}

export function ecosystemDetail(state: EcosystemState, status: number): string {
  if (state === "up") return "Answered";
  if (state === "slow") return "Answered slowly";
  if (status > 0) return `Error ${status}`;
  return "No answer";
}
