"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import AdminContentLoader from "./AdminContentLoader";
import AdminBarChart from "./AdminBarChart";
import {
  AlertCircle,
  BarChart3,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CreditCard,
  LayoutGrid,
  PieChart,
  RefreshCw,
  Search,
  Store,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import { createClient } from "../../utils/supabase/client";
import { parseFinderbTimestamp } from "@/lib/formatDateTime";
import { ADMIN_PANEL_REFRESH } from "@/lib/adminPanelRefresh";
import {
  buildMonthWiseRevenue,
  buildRevenueChart,
  buildSubscriptionFromBusiness,
  buildWeekWiseRevenue,
  computePaymentAnalytics,
  daysUntilExpiry,
  formatAmountInr,
  formatDateTime,
  getExpiryUrgency,
  isGenuinePaymentIssue,
  lifecycleLabel,
  mergePaymentHistory,
  paymentsForBusiness,
  paymentStatusLabel,
  paymentTypeLabel,
  subscriptionLifecycle,
  type PaymentRecord,
  type SubscriptionLifecycle,
  type SubscriptionRecord,
} from "@/lib/paymentUtils";
import {
  inCustomRange,
  matchesDateFilter,
  matchesExpiryFilter,
  matchesPlanFilter,
  type DateFilter,
  type ExpiryFilter,
  type PlanFilter,
} from "@/lib/paymentFilters";
import { MERCHANT_PLAN_PRESETS, planLabel, type PlanPresetId } from "@/lib/merchantPlanAdmin";
import {
  FilterChip,
  CopyableId,
  MerchantNameLink,
  MetricPill,
  PaginationBar,
  SelectFilter,
  StatCard,
  TableShell,
} from "./payments/PaymentShared";
import {
  formatDayInput,
  lifecycleBadgeClass,
  markAttemptedPayments,
  paymentStatusReason,
  statusBadgeClass,
} from "./payments/paymentRowHelpers";

type BusinessPaymentRow = {
  id?: string;
  businessName?: string | null;
  workEmail?: string | null;
  email?: string | null;
  mobile?: string | null;
  registrationNumber?: string | null;
  paymentStatus?: string | null;
  paymentId?: string | null;
  orderId?: string | null;
  selectedPlan?: string | null;
  billingCycle?: string | null;
  planStartedAt?: string | null;
  planExpiresAt?: string | null;
  razorpaySubscriptionId?: string | null;
  subscriptionStatus?: string | null;
  autoRenewEnabled?: boolean | null;
  mandateStatus?: string | null;
  updatedAt?: string | null;
  createdAt?: string | null;
  slug?: string | null;
  city?: string | null;
};

type TabId = "overview" | "merchants" | "transactions" | "insights";
type MerchantSegment = "all" | SubscriptionLifecycle;
type TxnSort = "date_desc" | "date_asc" | "amount_desc" | "amount_asc";
type StatusFilter =
  | "all"
  | "completed"
  | "pending"
  | "failed"
  | "cancelled"
  | "attempted"
  | "refunded";
type BillingFilter = "all" | "monthly" | "annual";
type TypeFilter =
  | "all"
  | "one_time"
  | "subscription_auth"
  | "subscription_renewal";

type MerchantRow = SubscriptionRecord & { lifecycle: SubscriptionLifecycle };

const TXN_PAGE_SIZE = 50;
const MERCHANT_PAGE_SIZE = 100;

const PLAN_OPTIONS: { value: PlanFilter; label: string }[] = [
  { value: "all", label: "All plans" },
  ...MERCHANT_PLAN_PRESETS.map((preset) => ({
    value: preset.id as PlanFilter,
    label: preset.label,
  })),
];

const BUSINESS_FETCH_OR =
  "paymentStatus.eq.completed,paymentStatus.eq.pending,paymentStatus.eq.failed,paymentStatus.eq.refunded,paymentId.not.is.null,orderId.not.is.null,razorpaySubscriptionId.not.is.null";

function businessToUnpaidRow(business: BusinessPaymentRow): MerchantRow | null {
  if (!business.id) return null;
  const plan = String(business.selectedPlan || "free");
  const billingCycle = String(business.billingCycle || "monthly");
  return {
    businessId: String(business.id),
    businessName: String(business.businessName ?? "—"),
    merchantEmail: String(business.email || business.workEmail || "—"),
    merchantMobile: String(business.mobile ?? "—"),
    registrationNumber: business.registrationNumber
      ? String(business.registrationNumber)
      : null,
    plan,
    planName: planLabel(plan, billingCycle),
    billingCycle,
    paymentStatus: String(business.paymentStatus || ""),
    paymentId: business.paymentId ? String(business.paymentId) : null,
    orderId: business.orderId ? String(business.orderId) : null,
    subscriptionId: business.razorpaySubscriptionId
      ? String(business.razorpaySubscriptionId)
      : null,
    subscriptionStatus: business.subscriptionStatus
      ? String(business.subscriptionStatus)
      : null,
    autoRenewEnabled: Boolean(business.autoRenewEnabled),
    mandateStatus: business.mandateStatus ? String(business.mandateStatus) : "none",
    planStartedAt: business.planStartedAt ? String(business.planStartedAt) : null,
    planExpiresAt: business.planExpiresAt ? String(business.planExpiresAt) : null,
    updatedAt: business.updatedAt ? String(business.updatedAt) : null,
    lifecycle: "unpaid",
  };
}

export default function PaymentsContent({
  businesses = [],
}: {
  businesses?: BusinessPaymentRow[];
}) {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [promoReceipts, setPromoReceipts] = useState<
    { id: string; amountPaise: number; createdAt: string }[]
  >([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadedOnce, setLoadedOnce] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const tabsRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");
  const [merchantSegment, setMerchantSegment] = useState<MerchantSegment>("all");
  const [merchantPlanFilter, setMerchantPlanFilter] = useState<PlanFilter>("all");
  const [merchantBillingFilter, setMerchantBillingFilter] =
    useState<BillingFilter>("all");
  const [merchantExpiryFilter, setMerchantExpiryFilter] =
    useState<ExpiryFilter>("all");
  const [merchantPage, setMerchantPage] = useState(1);

  const [txnStatusFilter, setTxnStatusFilter] = useState<StatusFilter>("all");
  const [txnBillingFilter, setTxnBillingFilter] = useState<BillingFilter>("all");
  const [txnPlanFilter, setTxnPlanFilter] = useState<PlanFilter>("all");
  const [txnTypeFilter, setTxnTypeFilter] = useState<TypeFilter>("all");
  const [txnDateFilter, setTxnDateFilter] = useState<DateFilter>("all");
  const [txnFromDate, setTxnFromDate] = useState("");
  const [txnToDate, setTxnToDate] = useState("");
  const [txnSort, setTxnSort] = useState<TxnSort>("date_desc");
  const [txnPage, setTxnPage] = useState(1);
  const [expandedTxnId, setExpandedTxnId] = useState<string | null>(null);
  const [expandedMerchantId, setExpandedMerchantId] = useState<string | null>(null);

  const profileMeta = useMemo(() => {
    const map = new Map<string, { slug?: string | null; city?: string | null }>();
    for (const row of businesses) {
      if (row.id) map.set(String(row.id), { slug: row.slug, city: row.city });
    }
    return map;
  }, [businesses]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      try {
        const sessionRaw = localStorage.getItem("admin_session");
        const session = sessionRaw
          ? (JSON.parse(sessionRaw) as { id?: string; role?: string })
          : null;
        if (session?.id) {
          await fetch("/api/admin/payments/ensure-trails", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ adminId: session.id }),
          });
        }
      } catch {
        /* trail backfill optional */
      }

      const supabase = createClient();
      const { data: paymentRows, error: paymentError } = await supabase
        .from("merchant_payments")
        .select(
          `
          id,
          business_id,
          plan,
          billing_cycle,
          amount_paise,
          currency,
          status,
          payment_type,
          order_id,
          payment_id,
          razorpay_subscription_id,
          source,
          plan_started_at,
          plan_expires_at,
          created_at,
          updated_at,
          Business:business_id (
            businessName,
            workEmail,
            email,
            mobile,
            registrationNumber,
            slug,
            city
          )
        `,
        )
        .order("created_at", { ascending: false });

      if (paymentError) throw new Error(paymentError.message);

      const { data: promoRows, error: promoError } = await supabase
        .from("promotion_orders")
        .select("id, amount_inr, payment_status, created_at")
        .eq("payment_status", "paid");
      setPromoReceipts(
        promoError
          ? []
          : (promoRows ?? []).map((row) => ({
              id: String(row.id),
              amountPaise: Number(row.amount_inr || 0) * 100,
              createdAt: String(row.created_at),
            })),
      );

      let businessRows = businesses;
      if (businessRows.length === 0) {
        const { data: fetchedBusinesses, error: businessError } = await supabase
          .from("Business")
          .select(
            `id, businessName, workEmail, email, mobile, registrationNumber,
             paymentStatus, paymentId, orderId, selectedPlan, billingCycle,
             planStartedAt, planExpiresAt, razorpaySubscriptionId, subscriptionStatus,
             autoRenewEnabled, mandateStatus, updatedAt, createdAt, slug, city`,
          )
          .or(BUSINESS_FETCH_OR);

        if (businessError) throw new Error(businessError.message);
        businessRows = fetchedBusinesses ?? [];
      }

      const merged = mergePaymentHistory(paymentRows ?? [], businessRows);
      const subscriptionRows = businessRows
        .map(buildSubscriptionFromBusiness)
        .filter((item): item is SubscriptionRecord => Boolean(item))
        .sort((a, b) => {
          const aTime =
            parseFinderbTimestamp(a.planExpiresAt || a.updatedAt)?.getTime() ?? 0;
          const bTime =
            parseFinderbTimestamp(b.planExpiresAt || b.updatedAt)?.getTime() ?? 0;
          return aTime - bTime;
        });

      setPayments(markAttemptedPayments(merged));
      setSubscriptions(subscriptionRows);
      setLastRefreshed(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load payment data");
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
  }, [businesses]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  useEffect(() => {
    const onRefresh = () => void loadPayments();
    window.addEventListener(ADMIN_PANEL_REFRESH, onRefresh);
    return () => window.removeEventListener(ADMIN_PANEL_REFRESH, onRefresh);
  }, [loadPayments]);

  const analytics = useMemo(
    () => computePaymentAnalytics(payments, subscriptions),
    [payments, subscriptions],
  );

  const revenueChart = useMemo(() => buildRevenueChart(payments, 7), [payments]);
  const weekRevenueChart = useMemo(() => buildWeekWiseRevenue(payments, 8), [payments]);
  const monthRevenueChart = useMemo(
    () => buildMonthWiseRevenue(payments, 12),
    [payments],
  );

  const attemptedCount = useMemo(
    () => payments.filter((p) => p.status === "attempted").length,
    [payments],
  );

  const allMerchants = useMemo(() => {
    const map = new Map<string, MerchantRow>();
    for (const sub of subscriptions) {
      map.set(sub.businessId, {
        ...sub,
        lifecycle: subscriptionLifecycle(sub),
      });
    }
    if (businesses.length > 0) {
      for (const b of businesses) {
        if (!b.id) continue;
        const id = String(b.id);
        const sub = buildSubscriptionFromBusiness(b);
        if (!sub) {
          const unpaid = businessToUnpaidRow(b);
          if (unpaid && !map.has(id)) map.set(id, unpaid);
          continue;
        }
        if (!map.has(id)) {
          map.set(id, { ...sub, lifecycle: subscriptionLifecycle(sub) });
        }
      }
    }
    return Array.from(map.values());
  }, [subscriptions, businesses]);

  const matchesSearch = useCallback(
    (...fields: (string | null | undefined)[]) => {
      const query = search.trim().toLowerCase();
      if (!query) return true;
      return fields.some((f) => f && String(f).toLowerCase().includes(query));
    },
    [search],
  );

  const merchantSegmentCounts = useMemo(() => {
    const base = allMerchants.filter((m) =>
      matchesSearch(
        m.businessName,
        m.merchantEmail,
        m.merchantMobile,
        m.registrationNumber,
        m.businessId,
      ),
    );
    const count = (seg: MerchantSegment) =>
      seg === "all"
        ? base.length
        : base.filter((m) => m.lifecycle === seg).length;
    return {
      all: count("all"),
      active: count("active"),
      expired: count("expired"),
      pending: count("pending"),
      refunded: count("refunded"),
      unpaid: count("unpaid"),
    };
  }, [allMerchants, matchesSearch]);

  /** Ops KPIs that make the sticky bar useful without opening Insights. */
  const opsMetrics = useMemo(() => {
    const decided =
      analytics.completedCount +
      analytics.failedCount +
      analytics.cancelledCount +
      attemptedCount;
    const conversionPct = decided
      ? Math.round((analytics.completedCount / decided) * 1000) / 10
      : 0;
    const arpuPaise = analytics.activeSubscriptions
      ? Math.round(analytics.totalRevenuePaise / analytics.activeSubscriptions)
      : 0;
    const monthlyShare = analytics.totalRevenuePaise
      ? Math.round((analytics.monthlyRevenuePaise / analytics.totalRevenuePaise) * 100)
      : 0;
    const annualShare = analytics.totalRevenuePaise
      ? Math.round((analytics.annualRevenuePaise / analytics.totalRevenuePaise) * 100)
      : 0;
    const renewals = payments.filter(
      (p) => p.status === "completed" && p.paymentType === "subscription_renewal",
    ).length;
    const mandateHealthPct = analytics.autoDebitEnabled
      ? Math.round((analytics.autoDebitActive / analytics.autoDebitEnabled) * 100)
      : 0;
    const paidShareOfMerchants = merchantSegmentCounts.all
      ? Math.round((merchantSegmentCounts.active / merchantSegmentCounts.all) * 1000) / 10
      : 0;
    return {
      conversionPct,
      arpuPaise,
      monthlyShare,
      annualShare,
      renewals,
      mandateHealthPct,
      paidShareOfMerchants,
      todayCount: analytics.todayCount,
      weekCount: analytics.weekCount,
    };
  }, [analytics, attemptedCount, payments, merchantSegmentCounts]);

  const filteredMerchants = useMemo(() => {
    const rows = allMerchants.filter((m) => {
      if (merchantSegment !== "all" && m.lifecycle !== merchantSegment) return false;
      if (
        merchantBillingFilter !== "all" &&
        m.billingCycle !== merchantBillingFilter
      )
        return false;
      if (!matchesPlanFilter(m.plan, m.billingCycle, merchantPlanFilter)) return false;
      if (!matchesExpiryFilter(m.planExpiresAt, merchantExpiryFilter)) return false;
      if (
        !matchesSearch(
          m.businessName,
          m.merchantEmail,
          m.merchantMobile,
          m.registrationNumber,
          m.orderId,
          m.paymentId,
          m.subscriptionId,
          m.businessId,
        )
      )
        return false;
      return true;
    });
    rows.sort((a, b) => a.businessName.localeCompare(b.businessName));
    return rows;
  }, [
    allMerchants,
    merchantSegment,
    merchantBillingFilter,
    merchantPlanFilter,
    merchantExpiryFilter,
    matchesSearch,
  ]);

  const merchantPageRows = useMemo(() => {
    const start = (merchantPage - 1) * MERCHANT_PAGE_SIZE;
    return filteredMerchants.slice(start, start + MERCHANT_PAGE_SIZE);
  }, [filteredMerchants, merchantPage]);

  const matchesTxnDate = useCallback(
    (createdAt: string) => {
      if (txnFromDate || txnToDate) {
        return inCustomRange(createdAt, txnFromDate, txnToDate);
      }
      return matchesDateFilter(createdAt, txnDateFilter);
    },
    [txnDateFilter, txnFromDate, txnToDate],
  );

  const filteredTransactions = useMemo(() => {
    const rows = payments.filter((payment) => {
      if (txnStatusFilter !== "all" && payment.status !== txnStatusFilter)
        return false;
      if (txnBillingFilter !== "all" && payment.billingCycle !== txnBillingFilter)
        return false;
      if (!matchesPlanFilter(payment.plan, payment.billingCycle, txnPlanFilter))
        return false;
      if (txnTypeFilter !== "all" && payment.paymentType !== txnTypeFilter)
        return false;
      if (!matchesTxnDate(payment.createdAt)) return false;
      if (
        !matchesSearch(
          payment.businessName,
          payment.merchantEmail,
          payment.merchantMobile,
          payment.registrationNumber,
          payment.orderId,
          payment.paymentId,
          payment.subscriptionId,
          payment.businessId,
        )
      )
        return false;
      return true;
    });
    rows.sort((a, b) => {
      if (txnSort === "amount_desc") return b.amountPaise - a.amountPaise;
      if (txnSort === "amount_asc") return a.amountPaise - b.amountPaise;
      const aTime = parseFinderbTimestamp(a.createdAt)?.getTime() ?? 0;
      const bTime = parseFinderbTimestamp(b.createdAt)?.getTime() ?? 0;
      return txnSort === "date_asc" ? aTime - bTime : bTime - aTime;
    });
    return rows;
  }, [
    payments,
    txnStatusFilter,
    txnBillingFilter,
    txnPlanFilter,
    txnTypeFilter,
    matchesTxnDate,
    matchesSearch,
    txnSort,
  ]);

  const txnPageRows = useMemo(() => {
    const start = (txnPage - 1) * TXN_PAGE_SIZE;
    return filteredTransactions.slice(start, start + TXN_PAGE_SIZE);
  }, [filteredTransactions, txnPage]);

  const opensAndIssues = useMemo(() => {
    const stuck = payments.filter(
      (p) => isGenuinePaymentIssue(p) && p.status === "pending",
    );
    const failed = payments.filter((p) => p.status === "failed");
    const cancelled = payments.filter((p) => p.status === "cancelled");
    const attempted = payments.filter((p) => p.status === "attempted");
    return { stuck, failed, cancelled, attempted };
  }, [payments]);

  const conversionStats = useMemo(() => {
    const completed = analytics.completedCount;
    const opens =
      opensAndIssues.stuck.length +
      opensAndIssues.failed.length +
      opensAndIssues.cancelled.length +
      opensAndIssues.attempted.length;
    const denom = completed + opens;
    return {
      completed,
      opens,
      rate: denom > 0 ? Math.round((completed / denom) * 100) : 0,
      failed: opensAndIssues.failed.length,
      cancelled: opensAndIssues.cancelled.length,
      attempted: opensAndIssues.attempted.length,
      stuck: opensAndIssues.stuck.length,
    };
  }, [analytics.completedCount, opensAndIssues]);

  const planMatrix = useMemo(() => {
    const presets = MERCHANT_PLAN_PRESETS.filter((p) => p.id !== "starter");
    return presets.map((preset) => {
      const key = preset.id as PlanPresetId;
      const revenue = analytics.planRevenueBreakdown[key] ?? 0;
      const count = analytics.planBreakdown[key] ?? 0;
      const active = analytics.activePlanBreakdown[key] ?? 0;
      return { preset, revenue, count, active };
    });
  }, [analytics]);

  const goMerchants = (segment: MerchantSegment) => {
    setMerchantSegment(segment);
    setActiveTab("merchants");
    setMerchantPage(1);
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const goTransactions = (status?: StatusFilter) => {
    if (status) setTxnStatusFilter(status);
    setActiveTab("transactions");
    setTxnPage(1);
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  useEffect(() => {
    setMerchantPage(1);
  }, [merchantSegment, merchantPlanFilter, merchantBillingFilter, merchantExpiryFilter, search]);

  useEffect(() => {
    setTxnPage(1);
  }, [
    txnStatusFilter,
    txnBillingFilter,
    txnPlanFilter,
    txnTypeFilter,
    txnDateFilter,
    txnFromDate,
    txnToDate,
    search,
  ]);

  const tabs: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] =
    [
      { id: "overview", label: "Overview", icon: LayoutGrid },
      { id: "merchants", label: "Merchants", icon: Store },
      { id: "transactions", label: "Transactions", icon: CreditCard },
      { id: "insights", label: "Insights", icon: PieChart },
    ];

  const lastRefreshedLabel = lastRefreshed
    ? lastRefreshed.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

  return (
    <div className="space-y-4 payments-console">
      {/* Use bg-white (theme-remapped) — never raw #f8fafc via --admin-surface fallback. */}
      <div className="payments-sticky-chrome sticky top-0 z-20 -mx-1 px-1 py-3 bg-white/95 backdrop-blur border-b border-slate-200 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-start gap-3 justify-between">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Payments & subscriptions
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live revenue, merchant lifecycles, plan mix, and Razorpay trail
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-[11px] text-slate-400 tabular-nums">
              Updated {lastRefreshedLabel}
            </span>
            <button
              type="button"
              onClick={() => void loadPayments()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-primary text-white border border-primary hover:opacity-90 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <MetricPill
            label="Today"
            value={formatAmountInr(analytics.todayRevenuePaise)}
            tone="accent"
            onClick={() => goTransactions("completed")}
          />
          <MetricPill
            label="MTD"
            value={formatAmountInr(analytics.mtdRevenuePaise)}
            tone="good"
          />
          <MetricPill
            label="Active paid"
            value={analytics.activeSubscriptions}
            tone="good"
            onClick={() => goMerchants("active")}
          />
          <MetricPill
            label="Unpaid"
            value={merchantSegmentCounts.unpaid}
            tone={merchantSegmentCounts.unpaid ? "warn" : "neutral"}
            onClick={() => goMerchants("unpaid")}
          />
          <MetricPill
            label="Expiring ≤7d"
            value={analytics.expiring7d}
            tone={analytics.expiring7d ? "warn" : "neutral"}
            onClick={() => goMerchants("active")}
          />
          <MetricPill
            label="Pay conversion"
            value={`${opsMetrics.conversionPct}%`}
            tone={opsMetrics.conversionPct >= 50 ? "good" : "warn"}
          />
          <MetricPill
            label="ARPU"
            value={formatAmountInr(opsMetrics.arpuPaise)}
            tone="neutral"
          />
          <MetricPill
            label="Mandate health"
            value={`${opsMetrics.mandateHealthPct}%`}
            tone={opsMetrics.mandateHealthPct >= 70 ? "good" : "warn"}
          />
          <MetricPill
            label="Failed"
            value={analytics.failedCount}
            tone={analytics.failedCount ? "bad" : "neutral"}
            onClick={() => goTransactions("failed")}
          />
        </div>

        <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              placeholder="Search name, email, mobile, IDs…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums shrink-0">
            <span>
              Mo {opsMetrics.monthlyShare}% · Yr {opsMetrics.annualShare}%
            </span>
            <span>Renewals {opsMetrics.renewals}</span>
            <span>Paid share {opsMetrics.paidShareOfMerchants}%</span>
            <span>
              Wk {opsMetrics.weekCount} · Day {opsMetrics.todayCount}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {!loadedOnce && loading ? (
        <AdminContentLoader label="Loading payments…" />
      ) : (
        <>
          <div
            ref={tabsRef}
            className="flex flex-wrap gap-1 p-1 rounded-2xl bg-slate-100/80 border border-slate-200/60"
          >
            {tabs.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === id
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
                {id === "transactions" && filteredTransactions.length > 0 && (
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                    {filteredTransactions.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {activeTab === "overview" && (
            <OverviewTab
              analytics={analytics}
              attemptedCount={attemptedCount}
              unpaidMerchantCount={merchantSegmentCounts.unpaid}
              merchantCounts={merchantSegmentCounts}
              opsMetrics={opsMetrics}
              revenueChart={revenueChart}
              weekRevenueChart={weekRevenueChart}
              monthRevenueChart={monthRevenueChart}
              onSegment={goMerchants}
              onTransactions={goTransactions}
            />
          )}

          {activeTab === "merchants" && (
            <MerchantsTab
              loading={loading}
              segment={merchantSegment}
              onSegment={setMerchantSegment}
              segmentCounts={merchantSegmentCounts}
              planFilter={merchantPlanFilter}
              onPlanFilter={setMerchantPlanFilter}
              billingFilter={merchantBillingFilter}
              onBillingFilter={setMerchantBillingFilter}
              expiryFilter={merchantExpiryFilter}
              onExpiryFilter={setMerchantExpiryFilter}
              rows={merchantPageRows}
              total={filteredMerchants.length}
              page={merchantPage}
              onPage={setMerchantPage}
              profileMeta={profileMeta}
              payments={payments}
              expandedId={expandedMerchantId}
              onExpanded={setExpandedMerchantId}
            />
          )}

          {activeTab === "transactions" && (
            <TransactionsTab
              loading={loading}
              statusFilter={txnStatusFilter}
              onStatusFilter={setTxnStatusFilter}
              billingFilter={txnBillingFilter}
              onBillingFilter={setTxnBillingFilter}
              planFilter={txnPlanFilter}
              onPlanFilter={setTxnPlanFilter}
              typeFilter={txnTypeFilter}
              onTypeFilter={setTxnTypeFilter}
              dateFilter={txnDateFilter}
              onDateFilter={setTxnDateFilter}
              fromDate={txnFromDate}
              toDate={txnToDate}
              onFromDate={setTxnFromDate}
              onToDate={setTxnToDate}
              sort={txnSort}
              onSort={setTxnSort}
              rows={txnPageRows}
              total={filteredTransactions.length}
              page={txnPage}
              onPage={setTxnPage}
              allPayments={payments}
              profileMeta={profileMeta}
              expandedId={expandedTxnId}
              onExpanded={setExpandedTxnId}
            />
          )}

          {activeTab === "insights" && (
            <InsightsTab
              analytics={analytics}
              conversion={conversionStats}
              planMatrix={planMatrix}
              opens={opensAndIssues}
              payments={payments}
              profileMeta={profileMeta}
              onOpenTxn={(id) => {
                setExpandedTxnId(id);
                goTransactions();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}

/* ─── Overview ─── */

function OverviewTab({
  analytics,
  attemptedCount,
  unpaidMerchantCount,
  merchantCounts,
  opsMetrics,
  revenueChart,
  weekRevenueChart,
  monthRevenueChart,
  onSegment,
  onTransactions,
}: {
  analytics: ReturnType<typeof computePaymentAnalytics>;
  attemptedCount: number;
  unpaidMerchantCount: number;
  merchantCounts: {
    all: number;
    active: number;
    unpaid: number;
    pending: number;
    expired: number;
    refunded: number;
  };
  opsMetrics: {
    conversionPct: number;
    arpuPaise: number;
    monthlyShare: number;
    annualShare: number;
    renewals: number;
    mandateHealthPct: number;
    paidShareOfMerchants: number;
  };
  revenueChart: ReturnType<typeof buildRevenueChart>;
  weekRevenueChart: ReturnType<typeof buildWeekWiseRevenue>;
  monthRevenueChart: ReturnType<typeof buildMonthWiseRevenue>;
  onSegment: (s: MerchantSegment) => void;
  onTransactions: (s?: StatusFilter) => void;
}) {
  const daySeries = [{ key: "revenue", label: "Revenue", color: "#f97316" }];
  const dayData = revenueChart.map((d) => ({
    label: d.label,
    values: { revenue: d.amountPaise / 100 },
  }));

  const planPopularity = MERCHANT_PLAN_PRESETS.filter((p) => p.id !== "starter")
    .map((preset) => ({
      id: preset.id,
      label: preset.label.replace(" — ", " · "),
      active: analytics.activePlanBreakdown[preset.id as PlanPresetId] ?? 0,
      merchants: analytics.planBreakdown[preset.id as PlanPresetId] ?? 0,
      revenue:
        (analytics.planRevenueBreakdown[preset.id as PlanPresetId] ?? 0) / 100,
    }))
    .filter((x) => x.active > 0 || x.revenue > 0 || x.merchants > 0)
    .sort((a, b) => b.revenue - a.revenue);

  const maxPlanRevenue = Math.max(1, ...planPopularity.map((p) => p.revenue));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
        <StatCard
          label="Total revenue"
          value={formatAmountInr(analytics.totalRevenuePaise)}
          sub={`${analytics.completedCount} paid txns`}
          icon={Wallet}
          accent="primary"
        />
        <StatCard
          label="MTD"
          value={formatAmountInr(analytics.mtdRevenuePaise)}
          sub={`${analytics.mtdCount} this month · Wk ${formatAmountInr(analytics.weekRevenuePaise)}`}
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          label="Active paid"
          value={analytics.activeSubscriptions}
          sub={`${analytics.expiring7d} expiring ≤7d · ${opsMetrics.paidShareOfMerchants}% of roster`}
          icon={Users}
          accent="emerald"
          onClick={() => onSegment("active")}
        />
        <StatCard
          label="Unpaid"
          value={unpaidMerchantCount}
          sub={`${merchantCounts.pending} pending checkout`}
          icon={Store}
          accent="amber"
          onClick={() => onSegment("unpaid")}
        />
        <StatCard
          label="Conversion"
          value={`${opsMetrics.conversionPct}%`}
          sub={`ARPU ${formatAmountInr(opsMetrics.arpuPaise)}`}
          icon={PieChart}
          accent="sky"
        />
        <StatCard
          label="Mandate health"
          value={`${opsMetrics.mandateHealthPct}%`}
          sub={`${analytics.autoDebitActive}/${analytics.autoDebitEnabled} auto-debit`}
          icon={CreditCard}
          accent="violet"
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard
          label="Expired"
          value={analytics.expiredSubscriptions}
          sub={`${merchantCounts.refunded} refunded`}
          icon={CalendarClock}
          accent="rose"
          onClick={() => onSegment("expired")}
        />
        <StatCard
          label="Failed txns"
          value={analytics.failedCount}
          sub={`${attemptedCount} abandoned`}
          icon={AlertCircle}
          accent="rose"
          onClick={() => onTransactions("failed")}
        />
        <StatCard
          label="Monthly share"
          value={`${opsMetrics.monthlyShare}%`}
          sub={formatAmountInr(analytics.monthlyRevenuePaise)}
          icon={BarChart3}
          accent="sky"
        />
        <StatCard
          label="Annual share"
          value={`${opsMetrics.annualShare}%`}
          sub={`${opsMetrics.renewals} renewals · ${formatAmountInr(analytics.annualRevenuePaise)}`}
          icon={TrendingUp}
          accent="primary"
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <FilterChip label="Active merchants" active={false} onClick={() => onSegment("active")} />
        <FilterChip label="Unpaid" active={false} onClick={() => onSegment("unpaid")} count={unpaidMerchantCount} />
        <FilterChip label="Pending" active={false} onClick={() => onSegment("pending")} count={merchantCounts.pending} />
        <FilterChip label="Expired" active={false} onClick={() => onSegment("expired")} />
        <FilterChip label="Failed txns" active={false} onClick={() => onTransactions("failed")} />
        <FilterChip
          label="Abandoned"
          active={false}
          onClick={() => onTransactions("attempted")}
          count={attemptedCount}
        />
        <FilterChip
          label="Refunded"
          active={false}
          onClick={() => onTransactions("refunded")}
          count={analytics.refundedCount}
        />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-slate-400" />
            Last 7 days (INR)
          </h3>
          <div className="mt-4">
            <AdminBarChart
              data={dayData}
              series={daySeries}
              mode="single"
              formatValue={(n) => `₹${Math.round(n).toLocaleString("en-IN")}`}
            />
          </div>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900">Weekly revenue (8 wks)</h3>
          <div className="mt-4">
            <AdminBarChart
              data={weekRevenueChart.map((w) => ({
                label: w.label,
                values: { revenue: w.amountPaise / 100 },
              }))}
              series={daySeries}
              mode="single"
              formatValue={(n) => `₹${Math.round(n).toLocaleString("en-IN")}`}
            />
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Monthly revenue (12 mo)</h3>
        <AdminBarChart
          data={monthRevenueChart.map((m) => ({
            label: m.label,
            values: { revenue: m.amountPaise / 100 },
          }))}
          series={daySeries}
          mode="single"
          height={200}
          formatValue={(n) => `₹${Math.round(n).toLocaleString("en-IN")}`}
        />
      </section>

      {planPopularity.length > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Plan popularity & revenue mix</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Active seats, historical merchant count, and completed revenue by plan × cycle
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-3 font-semibold">Plan</th>
                  <th className="px-5 py-3 font-semibold text-right">Active</th>
                  <th className="px-5 py-3 font-semibold text-right">Merchants</th>
                  <th className="px-5 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-5 py-3 font-semibold min-w-[140px]">Share</th>
                </tr>
              </thead>
              <tbody>
                {planPopularity.map((row) => (
                  <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-800">{row.label}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-900">{row.active}</td>
                    <td className="px-5 py-3 text-right tabular-nums text-slate-600">{row.merchants}</td>
                    <td className="px-5 py-3 text-right tabular-nums font-semibold text-slate-900">
                      ₹{Math.round(row.revenue).toLocaleString("en-IN")}
                    </td>
                    <td className="px-5 py-3">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary/80"
                          style={{ width: `${Math.round((row.revenue / maxPlanRevenue) * 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

/* ─── Merchants ─── */

function MerchantsTab({
  loading,
  segment,
  onSegment,
  segmentCounts,
  planFilter,
  onPlanFilter,
  billingFilter,
  onBillingFilter,
  expiryFilter,
  onExpiryFilter,
  rows,
  total,
  page,
  onPage,
  profileMeta,
  payments,
  expandedId,
  onExpanded,
}: {
  loading: boolean;
  segment: MerchantSegment;
  onSegment: (s: MerchantSegment) => void;
  segmentCounts: Record<MerchantSegment, number>;
  planFilter: PlanFilter;
  onPlanFilter: (v: PlanFilter) => void;
  billingFilter: BillingFilter;
  onBillingFilter: (v: BillingFilter) => void;
  expiryFilter: ExpiryFilter;
  onExpiryFilter: (v: ExpiryFilter) => void;
  rows: MerchantRow[];
  total: number;
  page: number;
  onPage: (p: number) => void;
  profileMeta: Map<string, { slug?: string | null; city?: string | null }>;
  payments: PaymentRecord[];
  expandedId: string | null;
  onExpanded: (id: string | null) => void;
}) {
  const segments: { id: MerchantSegment; label: string }[] = [
    { id: "all", label: "All" },
    { id: "active", label: "Paid active" },
    { id: "unpaid", label: "Unpaid" },
    { id: "pending", label: "Pending" },
    { id: "expired", label: "Expired" },
    { id: "refunded", label: "Refunded" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {segments.map((s) => (
          <FilterChip
            key={s.id}
            label={s.label}
            active={segment === s.id}
            onClick={() => onSegment(s.id)}
            count={segmentCounts[s.id]}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-4 p-4 rounded-2xl border border-slate-200 bg-white">
        <SelectFilter
          label="Plan"
          value={planFilter}
          onChange={(v) => onPlanFilter(v as PlanFilter)}
          options={PLAN_OPTIONS}
        />
        <SelectFilter
          label="Billing"
          value={billingFilter}
          onChange={(v) => onBillingFilter(v as BillingFilter)}
          options={[
            { value: "all", label: "All cycles" },
            { value: "monthly", label: "Monthly" },
            { value: "annual", label: "Annual" },
          ]}
        />
        <SelectFilter
          label="Expiry"
          value={expiryFilter}
          onChange={(v) => onExpiryFilter(v as ExpiryFilter)}
          options={[
            { value: "all", label: "Any expiry" },
            { value: "expiring_7d", label: "Expiring ≤7d" },
            { value: "expiring_30d", label: "Expiring ≤30d" },
            { value: "expired", label: "Already expired" },
          ]}
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <TableShell loading={loading} empty={!loading && total === 0}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[800px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 w-8" />
                  <th className="px-4 py-3 font-semibold">Merchant</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Cycle</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Expires</th>
                  <th className="px-4 py-3 font-semibold">Auto-renew</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const meta = profileMeta.get(m.businessId);
                  const expanded = expandedId === m.businessId;
                  const urgency = getExpiryUrgency(m.planExpiresAt);
                  const trail = paymentsForBusiness(payments, m.businessId).slice(0, 8);
                  return (
                    <Fragment key={m.businessId}>
                      <tr
                        className="border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer"
                        onClick={() => onExpanded(expanded ? null : m.businessId)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {expanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <MerchantNameLink
                            businessId={m.businessId}
                            name={m.businessName}
                            slug={meta?.slug}
                            city={meta?.city}
                          />
                          <p className="text-[11px] text-slate-500 mt-0.5 truncate max-w-[220px]">
                            {m.merchantEmail}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-800">{m.planName}</td>
                        <td className="px-4 py-3 capitalize text-slate-600">{m.billingCycle}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${lifecycleBadgeClass(m.lifecycle)}`}
                          >
                            {lifecycleLabel(m.lifecycle)}
                          </span>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <span
                            className={
                              urgency === "critical" || urgency === "expired"
                                ? "text-rose-600 font-medium"
                                : "text-slate-700"
                            }
                          >
                            {m.planExpiresAt ? formatDateTime(m.planExpiresAt) : "—"}
                          </span>
                          {m.planExpiresAt && (
                            <p className="text-[10px] text-slate-400 mt-0.5">
                              {daysUntilExpiry(m.planExpiresAt) ?? "—"}d
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {m.autoRenewEnabled ? (
                            <span className="text-emerald-700 font-medium">On</span>
                          ) : (
                            "Off"
                          )}
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={7} className="px-4 py-4">
                            <p className="text-[10px] font-semibold uppercase text-slate-400 mb-2">
                              Recent payment trail
                            </p>
                            <div className="grid gap-2">
                              {trail.length === 0 ? (
                                <p className="text-xs text-slate-500">No trail rows yet.</p>
                              ) : (
                                trail.map((p) => (
                                  <div
                                    key={p.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-white px-3 py-2"
                                  >
                                    <span className="text-xs text-slate-700">
                                      {formatDateTime(p.createdAt)} · {p.amountDisplay}
                                    </span>
                                    <span
                                      className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold ${statusBadgeClass(p.status)}`}
                                    >
                                      {paymentStatusLabel(p.status)}
                                    </span>
                                  </div>
                                ))
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TableShell>
        <PaginationBar
          page={page}
          pageSize={MERCHANT_PAGE_SIZE}
          total={total}
          onPage={onPage}
        />
      </div>
    </div>
  );
}

/* ─── Transactions ─── */

function TransactionsTab({
  loading,
  statusFilter,
  onStatusFilter,
  billingFilter,
  onBillingFilter,
  planFilter,
  onPlanFilter,
  typeFilter,
  onTypeFilter,
  dateFilter,
  onDateFilter,
  fromDate,
  toDate,
  onFromDate,
  onToDate,
  sort,
  onSort,
  rows,
  total,
  page,
  onPage,
  allPayments,
  profileMeta,
  expandedId,
  onExpanded,
}: {
  loading: boolean;
  statusFilter: StatusFilter;
  onStatusFilter: (v: StatusFilter) => void;
  billingFilter: BillingFilter;
  onBillingFilter: (v: BillingFilter) => void;
  planFilter: PlanFilter;
  onPlanFilter: (v: PlanFilter) => void;
  typeFilter: TypeFilter;
  onTypeFilter: (v: TypeFilter) => void;
  dateFilter: DateFilter;
  onDateFilter: (v: DateFilter) => void;
  fromDate: string;
  toDate: string;
  onFromDate: (v: string) => void;
  onToDate: (v: string) => void;
  sort: TxnSort;
  onSort: (v: TxnSort) => void;
  rows: PaymentRecord[];
  total: number;
  page: number;
  onPage: (p: number) => void;
  allPayments: PaymentRecord[];
  profileMeta: Map<string, { slug?: string | null; city?: string | null }>;
  expandedId: string | null;
  onExpanded: (id: string | null) => void;
}) {
  const statusChips: { id: StatusFilter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "completed", label: "Paid" },
    { id: "pending", label: "Pending" },
    { id: "failed", label: "Failed" },
    { id: "cancelled", label: "Cancelled" },
    { id: "attempted", label: "Abandoned" },
    { id: "refunded", label: "Refunded" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {statusChips.map((c) => (
          <FilterChip
            key={c.id}
            label={c.label}
            active={statusFilter === c.id}
            onClick={() => onStatusFilter(c.id)}
          />
        ))}
      </div>

      <div className="flex flex-wrap gap-4 p-4 rounded-2xl border border-slate-200 bg-white">
        <SelectFilter
          label="Plan"
          value={planFilter}
          onChange={(v) => onPlanFilter(v as PlanFilter)}
          options={PLAN_OPTIONS}
        />
        <SelectFilter
          label="Cycle"
          value={billingFilter}
          onChange={(v) => onBillingFilter(v as BillingFilter)}
          options={[
            { value: "all", label: "All" },
            { value: "monthly", label: "Monthly" },
            { value: "annual", label: "Annual" },
          ]}
        />
        <SelectFilter
          label="Type"
          value={typeFilter}
          onChange={(v) => onTypeFilter(v as TypeFilter)}
          options={[
            { value: "all", label: "All types" },
            { value: "one_time", label: "One-time / annual" },
            { value: "subscription_auth", label: "Mandate setup" },
            { value: "subscription_renewal", label: "Renewal" },
          ]}
        />
        <SelectFilter
          label="Date"
          value={dateFilter}
          onChange={(v) => {
            onDateFilter(v as DateFilter);
            onFromDate("");
            onToDate("");
          }}
          options={[
            { value: "all", label: "All time" },
            { value: "today", label: "Today" },
            { value: "7d", label: "Last 7 days" },
            { value: "30d", label: "Last 30 days" },
            { value: "mtd", label: "Month to date" },
            { value: "90d", label: "Last 90 days" },
          ]}
        />
        <SelectFilter
          label="Sort"
          value={sort}
          onChange={(v) => onSort(v as TxnSort)}
          options={[
            { value: "date_desc", label: "Newest first" },
            { value: "date_asc", label: "Oldest first" },
            { value: "amount_desc", label: "Amount high→low" },
            { value: "amount_asc", label: "Amount low→high" },
          ]}
        />
        <div className="flex gap-2 items-end">
          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase text-slate-400">From</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                onFromDate(e.target.value);
                onDateFilter("all");
              }}
              className="px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[10px] font-semibold uppercase text-slate-400">To</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                onToDate(e.target.value);
                onDateFilter("all");
              }}
              className="px-3 py-2 border border-slate-200 rounded-xl text-xs"
            />
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <TableShell loading={loading} empty={!loading && total === 0}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3 w-8" />
                  <th className="px-4 py-3 font-semibold">When</th>
                  <th className="px-4 py-3 font-semibold">Merchant</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const meta = profileMeta.get(p.businessId);
                  const expanded = expandedId === p.id;
                  const reason = paymentStatusReason(p, allPayments);
                  return (
                    <Fragment key={p.id}>
                      <tr
                        className="border-b border-slate-100 hover:bg-slate-50/80 cursor-pointer"
                        onClick={() => onExpanded(expanded ? null : p.id)}
                      >
                        <td className="px-4 py-3 text-slate-400">
                          {expanded ? (
                            <ChevronDown className="w-4 h-4" />
                          ) : (
                            <ChevronRight className="w-4 h-4" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700 whitespace-nowrap">
                          {formatDateTime(p.createdAt)}
                        </td>
                        <td className="px-4 py-3">
                          <MerchantNameLink
                            businessId={p.businessId}
                            name={p.businessName}
                            slug={meta?.slug}
                            city={meta?.city}
                            className="text-xs"
                          />
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {p.planName}
                          <span className="text-slate-400 ml-1 capitalize">({p.billingCycle})</span>
                        </td>
                        <td className="px-4 py-3 font-semibold tabular-nums text-slate-900">
                          {p.amountDisplay}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-semibold ${statusBadgeClass(p.status)}`}
                          >
                            {paymentStatusLabel(p.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-600">
                          {paymentTypeLabel(p.paymentType)}
                        </td>
                      </tr>
                      {expanded && (
                        <tr className="bg-slate-50/50">
                          <td colSpan={7} className="px-4 py-4 space-y-3">
                            {reason && (
                              <p className="text-xs text-slate-600 flex items-start gap-2">
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                                {reason}
                              </p>
                            )}
                            <div className="grid sm:grid-cols-3 gap-4">
                              <div>
                                <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">
                                  Payment ID
                                </p>
                                <CopyableId value={p.paymentId} label="payment" />
                              </div>
                              <div>
                                <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">
                                  Order ID
                                </p>
                                <CopyableId value={p.orderId} label="order" />
                              </div>
                              <div>
                                <p className="text-[10px] uppercase font-semibold text-slate-400 mb-1">
                                  Subscription ID
                                </p>
                                <CopyableId value={p.subscriptionId} label="subscription" />
                              </div>
                            </div>
                            <p className="text-[10px] text-slate-400 font-mono">
                              Record {p.id} · Business {p.businessId}
                              {p.source ? ` · ${p.source}` : ""}
                            </p>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </TableShell>
        <PaginationBar page={page} pageSize={TXN_PAGE_SIZE} total={total} onPage={onPage} />
      </div>
    </div>
  );
}

/* ─── Insights ─── */

function InsightsTab({
  analytics,
  conversion,
  planMatrix,
  opens,
  payments,
  profileMeta,
  onOpenTxn,
}: {
  analytics: ReturnType<typeof computePaymentAnalytics>;
  conversion: {
    completed: number;
    opens: number;
    rate: number;
    failed: number;
    cancelled: number;
    attempted: number;
    stuck: number;
  };
  planMatrix: {
    preset: (typeof MERCHANT_PLAN_PRESETS)[number];
    revenue: number;
    count: number;
    active: number;
  }[];
  opens: {
    stuck: PaymentRecord[];
    failed: PaymentRecord[];
    cancelled: PaymentRecord[];
    attempted: PaymentRecord[];
  };
  payments: PaymentRecord[];
  profileMeta: Map<string, { slug?: string | null; city?: string | null }>;
  onOpenTxn: (id: string) => void;
}) {
  const monthlyVsAnnual = [
    { label: "Monthly", value: analytics.monthlyRevenuePaise / 100 },
    { label: "Annual", value: analytics.annualRevenuePaise / 100 },
  ];

  const topByRevenue = [...planMatrix]
    .filter((r) => r.revenue > 0)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);
  const topByCount = [...planMatrix]
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const issueRows = [
    ...opens.stuck.map((p) => ({ ...p, kind: "Stuck pending" as const })),
    ...opens.failed.map((p) => ({ ...p, kind: "Failed" as const })),
  ].slice(0, 15);

  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <StatCard
          label="Checkout conversion"
          value={`${conversion.rate}%`}
          sub={`${conversion.completed} paid vs ${conversion.opens} non-completed`}
          icon={TrendingUp}
          accent="emerald"
        />
        <StatCard
          label="Monthly revenue share"
          value={formatAmountInr(analytics.monthlyRevenuePaise)}
          sub="Completed txns"
          icon={Wallet}
        />
        <StatCard
          label="Annual revenue share"
          value={formatAmountInr(analytics.annualRevenuePaise)}
          icon={Wallet}
          accent="sky"
        />
        <StatCard
          label="Genuine opens"
          value={analytics.opensCount}
          sub="Needs ops attention"
          icon={AlertCircle}
          accent="amber"
        />
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-4">Plan × cycle revenue matrix</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-100 text-[10px] uppercase text-slate-500">
                <th className="text-left py-2 pr-4 font-semibold">Plan</th>
                <th className="text-right py-2 px-3 font-semibold">Revenue</th>
                <th className="text-right py-2 px-3 font-semibold">Subscriptions</th>
                <th className="text-right py-2 pl-3 font-semibold">Active now</th>
              </tr>
            </thead>
            <tbody>
              {planMatrix.map(({ preset, revenue, count, active }) => (
                <tr key={preset.id} className="border-b border-slate-50">
                  <td className="py-2.5 pr-4 font-medium text-slate-800">{preset.label}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                    {formatAmountInr(revenue)}
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums">{count}</td>
                  <td className="py-2.5 pl-3 text-right tabular-nums text-emerald-700">{active}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="grid lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Monthly vs annual (INR)</h3>
          <AdminBarChart
            data={monthlyVsAnnual.map((d) => ({
              label: d.label,
              values: { rev: d.value },
            }))}
            series={[{ key: "rev", label: "Revenue", color: "#0ea5e9" }]}
            mode="single"
            height={180}
            formatValue={(n) => `₹${Math.round(n).toLocaleString("en-IN")}`}
          />
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Funnel breakdown</h3>
          <ul className="space-y-2 text-xs text-slate-700">
            <li className="flex justify-between">
              <span>Completed</span>
              <span className="font-semibold tabular-nums">{conversion.completed}</span>
            </li>
            <li className="flex justify-between">
              <span>Failed</span>
              <span className="font-semibold tabular-nums text-rose-600">
                {conversion.failed}
              </span>
            </li>
            <li className="flex justify-between">
              <span>Cancelled</span>
              <span className="font-semibold tabular-nums">{conversion.cancelled}</span>
            </li>
            <li className="flex justify-between">
              <span>Abandoned (later paid)</span>
              <span className="font-semibold tabular-nums">{conversion.attempted}</span>
            </li>
            <li className="flex justify-between">
              <span>Stuck pending</span>
              <span className="font-semibold tabular-nums text-amber-700">
                {conversion.stuck}
              </span>
            </li>
          </ul>
        </section>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Top plans by revenue</h3>
          <ol className="space-y-2 text-xs">
            {topByRevenue.length === 0 ? (
              <li className="text-slate-500">No paid revenue yet.</li>
            ) : (
              topByRevenue.map((r, i) => (
                <li key={r.preset.id} className="flex justify-between gap-2">
                  <span>
                    {i + 1}. {r.preset.label}
                  </span>
                  <span className="font-semibold tabular-nums">{formatAmountInr(r.revenue)}</span>
                </li>
              ))
            )}
          </ol>
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Top plans by merchant count</h3>
          <ol className="space-y-2 text-xs">
            {topByCount.length === 0 ? (
              <li className="text-slate-500">No subscriptions yet.</li>
            ) : (
              topByCount.map((r, i) => (
                <li key={r.preset.id} className="flex justify-between gap-2">
                  <span>
                    {i + 1}. {r.preset.label}
                  </span>
                  <span className="font-semibold tabular-nums">{r.count}</span>
                </li>
              ))
            )}
          </ol>
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="text-sm font-semibold text-slate-900">Opens & tracking</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Stuck pending and recent failures — click to jump to transaction detail
          </p>
        </div>
        {issueRows.length === 0 ? (
          <p className="p-8 text-sm text-slate-500 text-center">No open payment issues right now.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {issueRows.map((p) => {
              const meta = profileMeta.get(p.businessId);
              return (
                <li key={`${p.kind}-${p.id}`}>
                  <button
                    type="button"
                    onClick={() => onOpenTxn(p.id)}
                    className="w-full text-left px-5 py-3 hover:bg-slate-50 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">
                        {p.kind} ·{" "}
                        <MerchantNameLink
                          businessId={p.businessId}
                          name={p.businessName}
                          slug={meta?.slug}
                          city={meta?.city}
                          className="inline text-xs"
                        />
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {p.amountDisplay} · {formatDateTime(p.createdAt)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}