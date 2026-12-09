import { daysUntilExpiry, istRangeStart, paymentInRange } from "./paymentUtils";
import { parseFinderbTimestamp } from "./formatDateTime";

export type PlanFilter = "all" | "starter" | "growth_monthly" | "pro_annual";
export type DateFilter =
  | "all"
  | "today"
  | "this_week"
  | "7d"
  | "this_month"
  | "30d"
  | "90d"
  | "mtd";
export type ExpiryFilter = "all" | "expiring_7d" | "expiring_30d" | "expired";

export function matchesPlanFilter(
  planName: string,
  billingCycle: string,
  filter: PlanFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "starter") return planName === "Starter";
  if (filter === "pro_annual") return billingCycle === "annual";
  return (
    planName === "Growth — Monthly" ||
    (billingCycle === "monthly" && planName !== "Starter")
  );
}

export function matchesDateFilter(
  createdAt: string,
  filter: DateFilter,
  now = new Date(),
): boolean {
  if (filter === "all") return true;
  if (filter === "today") return paymentInRange(createdAt, istRangeStart("today", now));
  if (filter === "this_week") return paymentInRange(createdAt, istRangeStart("week", now));
  if (filter === "this_month" || filter === "mtd") {
    return paymentInRange(createdAt, istRangeStart("month", now));
  }
  const created = parseFinderbTimestamp(createdAt);
  if (!created) return false;
  const days = filter === "7d" ? 7 : filter === "30d" ? 30 : 90;
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - days);
  return created >= cutoff;
}

export function inCustomRange(createdAt: string, from: string, to: string): boolean {
  const created = parseFinderbTimestamp(createdAt);
  if (!created) return false;
  if (from && created < new Date(`${from}T00:00:00+05:30`)) return false;
  if (to) {
    const end = new Date(`${to}T00:00:00+05:30`);
    end.setDate(end.getDate() + 1);
    if (created >= end) return false;
  }
  return true;
}

export function matchesExpiryFilter(
  planExpiresAt: string | null,
  filter: ExpiryFilter,
  now = Date.now(),
): boolean {
  if (filter === "all") return true;
  const days = daysUntilExpiry(planExpiresAt, now);
  if (days === null) return false;
  if (filter === "expired") return days < 0;
  if (filter === "expiring_7d") return days >= 0 && days <= 7;
  if (filter === "expiring_30d") return days >= 0 && days <= 30;
  return true;
}
