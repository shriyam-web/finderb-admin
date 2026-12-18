"use client";

import { useState } from "react";
import { Copy } from "lucide-react";
import { getBusinessProfileUrl } from "@/lib/site";

/** Theme-safe surfaces — use Tailwind tokens remapped by theme-visibility.css (never raw #f8fafc). */
export function CopyableId({
  value,
  label,
}: {
  value: string | null;
  label?: string;
}) {
  const [copied, setCopied] = useState(false);
  if (!value) return <span className="text-slate-400">—</span>;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="group inline-flex items-center gap-1 text-[11px] tabular-nums text-slate-700 hover:text-primary transition-colors max-w-full"
      title={`Copy ${label || "ID"}`}
    >
      <span className="truncate font-mono">{value}</span>
      <Copy className="w-3 h-3 shrink-0 opacity-40 group-hover:opacity-100" />
      {copied && <span className="text-[10px] text-emerald-600">Copied</span>}
    </button>
  );
}

export function MerchantNameLink({
  businessId,
  name,
  slug,
  city,
  className = "",
}: {
  businessId: string;
  name: string;
  slug?: string | null;
  city?: string | null;
  className?: string;
}) {
  if (!businessId || !name || name === "—") {
    return <span className={className}>{name || "—"}</span>;
  }

  return (
    <a
      href={getBusinessProfileUrl({
        id: businessId,
        businessName: name,
        slug,
        city,
      })}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={`font-medium text-slate-900 hover:text-primary hover:underline underline-offset-2 ${className}`}
      title={`Open ${name} on FinderB`}
    >
      {name}
    </a>
  );
}

export function FilterChip({
  label,
  active,
  onClick,
  count,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  count?: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
        active
          ? "bg-primary text-white border-primary"
          : "bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:bg-slate-50"
      }`}
    >
      {label}
      {count !== undefined && (
        <span
          className={`min-w-[1.25rem] px-1.5 py-0.5 rounded-full text-[10px] font-bold text-center ${
            active ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"
          }`}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export function StatCard({
  label,
  value,
  sub,
  icon: Icon,
  accent = "slate",
  onClick,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent?: "primary" | "emerald" | "amber" | "rose" | "sky" | "slate" | "violet";
  onClick?: () => void;
}) {
  const styles = {
    primary: {
      card: "from-primary/15 to-primary/5 border-primary/25",
      icon: "text-primary",
    },
    emerald: {
      card: "from-emerald-500/15 to-emerald-500/5 border-emerald-500/25",
      icon: "text-emerald-600",
    },
    amber: {
      card: "from-amber-500/15 to-amber-500/5 border-amber-500/25",
      icon: "text-amber-600",
    },
    rose: {
      card: "from-rose-500/15 to-rose-500/5 border-rose-500/25",
      icon: "text-rose-600",
    },
    sky: {
      card: "from-sky-500/15 to-sky-500/5 border-sky-500/25",
      icon: "text-sky-600",
    },
    violet: {
      card: "from-violet-500/15 to-violet-500/5 border-violet-500/25",
      icon: "text-violet-600",
    },
    slate: {
      card: "from-slate-500/15 to-slate-500/5 border-slate-200",
      icon: "text-slate-600",
    },
  }[accent];

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br p-4 text-left w-full transition-all ${styles.card} ${
        onClick ? "hover:border-slate-300 hover:-translate-y-0.5 cursor-pointer" : ""
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            {label}
          </p>
          <p className="text-xl font-bold text-slate-900 mt-0.5 tracking-tight tabular-nums">
            {value}
          </p>
          {sub && <p className="text-xs text-slate-500 mt-0.5">{sub}</p>}
        </div>
        <div className={`p-2 rounded-xl bg-slate-100 ${styles.icon}`}>
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </Wrapper>
  );
}

/** Compact KPI pill for sticky analytics strip */
export function MetricPill({
  label,
  value,
  tone = "neutral",
  onClick,
}: {
  label: string;
  value: string | number;
  tone?: "neutral" | "good" | "warn" | "bad" | "accent";
  onClick?: () => void;
}) {
  const toneClass = {
    neutral: "border-slate-200 bg-white",
    good: "border-emerald-500/30 bg-emerald-500/10",
    warn: "border-amber-500/30 bg-amber-500/10",
    bad: "border-rose-500/30 bg-rose-500/10",
    accent: "border-primary/30 bg-primary/10",
  }[tone];

  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`rounded-xl border px-3 py-2 text-left min-w-[7.5rem] ${toneClass} ${
        onClick ? "hover:border-slate-300 cursor-pointer transition-colors" : ""
      }`}
    >
      <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-sm font-bold tabular-nums text-slate-900 mt-0.5">{value}</p>
    </Wrapper>
  );
}

export function SelectFilter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="space-y-1 min-w-[140px]">
      <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
        {label}
      </label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40"
      >
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TableShell({
  children,
  empty,
  loading,
}: {
  children: React.ReactNode;
  empty?: boolean;
  loading?: boolean;
}) {
  if (loading) {
    return (
      <div className="p-8 space-y-3">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-slate-100 animate-pulse" />
        ))}
      </div>
    );
  }
  if (empty) {
    return (
      <div className="p-12 text-center text-sm text-slate-500">No rows match your filters.</div>
    );
  }
  return <>{children}</>;
}

export function PaginationBar({
  page,
  pageSize,
  total,
  onPage,
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages <= 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-slate-200 bg-slate-50">
      <p className="text-xs text-slate-500">
        Showing {start}–{end} of {total}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50"
        >
          Previous
        </button>
        <span className="px-2 text-xs tabular-nums text-slate-600">
          {page} / {pages}
        </span>
        <button
          type="button"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
          className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-200 bg-white disabled:opacity-40 hover:bg-slate-50"
        >
          Next
        </button>
      </div>
    </div>
  );
}
