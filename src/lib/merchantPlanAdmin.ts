import { parseFinderbTimestamp } from "./formatDateTime";

export type MerchantPlanPreset = {
  id: string;
  label: string;
  selectedPlan: string;
  billingCycle: "monthly" | "annual";
  paymentStatus: "completed" | "pending" | "failed";
};

export type PlanPresetId =
  | "starter"
  | "growth_monthly"
  | "growth_annual"
  | "pro_monthly"
  | "pro_annual"
  | "priority_plus_monthly"
  | "priority_plus_annual";

export type PlanPresetBreakdown = Record<PlanPresetId, number>;

export function createEmptyPlanPresetBreakdown(): PlanPresetBreakdown {
  return {
    starter: 0,
    growth_monthly: 0,
    growth_annual: 0,
    pro_monthly: 0,
    pro_annual: 0,
    priority_plus_monthly: 0,
    priority_plus_annual: 0,
  };
}

export const MERCHANT_PLAN_PRESETS: MerchantPlanPreset[] = [
  { id: "starter", label: "Starter", selectedPlan: "free", billingCycle: "monthly", paymentStatus: "pending" },
  { id: "growth_monthly", label: "Growth — Monthly", selectedPlan: "growth", billingCycle: "monthly", paymentStatus: "completed" },
  { id: "growth_annual", label: "Growth — Annual", selectedPlan: "growth", billingCycle: "annual", paymentStatus: "completed" },
  { id: "pro_monthly", label: "Pro — Monthly", selectedPlan: "pro", billingCycle: "monthly", paymentStatus: "completed" },
  { id: "pro_annual", label: "Pro — Annual", selectedPlan: "pro", billingCycle: "annual", paymentStatus: "completed" },
  {
    id: "priority_plus_monthly",
    label: "Priority Plus — Monthly",
    selectedPlan: "priority_plus",
    billingCycle: "monthly",
    paymentStatus: "completed",
  },
  {
    id: "priority_plus_annual",
    label: "Priority Plus — Annual",
    selectedPlan: "priority_plus",
    billingCycle: "annual",
    paymentStatus: "completed",
  },
];

type PaidPlanId = "growth" | "pro" | "priority_plus";

/**
 * Normalize stored Business.selectedPlan + billingCycle to a catalog plan id.
 * Legacy rows used selectedPlan=`pro` for Growth (monthly) and Pro (annual).
 */
export function normalizePaidPlanId(
  selectedPlan?: string | null,
  billingCycle?: string | null,
): PaidPlanId | null {
  const plan = String(selectedPlan || "").toLowerCase().trim();
  const cycle = String(billingCycle || "").toLowerCase().trim();
  if (plan === "free" || plan === "starter" || !plan) return null;
  if (plan === "priority_plus" || plan === "priority-plus" || plan === "priorityplus") {
    return "priority_plus";
  }
  if (plan === "growth") return "growth";
  // Pro monthly is a real catalog tier (legacy monthly-`pro`→growth rows were migrated).
  if (plan === "pro") {
    void cycle;
    return "pro";
  }
  return null;
}

/** Map stored plan fields → preset id. */
export function resolvePlanPresetId(selectedPlan: string, billingCycle: string): PlanPresetId {
  const paid = normalizePaidPlanId(selectedPlan, billingCycle);
  if (!paid) return "starter";
  const cycle = (billingCycle || "monthly").toLowerCase() === "annual" ? "annual" : "monthly";
  const id = `${paid}_${cycle}` as PlanPresetId;
  if (id in createEmptyPlanPresetBreakdown()) return id;
  return cycle === "annual" ? "pro_annual" : "growth_monthly";
}

export function toDateInputValue(value: string | null | undefined): string {
  const date = parseFinderbTimestamp(value);
  if (!date) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function dateInputToIso(dateStr: string): string | null {
  if (!dateStr.trim()) return null;
  const [year, month, day] = dateStr.split("-").map(Number);
  if (!year || !month || !day) return null;
  const utcMs = Date.UTC(year, month - 1, day, 12, 0, 0, 0);
  return new Date(utcMs).toISOString();
}

export function extendPlanExpiry(
  currentExpiresAt: string | null | undefined,
  unit: "month" | "year",
): string {
  const now = new Date();
  const base = parseFinderbTimestamp(currentExpiresAt);
  const start = base && base > now ? base : now;
  const end = new Date(start);
  if (unit === "month") {
    end.setUTCMonth(end.getUTCMonth() + 1);
  } else {
    end.setUTCFullYear(end.getUTCFullYear() + 1);
  }
  return end.toISOString();
}

export function collapsePlanExpiry(
  currentExpiresAt: string | null | undefined,
  unit: "month" | "year",
): string {
  const now = new Date();
  const base = parseFinderbTimestamp(currentExpiresAt) ?? now;
  const end = new Date(base);
  if (unit === "month") {
    end.setUTCMonth(end.getUTCMonth() - 1);
  } else {
    end.setUTCFullYear(end.getUTCFullYear() - 1);
  }
  const floor = new Date(now);
  floor.setUTCHours(12, 0, 0, 0);
  if (end < floor) return floor.toISOString();
  return end.toISOString();
}

export function applyPlanPreset(
  preset: MerchantPlanPreset,
  current: {
    planStartedAt: string | null;
    planExpiresAt: string | null;
  },
): {
  selectedPlan: string;
  billingCycle: "monthly" | "annual";
  paymentStatus: string;
  planStartedAt: string;
  planExpiresAt: string | null;
} {
  const now = new Date();
  const started = parseFinderbTimestamp(current.planStartedAt) ?? now;
  const planStartedAt = started.toISOString();

  if (preset.paymentStatus !== "completed") {
    return {
      selectedPlan: preset.selectedPlan,
      billingCycle: preset.billingCycle,
      paymentStatus: preset.paymentStatus,
      planStartedAt,
      planExpiresAt: null,
    };
  }

  const planExpiresAt = extendPlanExpiry(
    current.planExpiresAt ?? now.toISOString(),
    preset.billingCycle === "annual" ? "year" : "month",
  );

  return {
    selectedPlan: preset.selectedPlan,
    billingCycle: preset.billingCycle,
    paymentStatus: "completed",
    planStartedAt,
    planExpiresAt,
  };
}

export function planLabel(plan: string, billingCycle: string) {
  const presetId = resolvePlanPresetId(plan, billingCycle);
  return (
    MERCHANT_PLAN_PRESETS.find((preset) => preset.id === presetId)?.label ??
    "Growth — Monthly"
  );
}