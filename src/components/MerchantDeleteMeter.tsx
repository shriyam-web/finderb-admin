"use client";

import { siteWaitText } from "../lib/siteReflection";

export type MerchantDeleteJob = {
  name: string;
  percent: number;
  label: string;
  error: string | null;
  done: boolean;
};

export default function MerchantDeleteMeter({
  job,
  onClose,
}: {
  job: MerchantDeleteJob;
  onClose: () => void;
}) {
  const finished = job.done || Boolean(job.error);
  return (
    <div className="fixed inset-0 z-[220] flex items-center justify-center bg-slate-900/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merchant-delete-title"
        className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl"
      >
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          Deleting merchant
        </p>
        <h2 id="merchant-delete-title" className="mt-1 text-lg font-semibold text-slate-900">
          {job.name}
        </h2>
        <p className="mt-2 text-sm text-slate-600">{job.error || job.label}</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div
            className={`h-full rounded-full transition-[width] duration-200 ${job.error ? "bg-rose-500" : "bg-teal-600"}`}
            style={{ width: `${Math.max(0, Math.min(100, job.percent))}%` }}
          />
        </div>
        <p className="mt-2 text-right text-sm font-semibold tabular-nums text-slate-800">
          {Math.max(0, Math.min(100, job.percent))}%
        </p>
        <p className="mt-3 text-sm text-slate-700">{siteWaitText("15m")}</p>
        {finished ? (
          <button
            type="button"
            onClick={onClose}
            className="mt-4 w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white"
          >
            Close
          </button>
        ) : (
          <p className="mt-4 text-xs text-slate-500">Keep this open until the meter finishes.</p>
        )}
      </div>
    </div>
  );
}
