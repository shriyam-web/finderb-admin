import { parseFinderbTimestamp } from "./formatDateTime";

export function waitingLabel(value: string | null | undefined, now = new Date()): string {
  if (!value) return "";
  const then = parseFinderbTimestamp(value)?.getTime();
  if (then == null || Number.isNaN(then)) return "";
  const elapsed = Math.max(0, now.getTime() - then);
  const days = Math.floor(elapsed / 86_400_000);
  if (days >= 1) return days === 1 ? "Waiting 1 day" : `Waiting ${days} days`;
  const hours = Math.floor(elapsed / 3_600_000);
  if (hours >= 1) return hours === 1 ? "Waiting 1 hour" : `Waiting ${hours} hours`;
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes >= 1) return minutes === 1 ? "Waiting 1 minute" : `Waiting ${minutes} minutes`;
  return "Just now";
}

export function byOldestWait<T extends { waitingSince: string | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const aTime = a.waitingSince
      ? parseFinderbTimestamp(a.waitingSince)?.getTime() ?? Number.POSITIVE_INFINITY
      : Number.POSITIVE_INFINITY;
    const bTime = b.waitingSince
      ? parseFinderbTimestamp(b.waitingSince)?.getTime() ?? Number.POSITIVE_INFINITY
      : Number.POSITIVE_INFINITY;
    return aTime - bTime;
  });
}
