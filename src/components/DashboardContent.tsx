"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  FileText,
  Layers,
  Lock,
  LogOut,
  MoreHorizontal,
  Shield,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from "lucide-react";
import { formatActivityDate, formatActivityTime, formatSessionLength, parseFinderbTimestamp } from "../lib/formatDateTime";
import {
  createdInRange,
  dashboardRangeBounds,
  istTodayIso,
  rangeBuckets,
  type DashboardRangePreset,
} from "../lib/dashboardDateRange";
import { readOnboardSource } from "../lib/onboardSource";
import type { DashboardStats } from "../lib/dashboardStats";
import type { MerchantRequest } from "../lib/merchantRequest";
import AdminBarChart from "./AdminBarChart";
import AdminTodoPanel from "./AdminTodoPanel";
import EcosystemHealth from "./EcosystemHealth";

type ActivityItem = {
  id: string;
  type: "user" | "merchant" | "lead";
  title: string;
  description: string;
  timestamp: string;
  faceName?: string;
  imageUrl?: string | null;
};

function ActivityFace({ activity }: { activity: ActivityItem }) {
  const photo = /^https?:\/\//i.test(activity.imageUrl?.trim() || "")
    ? activity.imageUrl!.trim()
    : "";
  const [failed, setFailed] = useState(false);
  const tone =
    activity.type === "user"
      ? "!bg-sky-50 !text-sky-700 !border-sky-100"
      : activity.type === "merchant"
        ? "!bg-emerald-50 !text-emerald-700 !border-emerald-100"
        : "!bg-amber-50 !text-amber-700 !border-amber-100";
  const label = (activity.faceName || activity.type).trim();
  const initials = label
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || activity.type.slice(0, 1).toUpperCase();
  if (photo && !failed) {
    return (
      <span className={`admin-avatar shrink-0 !h-8 !w-8 overflow-hidden p-0 ${tone}`}>
        <img src={photo} alt="" className="h-full w-full object-cover" onError={() => setFailed(true)} />
      </span>
    );
  }
  return (
    <div className={`admin-avatar shrink-0 !h-8 !w-8 text-[10px] ${tone}`}>
      {initials}
    </div>
  );
}

type LoginLog = {
  id: string;
  admin_email: string;
  login_time: string;
};

