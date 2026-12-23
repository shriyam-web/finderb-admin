"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

function completionTone(value: number) {
  if (value >= 90) return "high";
  if (value >= 75) return "mid";
  if (value >= 50) return "low";
  return "poor";
}

export default function ProfileCompletionMeter({
  percent,
  missing,
}: {
  percent?: number;
  missing?: string[];
}) {
  const value = Math.max(0, Math.min(100, Math.round(percent ?? 0)));
  const tone = completionTone(value);
  const gaps = missing ?? [];
  const tipId = useId();
  const anchorRef = useRef<HTMLSpanElement>(null);
  const [tip, setTip] = useState<{ top: number; left: number } | null>(null);

  const hideTip = () => setTip(null);
  const showTip = () => {
    const box = anchorRef.current?.getBoundingClientRect();
    if (!box) return;
    const width = 240;
    const left = Math.min(Math.max(8, box.left), window.innerWidth - width - 8);
    const top = Math.min(box.bottom + 8, window.innerHeight - 12);
    setTip({ top, left });
  };

  useEffect(() => {
    if (!tip) return;
    const onMove = () => hideTip();
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
    };
  }, [tip]);

  const summary =
    gaps.length > 0
      ? `Profile ${value}% complete. Missing: ${gaps.join(", ")}`
      : `Profile ${value}% complete`;

  return (
    <span
      ref={anchorRef}
      className="profile-completion-meter inline-flex items-center gap-1.5"
      data-tone={tone}
      title={summary}
      tabIndex={0}
      aria-describedby={tip ? tipId : undefined}
      onMouseEnter={showTip}
      onMouseLeave={hideTip}
      onFocus={showTip}
      onBlur={hideTip}
    >
      <span className="profile-completion-track h-1.5 w-14 overflow-hidden rounded-full">
        <span className="profile-completion-fill block h-full rounded-full" style={{ width: `${value}%` }} />
      </span>
      <span className="profile-completion-value tabular-nums">{value}%</span>
      {tip
        ? createPortal(
            <span
              id={tipId}
              role="tooltip"
              className="profile-completion-tip"
              style={{ top: tip.top, left: tip.left }}
            >
              <span className="profile-completion-tip-title">
                {gaps.length ? `Missing ${gaps.length}` : "Profile complete"}
              </span>
              {gaps.length ? (
                <span className="profile-completion-tip-list">{gaps.join(" · ")}</span>
              ) : (
                <span className="profile-completion-tip-list">Every scored field is filled.</span>
              )}
            </span>,
            document.body,
          )
        : null}
    </span>
  );
}
