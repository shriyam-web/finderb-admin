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

export function ecosystemState(status: number, ms: number): EcosystemState {
  if (status < 200 || status >= 400) return "down";
  if (ms >= ECOSYSTEM_SLOW_MS) return "slow";
  return "up";
}

export function ecosystemDetail(state: EcosystemState, status: number): string {
  if (state === "up") return "Answered";
  if (state === "slow") return "Answered slowly";
  if (status > 0) return `Error ${status}`;
  return "No answer";
}