function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent,
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: "primary" | "emerald" | "sky" | "amber" | "rose" | "slate";
  onClick?: () => void;
}) {
  const styles = {
    primary: { kpi: "admin-kpi-primary", icon: "bg-orange-600 text-white" },
    emerald: { kpi: "admin-kpi-success", icon: "bg-emerald-500 text-white" },
    sky: { kpi: "admin-kpi-neutral", icon: "bg-slate-600 text-white" },
    amber: { kpi: "admin-kpi-secondary", icon: "bg-amber-500 text-white" },
    rose: { kpi: "admin-kpi-secondary", icon: "bg-rose-500 text-white" },
    slate: { kpi: "admin-kpi-neutral", icon: "bg-slate-500 text-white" },
  }[accent];

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`admin-kpi ${styles.kpi} text-left w-full group ${onClick ? "cursor-pointer" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="admin-kpi-label">{label}</p>
          <p className="admin-kpi-value">{value}</p>
          {sub && <p className="admin-kpi-meta">{sub}</p>}
        </div>
        <div className={`p-1.5 rounded-lg ${styles.icon}`}>
          <Icon className="w-3.5 h-3.5" />
        </div>
      </div>
    </Wrapper>
  );
}

function MiniMetric({
  label,
  value,
  hint,
  onClick,
}: {
  label: string;
  value: string | number;
  hint?: string;
  onClick?: () => void;
}) {
  const className =
    "rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left w-full hover:border-slate-300 hover:bg-slate-50 transition-colors";
  const body = (
    <>
      <p className="text-[11px] font-medium text-slate-500">{label}</p>
      <p className="text-lg font-semibold text-slate-900 mt-0.5 tabular-nums tracking-tight leading-none">
        {value}
      </p>
      {hint && (
        <p className="text-[11px] text-slate-500 mt-1 font-normal leading-snug">
          {hint}
        </p>
      )}
    </>
  );
  if (!onClick) return <div className={className}>{body}</div>;
  return (
    <button type="button" onClick={onClick} className={className}>
      {body}
    </button>
  );
}

function QuickLink({
  label,
  description,
  icon: Icon,
  onClick,
  badge,
}: {
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  onClick: () => void;
  badge?: string | number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-left hover:border-slate-300 hover:bg-slate-50 transition-colors w-full"
    >
      <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-orange-50 group-hover:text-orange-700 transition-colors">
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-slate-900">{label}</p>
          {badge !== undefined && (
            <span className="px-2 py-0.5 rounded-full bg-zinc-100 text-zinc-950 text-[10px] font-bold tabular-nums">
              {badge}
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-500 mt-0.5">{description}</p>
      </div>
      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-zinc-950 shrink-0" />
    </button>
  );
}

const ATTENTION_COUNTS = [
  { tab: "Leads", label: "Leads", hint: "Waiting, last 7 days", key: "openLeads" },
  { tab: "Reported Businesses", label: "Reported businesses", hint: "Still listed", key: "reportedBusinesses" },
  { tab: "Reviews", label: "Reviews", hint: "Open reports", key: "reviews" },
  { tab: "Change Requests", label: "Change requests", hint: "Waiting", key: "changeRequests" },
  { tab: "Ownership Requests", label: "Ownership", hint: "Waiting", key: "ownershipRequests" },
  { tab: "Ads Request", label: "Ads", hint: "Waiting", key: "adsRequests" },
  { tab: "Paid Positioning Requests", label: "Paid positioning", hint: "Open", key: "paidPositioning" },
  { tab: "Job Reports", label: "Job reports", hint: "Waiting", key: "jobReports" },
] as const;

export function attentionCountsFor(
  counts: Record<(typeof ATTENTION_COUNTS)[number]["key"], number>,
  canAccessTab: (tab: string) => boolean,
) {
  return ATTENTION_COUNTS.filter((item) => canAccessTab(item.tab)).map((item) => ({
    tab: item.tab,
    label: item.label,
    hint: item.hint,
    count: counts[item.key] || 0,
  }));
}

const RANGE_OPTIONS: { id: DashboardRangePreset; label: string }[] = [
  { id: "this-week", label: "This week" },
  { id: "last-week", label: "Last week" },
  { id: "this-month", label: "This month" },
  { id: "last-month", label: "Last month" },
  { id: "custom", label: "Custom dates" },
];

function DashboardRangeControl({
  preset,
  from,
  to,
  onPreset,
  onFrom,
  onTo,
}: {
  preset: DashboardRangePreset;
  from: string;
  to: string;
  onPreset: (preset: DashboardRangePreset) => void;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        className="admin-input !w-auto !py-1.5 text-xs"
        value={preset}
        onChange={(event) => onPreset(event.target.value as DashboardRangePreset)}
        aria-label="Date range"
      >
        {RANGE_OPTIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {preset === "custom" ? (
        <>
          <input
            type="date"
            className="admin-input !w-auto !py-1.5 text-xs"
            value={from}
            max={to}
            onChange={(event) => onFrom(event.target.value)}
            aria-label="From date"
          />
          <input
            type="date"
            className="admin-input !w-auto !py-1.5 text-xs"
            value={to}
            min={from}
            onChange={(event) => onTo(event.target.value)}
            aria-label="To date"
          />
        </>
      ) : null}
    </div>
  );
}

export default function DashboardContent({
  setActiveTab,
  merchantRequests,
  handleApprove,
  handleReject,
  onSnooze,
  signupUsers,
  signupBusinesses,
  recentActivities,
  stats,
  sessionStartedAt,
  adminName,
  adminAvatar,
  adminEmail,
  adminRole,
  onLock,
  onSignOut,
  loginLogs,
  maintenanceMode,
  canViewFinancialData,
  canAccessTab,
  canEditListings,
  canViewListingsQueue,
  canViewLoginLogs,
  queueCounts,
  todos,
  todosReady,
  onOpenTodo,
  onOpenTodoBoard,
}: {
  setActiveTab: (tab: string) => void;
  merchantRequests: MerchantRequest[];
  handleApprove: (req: MerchantRequest) => void | Promise<void>;
  handleReject: (req: MerchantRequest) => void | Promise<void>;
  onSnooze: (req: MerchantRequest) => void;
  signupUsers: { createdAt?: string | null }[];
  signupBusinesses: { createdAt?: string | null; onboardSource?: unknown; onboard_source?: unknown }[];
  recentActivities: ActivityItem[];
  stats: DashboardStats;
  sessionStartedAt: string | null;
  adminName: string;
  adminAvatar?: string | null;
  adminEmail?: string | null;
  adminRole: string;
  onLock: () => void;
  onSignOut: () => void;
  loginLogs: LoginLog[];
  maintenanceMode: boolean;
  canViewFinancialData: boolean;
  canAccessTab: (tab: string) => boolean;
  canEditListings: boolean;
  canViewListingsQueue: boolean;
  canViewLoginLogs: boolean;
  queueCounts: {
    reviews: number;
    changeRequests: number;
    ownershipRequests: number;
    jobReports: number;
    adsRequests: number;
    openLeads: number;
    reportedBusinesses: number;
    paidPositioning: number;
  };
  todos: {
    id: string;
    tab: string;
    title: string;
    detail: string;
    targetId: string | null;
    waitingSince: string | null;
    kind: string;
  }[];
  todosReady: boolean;
  onOpenTodo: (item: {
    tab: string;
    targetId: string | null;
    kind: string;
  }) => void;
  onOpenTodoBoard: () => void;
}) {
  const [showRevenue, setShowRevenue] = useState(false);
  const [activityFilter, setActivityFilter] = useState<
    "all" | "user" | "merchant" | "lead"
  >("all");

  const todayIso = istTodayIso();
  const [joinedPreset, setJoinedPreset] = useState<DashboardRangePreset>("this-week");
  const [joinedFrom, setJoinedFrom] = useState(todayIso);
  const [joinedTo, setJoinedTo] = useState(todayIso);
  const [signupPreset, setSignupPreset] = useState<DashboardRangePreset>("this-week");
  const [signupFrom, setSignupFrom] = useState(todayIso);
  const [signupTo, setSignupTo] = useState(todayIso);

  const joinedRange = useMemo(
    () => dashboardRangeBounds(joinedPreset, { from: joinedFrom, to: joinedTo }),
    [joinedPreset, joinedFrom, joinedTo],
  );
  const signupRange = useMemo(
    () => dashboardRangeBounds(signupPreset, { from: signupFrom, to: signupTo }),
    [signupPreset, signupFrom, signupTo],
  );
  const joinedView = useMemo(() => {
    let self = 0;
    let admin = 0;
    let unknown = 0;
    const buckets = rangeBuckets(joinedRange.start, joinedRange.end).map((bucket) => ({
      ...bucket,
      self: 0,
      admin: 0,
    }));
    for (const business of signupBusinesses) {
      const created = parseFinderbTimestamp(business.createdAt);
      if (!created || created.getTime() < joinedRange.start.getTime() || created.getTime() >= joinedRange.end.getTime()) {
        continue;
      }
      const source = readOnboardSource(business);
      if (source === "self") self += 1;
      else if (source === "admin") admin += 1;
      else unknown += 1;
      const bucket = buckets.find((item) => created.getTime() >= item.start && created.getTime() < item.end);
      if (!bucket || (source !== "self" && source !== "admin")) continue;
      if (source === "self") bucket.self += 1;
      else bucket.admin += 1;
    }
    return { self, admin, unknown, buckets };
  }, [signupBusinesses, joinedRange]);
  const signupView = useMemo(() => {
    const buckets = rangeBuckets(signupRange.start, signupRange.end).map((bucket) => ({
      ...bucket,
      users: 0,
      merchants: 0,
    }));
    const place = (value: string | null | undefined, key: "users" | "merchants") => {
      const created = parseFinderbTimestamp(value);
      if (!created) return;
      const bucket = buckets.find((item) => created.getTime() >= item.start && created.getTime() < item.end);
      if (bucket) bucket[key] += 1;
    };
    for (const user of signupUsers) place(user.createdAt, "users");
    for (const business of signupBusinesses) place(business.createdAt, "merchants");
    const users = signupUsers.filter((user) => createdInRange(user.createdAt, signupRange.start, signupRange.end)).length;
    const merchants = signupBusinesses.filter((business) =>
      createdInRange(business.createdAt, signupRange.start, signupRange.end),
    ).length;
    const peak = buckets.reduce(
      (best, day) => (day.users + day.merchants > best.total ? { label: day.label, total: day.users + day.merchants } : best),
      { label: buckets[0]?.label || "—", total: 0 },
    );
    return { users, merchants, buckets, peak };
  }, [signupUsers, signupBusinesses, signupRange]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const startedMs = sessionStartedAt ? Date.parse(sessionStartedAt) : Number.NaN;
  const sessionStartLabel = Number.isFinite(startedMs)
    ? new Date(startedMs).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      })
    : "—";
  const sessionLengthLabel = Number.isFinite(startedMs)
    ? formatSessionLength(nowMs - startedMs)
    : "—";
  const [photoFailed, setPhotoFailed] = useState(false);
  const photo = /^https?:\/\//i.test(adminAvatar?.trim() || "") && !photoFailed
    ? adminAvatar!.trim()
    : "";
  const initials = adminName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "A";
  const roleKey =
    adminRole === "developer" || adminRole === "controller" || adminRole === "super_admin"
      ? adminRole
      : "admin";
  const roleClass =
    roleKey === "developer"
      ? "admin-role-badge normal-case admin-role-badge-developer"
      : roleKey === "controller"
        ? "admin-role-badge capitalize admin-role-badge-controller"
        : roleKey === "super_admin"
          ? "admin-role-badge capitalize admin-role-badge-super"
          : "admin-role-badge capitalize admin-role-badge-admin";
  const roleLabel = adminRole === "developer" ? "developer" : adminRole.replace(/_/g, " ") || "Admin";
  const openEcosystem = () => {
    document.getElementById("finderb-ecosystem")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const [menuOpen, setMenuOpen] = useState(false);
  const [lockGuideOpen, setLockGuideOpen] = useState(false);
  const [lockCopied, setLockCopied] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const lockEmail = String(adminEmail || "").trim().toLowerCase();
  const lockUrl = lockEmail
    ? `https://admin.finderb.com/${encodeURIComponent(lockEmail)}/lock`
    : "";
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onPointer);
    };
  }, [menuOpen]);
  useEffect(() => {
    if (!lockGuideOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLockGuideOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [lockGuideOpen]);

  const filteredActivities = useMemo(() => {
    if (activityFilter === "all") return recentActivities;
    return recentActivities.filter((a) => a.type === activityFilter);
  }, [recentActivities, activityFilter]);

  const activityCounts = useMemo(
    () => ({
      all: recentActivities.length,
      user: recentActivities.filter((a) => a.type === "user").length,
      merchant: recentActivities.filter((a) => a.type === "merchant").length,
      lead: recentActivities.filter((a) => a.type === "lead").length,
    }),
    [recentActivities],
  );

  return (
    <div className="space-y-4">
      <section className="dash-hello">
        <div className="dash-hello-person">
          {photo ? (
            <img
              src={photo}
              alt=""
              className="dash-hello-photo"
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <span className="dash-hello-photo dash-hello-initials" aria-hidden>{initials}</span>
          )}
          <div className="min-w-0">
            <h1 className="dash-hello-name">{adminName}</h1>
            <span className={roleClass}>
              {roleKey === "developer" ? (
                <svg className="admin-role-badge-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 8L4 12l4 4M16 8l4 4-4 4" />
                </svg>
              ) : (
                <span className="admin-role-badge-dot" aria-hidden />
              )}
              {roleLabel}
            </span>
          </div>
        </div>
        <div className="dash-hello-side">
          <div className="dash-hello-facts">
            <div className="dash-hello-live">
              <span className={`dash-hello-status${maintenanceMode ? " is-warn" : ""}`}>
                <i />
                {maintenanceMode ? "Maintenance" : "Platform active"}
              </span>
              <span className="dash-hello-health">
                Platform Health
                <button type="button" onClick={openEcosystem} aria-label="Open FinderB website health">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M3 12h18M12 3c2.4 2.5 3.6 5.6 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.6-3.6-9s1.2-6.5 3.6-9z" />
                  </svg>
                </button>
                <button type="button" onClick={openEcosystem} aria-label="Open FinderB Play Store health">
                  <svg viewBox="0 0 24 24" aria-hidden>
                    <path fill="#4285F4" d="M4 3.4v17.2l9.2-8.6L4 3.4z" />
                    <path fill="#34A853" d="M13.2 12 4 20.6l11.2-6.4-2-2.2z" />
                    <path fill="#FBBC04" d="M4 3.4 15.2 9.8l-2 2.2L4 3.4z" />
                    <path fill="#EA4335" d="M15.2 9.8 19.4 12c.8.4.8 1.6 0 2.1L15.2 16.4 13.2 12l2-2.2z" />
                  </svg>
                </button>
              </span>
            </div>
            <span className="dash-hello-rule" aria-hidden />
            <span>Started <strong>{sessionStartLabel}</strong></span>
            <span className="dash-hello-rule" aria-hidden />
            <span className="dash-hello-timer">Session <strong>{sessionLengthLabel}</strong></span>
          </div>
          <button
            type="button"
            className="dash-hello-locklink"
            onClick={() => {
              setLockCopied(false);
              setLockGuideOpen(true);
            }}
          >
            Generate Lock link
          </button>
          <div className="dash-hello-menu" ref={menuRef}>
            <button
              type="button"
              className="dash-hello-more"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              aria-label="Session menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <MoreHorizontal aria-hidden />
            </button>
            {menuOpen ? (
              <div className="dash-hello-pop" role="menu">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    onLock();
                  }}
                >
                  <Lock aria-hidden />
                  Lock system<span className="admin-lock-shortcut"> (Ctrl L)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="is-danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                >
                  <LogOut aria-hidden />
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {lockGuideOpen ? (
        <div className="dash-lock-modal" role="dialog" aria-modal="true" aria-labelledby="dash-lock-title">
          <button type="button" className="dash-lock-backdrop" aria-label="Close" onClick={() => setLockGuideOpen(false)} />
          <div className="dash-lock-card">
            <h2 id="dash-lock-title">Lock this panel</h2>
            <p>
              Open the link and enter this account’s panel PIN. Every open panel for the account locks.
              If the lock cannot be saved, those sessions are signed out.
            </p>
            <p className="admin-lock-desktop">
              On a desktop you can also press Ctrl+L while the panel is open, or choose Lock system in the menu.
              Locking from another device uses this link.
            </p>
            {lockUrl ? (
              <p className="dash-lock-url">{lockUrl}</p>
            ) : (
              <p className="dash-lock-url">This session has no email, so a lock link cannot be made.</p>
            )}
            <div className="dash-lock-actions">
              <button
                type="button"
                disabled={!lockUrl}
                onClick={() => {
                  if (!lockUrl) return;
                  void navigator.clipboard.writeText(lockUrl).then(() => {
                    setLockCopied(true);
                  });
                }}
              >
                {lockCopied ? "Copied" : "Copy link"}
              </button>
              <button type="button" onClick={() => setLockGuideOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <AdminTodoPanel
        todos={todos}
        todosReady={todosReady}
        layout="compact"
        onOpenTodo={onOpenTodo}
        onOpenBoard={onOpenTodoBoard}
        attention={attentionCountsFor(queueCounts, canAccessTab)}
        onOpenTab={setActiveTab}
      />

      {/* Primary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {canAccessTab("Users") && (
          <StatCard
            label="Registered users"
            value={stats.users.total.toLocaleString()}
            sub={`+${stats.users.weekNew} this week · ${stats.users.todayNew} today`}
            icon={Users}
            accent="sky"
            onClick={() => setActiveTab("Users")}
          />
        )}
        {canAccessTab("Merchants") && (
          <StatCard
            label="Active partners"
            value={stats.merchants.total.toLocaleString()}
            sub={`${stats.merchants.activeListings} live listings · ${stats.merchants.verified} verified`}
            icon={Building2}
            accent="emerald"
            onClick={() => setActiveTab("Merchants")}
          />
        )}
        {canAccessTab("Leads") && (
          <StatCard
            label="Total leads"
            value={stats.leads.total.toLocaleString()}
            sub={`+${stats.leads.weekNew} this week · ${stats.leads.profile} profile`}
            icon={Zap}
            accent="amber"
            onClick={() => setActiveTab("Leads")}
          />
        )}
        {(canAccessTab("Users") || canAccessTab("Merchants")) && (
          <StatCard
            label="Weekly sign-ups"
            value={stats.weekSignups.total.toLocaleString()}
            sub={`${stats.weekSignups.users} users · ${stats.weekSignups.merchants} partners`}
            icon={UserPlus}
            accent="primary"
            onClick={() =>
              setActiveTab(canAccessTab("Users") ? "Users" : "Merchants")
            }
          />
        )}
      </div>

      {canAccessTab("Merchants") && (
        <section className="admin-card p-4">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-3">
            <div>
              <h2 className="admin-card-title">How businesses joined</h2>
              <p className="admin-card-description">
                Self registration versus profiles created in this panel
                {joinedView.self + joinedView.admin > 0
                  ? ` · ${joinedView.self} self and ${joinedView.admin} by admin · ${joinedRange.label}`
                  : ` · ${joinedRange.label}`}
              </p>
            </div>
            <DashboardRangeControl
              preset={joinedPreset}
              from={joinedFrom}
              to={joinedTo}
              onPreset={setJoinedPreset}
              onFrom={setJoinedFrom}
              onTo={setJoinedTo}
            />
            <button
              type="button"
              onClick={() => setActiveTab("Merchants")}
              className="text-xs font-medium text-orange-700 hover:underline"
            >
              Open merchants
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setActiveTab("Merchants")}
              className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-left hover:bg-slate-50"
            >
              <p className="text-[11px] font-medium text-slate-500">Self registered</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                {joinedView.self.toLocaleString()}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("Merchants")}
              className="rounded-lg border border-slate-200 bg-white px-3 py-3 text-left hover:bg-slate-50"
            >
              <p className="text-[11px] font-medium text-slate-500">Added by admin</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                {joinedView.admin.toLocaleString()}
              </p>
            </button>
          </div>
          {joinedView.self + joinedView.admin > 0 && (
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100 flex">
              <div
                className="h-full bg-orange-600"
                style={{
                  width: `${(joinedView.self / (joinedView.self + joinedView.admin)) * 100}%`,
                }}
              />
              <div className="h-full flex-1 bg-amber-400" />
            </div>
          )}
          {joinedView.unknown > 0 && (
            <p className="mt-2 text-[11px] text-slate-500">
              {joinedView.unknown.toLocaleString()} listings in this range have no origin saved.
            </p>
          )}
          <div className="mt-4">
            <p className="mb-2 text-[11px] font-medium text-slate-500">
              {joinedRange.label} · orange is self registered, amber is added by admin
            </p>
            <AdminBarChart
              height={180}
              data={joinedView.buckets.map((week) => ({
                label: week.label,
                values: { self: week.self, admin: week.admin },
              }))}
              series={[
                { key: "self", label: "Self registered", color: "#ea580c" },
                { key: "admin", label: "Added by admin", color: "#f59e0b" },
              ]}
            />
          </div>
        </section>
      )}

      {/* Secondary stats row */}
      <div
        className={`grid grid-cols-2 gap-3 ${
          canViewFinancialData ? "sm:grid-cols-3 lg:grid-cols-6" : ""
        }`}
      >
        {canViewListingsQueue && (
          <MiniMetric
            label="Awaiting listing review"
            value={stats.merchants.pendingKyc}
            hint="Pending admin approval"
            onClick={() => setActiveTab("Merchants")}
          />
        )}
        {canViewFinancialData && (
          <>
            <MiniMetric
              label="Paid partners"
              value={stats.merchants.paid}
              hint="Completed payment"
              onClick={() => setActiveTab("Payments & Subscriptions")}
            />
            <MiniMetric
              label="Payment success"
              value={`${stats.payments.successRate}%`}
              hint="Of all attempts"
              onClick={() => setActiveTab("Payments & Subscriptions")}
            />
            <MiniMetric
              label="Active subs"
              value={stats.payments.activeSubscriptions}
              hint="Razorpay active"
              onClick={() => setActiveTab("Payments & Subscriptions")}
            />
            <MiniMetric
              label="Payment issues"
              value={stats.payments.opensCount}
              hint="Failed or stuck"
              onClick={() => setActiveTab("Payments & Subscriptions")}
            />
          </>
        )}
        {canAccessTab("Categories") && (
          <MiniMetric
            label="Category & Business Rankings"
            value={stats.content.categories}
            hint={`${stats.content.blogs} blogs · ${stats.content.jobs} jobs`}
            onClick={() => setActiveTab("Categories")}
          />
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
        {/* Growth chart */}
        <div
          className={`admin-card overflow-hidden ${
            canViewFinancialData ? "xl:col-span-8" : "xl:col-span-12"
          }`}
        >
          <div className="admin-card-header !flex-wrap !items-end gap-3">
            <div className="min-w-[12rem] flex-1">
              <h3 className="admin-card-title flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-orange-600" />
                New registrations
              </h3>
              <p className="admin-card-description">
                {signupRange.label} · peak {signupView.peak.label} ({signupView.peak.total})
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              <DashboardRangeControl
                preset={signupPreset}
                from={signupFrom}
                to={signupTo}
                onPreset={setSignupPreset}
                onFrom={setSignupFrom}
                onTo={setSignupTo}
              />
              <div className="flex gap-3 text-[11px] text-slate-500 font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-700" />
                  Users ({signupView.users})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-orange-600" />
                  Partners ({signupView.merchants})
                </span>
              </div>
            </div>
          </div>
          <div className="px-3 pt-2 pb-3">
            <AdminBarChart
              height={200}
              series={[
                { key: "users", label: "Users", color: "#334155" },
                { key: "merchants", label: "Partners", color: "#ea580c" },
              ]}
              data={signupView.buckets.map((d) => ({
                label: d.label,
                values: { users: d.users, merchants: d.merchants },
              }))}
            />
            <div className="mt-2 pt-3 border-t border-slate-100 grid grid-cols-3 gap-3 px-1">
              {[
                { label: "Leads (7d)", value: stats.leads.weekNew },
                { label: "Category leads", value: stats.leads.category },
                { label: "Profile leads", value: stats.leads.profile },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => canAccessTab("Leads") && setActiveTab("Leads")}
                  className="text-left rounded-md hover:bg-slate-50 px-1 py-0.5"
                >
                  <p className="text-[10px] text-slate-400 uppercase tracking-wider font-bold">
                    {item.label}
                  </p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">
                    {item.value}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Plan mix is financial/subscription data. */}
        {canViewFinancialData && (
          <div className="xl:col-span-4 admin-card p-4">
            <h3 className="admin-card-title flex items-center gap-2">
              <Layers className="w-4 h-4 text-orange-600" />
              Partner plan mix
            </h3>
            <p className="admin-card-description mb-3">
              Active partner subscriptions
            </p>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {[
                { label: "Starter", count: stats.plans.starter, color: "bg-slate-400" },
                {
                  label: "Growth — Monthly",
                  count: stats.plans.growth_monthly,
                  color: "bg-orange-600",
                },
                {
                  label: "Growth — Annual",
                  count: stats.plans.growth_annual,
                  color: "bg-orange-500",
                },
                { label: "Pro — Monthly", count: stats.plans.pro_monthly, color: "bg-slate-600" },
                { label: "Pro — Annual", count: stats.plans.pro_annual, color: "bg-slate-700" },
                {
                  label: "Priority Plus — Monthly",
                  count: stats.plans.priority_plus_monthly,
                  color: "bg-violet-600",
                },
                {
                  label: "Priority Plus — Annual",
                  count: stats.plans.priority_plus_annual,
                  color: "bg-violet-500",
                },
              ].map((plan) => {
                const pct = stats.merchants.total
                  ? (plan.count / stats.merchants.total) * 100
                  : 0;
                return (
                  <button
                    key={plan.label}
                    type="button"
                    onClick={() => setActiveTab("Payments & Subscriptions")}
                    className="block w-full text-left"
                  >
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="font-bold text-slate-700">
                        {plan.label}
                      </span>
                      <span className="text-slate-500 tabular-nums font-semibold">
                        {plan.count} · {pct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${plan.color} transition-all`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setActiveTab("Payments & Subscriptions")}
              className="mt-4 w-full admin-btn-secondary"
            >
              <CreditCard className="w-4 h-4" />
              Open payments ledger
            </button>
          </div>
        )}
      </div>

      {/* Revenue */}
      {canViewFinancialData && (
        <div className="admin-card overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <Wallet className="w-4 h-4 text-orange-700" />
                Platform revenue
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Subscription payments · hidden by default
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRevenue((v) => !v)}
              className="admin-btn-secondary !py-1.5 !text-xs"
            >
              {showRevenue ? "Hide revenue" : "Show revenue"}
            </button>
          </div>
          {showRevenue ? (
            <div className="p-4">
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-2">
                {[
                  {
                    label: "Total revenue",
                    value: stats.payments.totalRevenueDisplay,
                    tone: "border-slate-200 bg-slate-50",
                  },
                  {
                    label: "This month's revenue",
                    value: stats.payments.mtdRevenueDisplay,
                    tone: "border-slate-200 bg-white",
                  },
                  {
                    label: "Completed",
                    value: stats.payments.completedCount,
                    tone: "border-emerald-200 bg-emerald-50/50",
                  },
                  {
                    label: "Pending",
                    value: stats.payments.pendingCount,
                    tone: "border-amber-200 bg-amber-50/50",
                  },
                  {
                    label: "Failed",
                    value: stats.payments.failedCount,
                    tone: "border-rose-200 bg-rose-50/50",
                  },
                  {
                    label: "Cancelled",
                    value: stats.payments.cancelledCount,
                    tone: "border-slate-200 bg-slate-50",
                  },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setActiveTab("Payments & Subscriptions")}
                    className={`rounded-lg border px-3 py-2.5 text-left hover:brightness-[0.98] ${item.tone}`}
                  >
                    <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">
                      {item.label}
                    </p>
                    <p className="text-lg font-bold text-slate-900 mt-0.5 tabular-nums leading-none">
                      {item.value}
                    </p>
                  </button>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  {stats.payments.expiring7d} expiring ≤7d ·{" "}
                  {stats.payments.autoDebitEnabled} auto-debit enabled
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab("Payments & Subscriptions")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-orange-700 hover:underline"
                >
                  Full financial ledger <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="px-4 py-5 text-center">
              <div className="inline-flex p-2 rounded-lg bg-slate-100 text-slate-400 mb-1.5">
                <Shield className="w-5 h-5" />
              </div>
              <p className="text-sm text-slate-600">
                Revenue figures are concealed
              </p>
              <p className="text-xs text-slate-400 mt-0.5">
                Click &quot;Show revenue&quot; to view payment totals
              </p>
            </div>
          )}
        </div>
      )}

      {/* Quick actions */}
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 px-1">
          Quick navigation
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {canAccessTab("Merchants") && (
            <QuickLink
              label="Partner management"
              description="Profiles, listing approval, verification badges"
              icon={Building2}
              onClick={() => setActiveTab("Merchants")}
              badge={stats.merchants.pendingKyc || undefined}
            />
          )}
          {canViewFinancialData && (
            <QuickLink
              label="Payments & subscriptions"
              description="Ledger, filters, and genuine payment failures"
              icon={CreditCard}
              onClick={() => setActiveTab("Payments & Subscriptions")}
            />
          )}
          {canAccessTab("Leads") && (
            <QuickLink
              label="Lead inbox"
              description="Profile and category enquiries"
              icon={Activity}
              onClick={() => setActiveTab("Leads")}
            />
          )}
          {canAccessTab("Categories") && (
            <QuickLink
              label="Category & Business Rankings"
              description="Categories, sponsored positions, and banners"
              icon={Layers}
              onClick={() => setActiveTab("Categories")}
            />
          )}
          {canAccessTab("Blogs") && (
            <QuickLink
              label="Blogs"
              description="Editorial content management"
              icon={FileText}
              onClick={() => setActiveTab("Blogs")}
              badge={stats.content.blogs}
            />
          )}
          {canAccessTab("FinderB Jobs") && (
            <QuickLink
              label="FinderB Jobs"
              description="Job listings on platform"
              icon={Briefcase}
              onClick={() => setActiveTab("FinderB Jobs")}
              badge={stats.content.jobs}
            />
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        {/* Verification queue */}
        {canViewListingsQueue && (
        <div className={`${canViewLoginLogs ? "xl:col-span-6" : "xl:col-span-8"} admin-card flex min-w-0 flex-col overflow-hidden`}>
          <div className="admin-card-header flex-wrap gap-2">
            <div className="min-w-0">
              <h3 className="admin-card-title flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-orange-600" />
                <span className="truncate">Listing approval queue</span>
              </h3>
              <p className="admin-card-description">
                {merchantRequests.length} partner
                {merchantRequests.length !== 1 ? "s" : ""} awaiting listing
                approval
              </p>
              {canAccessTab("Merchants") && (
                <button
                  type="button"
                  onClick={() => setActiveTab("Merchants")}
                  className="admin-link mt-1"
                >
                  Open merchants
                </button>
              )}
            </div>
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto max-h-[360px] custom-scrollbar">
            {merchantRequests.length > 0 ? (
              merchantRequests.slice(0, 8).map((merchant) => (
                <div
                  key={merchant.id}
                  className="flex flex-col gap-2.5 px-4 py-3 hover:bg-slate-50/80 transition-colors sm:px-5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="admin-avatar shrink-0">
                      {merchant.name
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {merchant.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {merchant.category}
                        {merchant.email ? ` · ${merchant.email}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-[10px] text-slate-400">
                      {merchant.date}
                    </p>
                  </div>
                  {canEditListings ? (
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleApprove(merchant)}
                        className="inline-flex min-w-0 items-center justify-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[11px] font-semibold text-emerald-700"
                      >
                        <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M5 13l4 4L19 7" />
                        </svg>
                        <span className="truncate">Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSnooze(merchant)}
                        className="admin-btn-secondary inline-flex min-w-0 items-center justify-center gap-1 !px-2 !py-1.5 text-[11px]"
                      >
                        <span aria-hidden className="text-sm leading-none">😴</span>
                        <span className="truncate">Snooze</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(merchant)}
                        className="admin-btn-danger inline-flex min-w-0 items-center justify-center gap-1 !px-2 !py-1.5 text-[11px]"
                      >
                        <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        <span className="truncate">Reject</span>
                      </button>
                    </div>
                  ) : (
                    <span className="text-[10px] font-semibold text-slate-400">
                      Read only
                    </span>
                  )}
                </div>
              ))
            ) : (
              <div className="flex flex-col items-center justify-center py-16 text-center px-6">
                <div className="p-3 rounded-2xl bg-orange-50 text-orange-600 mb-3">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="text-sm font-medium text-slate-900">
                  Queue clear
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  No partners awaiting listing approval
                </p>
              </div>
            )}
          </div>
        </div>
        )}

        {canViewLoginLogs && (
        <div
          className={`${canViewListingsQueue ? "xl:col-span-3" : "xl:col-span-4"} admin-card min-w-0 overflow-hidden`}
        >
          <div className="admin-card-header !flex-col !items-start">
            <h3 className="admin-card-title flex items-center gap-2">
              <Shield className="w-4 h-4 text-slate-500" />
              Admin access log
            </h3>
            <p className="admin-card-description">Recent controller sign-ins</p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[240px] overflow-y-auto custom-scrollbar">
            {loginLogs.length > 0 ? (
              loginLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="px-4 py-2.5">
                  <p className="text-[11px] font-medium text-slate-800 truncate">
                    {log.admin_email}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                    {formatActivityDate(log.login_time)} ·{" "}
                    {formatActivityTime(log.login_time)}
                  </p>
                </div>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-xs text-slate-500">
                No login records
              </p>
            )}
          </div>
          <div className="px-4 py-2.5 border-t border-slate-100">
            {canAccessTab("Settings") ? (
              <button
                type="button"
                onClick={() => setActiveTab("Settings")}
                className="admin-link"
              >
                View in settings →
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">
                Settings access required
              </span>
            )}
          </div>
        </div>
        )}

        {/* Platform health */}
        <div className={`${canViewLoginLogs && canViewListingsQueue ? "xl:col-span-3" : canViewListingsQueue ? "xl:col-span-4" : canViewLoginLogs ? "xl:col-span-8" : "xl:col-span-12"} admin-card min-w-0 p-4`}>
          <h3 className="admin-card-title flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-orange-700" />
            Platform health
          </h3>
          <p className="admin-card-description mb-3">
            Key operational indicators
          </p>
          <div className="space-y-2.5">
            {[
              {
                label: "Listing activation",
                value: stats.merchants.total
                  ? Math.round(
                      (stats.merchants.activeListings / stats.merchants.total) *
                        100,
                    )
                  : 0,
                hint: `${stats.merchants.activeListings}/${stats.merchants.total} active`,
              },
              {
                label: "Verification rate",
                value: stats.merchants.total
                  ? Math.round(
                      (stats.merchants.verified / stats.merchants.total) * 100,
                    )
                  : 0,
                hint: `${stats.merchants.verified} FinderB verified`,
              },
              ...(canViewFinancialData
                ? [
                    {
                      label: "Paid conversion",
                      value: stats.merchants.total
                        ? Math.round(
                            (stats.merchants.paid / stats.merchants.total) *
                              100,
                          )
                        : 0,
                      hint: `${stats.merchants.paid} paid partners`,
                    },
                    {
                      label: "Payment success",
                      value: stats.payments.successRate,
                      hint: "Completed vs all attempts",
                    },
                  ]
                : []),
            ].map((row) => (
              <div key={row.label}>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px]">
                  <span className="font-medium text-slate-700">
                    {row.label}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {row.hint}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-orange-600 transition-all"
                    style={{ width: `${Math.min(row.value, 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Activity stream */}
      <div className="admin-card overflow-hidden">
        <div className="admin-card-header flex-col sm:flex-row !items-start sm:!items-center gap-3">
          <div>
            <h3 className="admin-card-title">Activity stream</h3>
            <p className="admin-card-description">
              Latest events across users, partners, and leads
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "user", "merchant", "lead"] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setActivityFilter(type)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                  activityFilter === type
                    ? "bg-orange-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/80"
                }`}
              >
                {type}
                <span className="ml-1 opacity-70 tabular-nums">
                  {activityCounts[type]}
                </span>
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {filteredActivities.length > 0 ? (
            filteredActivities.slice(0, 14).map((activity) => (
              <div
                key={`${activity.type}-${activity.id}`}
                className="px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition-colors"
              >
                <ActivityFace activity={activity} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-900">
                    {activity.title}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {activity.description}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-slate-600 tabular-nums">
                    {formatActivityDate(activity.timestamp)}
                  </p>
                  <p className="text-[11px] text-slate-400 tabular-nums">
                    {formatActivityTime(activity.timestamp)}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="py-10 text-center text-sm text-slate-500">
              No activity for this filter
            </div>
          )}
        </div>
      </div>

      <EcosystemHealth />
    </div>
  );
}
