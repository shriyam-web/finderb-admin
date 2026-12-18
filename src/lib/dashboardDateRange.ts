import { timestampMs } from "./formatDateTime";

export type DashboardRangePreset =
  | "this-week"
  | "last-week"
  | "this-month"
  | "last-month"
  | "custom";

const TZ = "Asia/Kolkata";

export type DatedRow = { createdAt?: string | null };

function istParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || "";
  return {
    year: Number(pick("year")),
    month: Number(pick("month")),
    day: Number(pick("day")),
  };
}

function isoFromParts(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function istTodayIso(now = new Date()) {
  const parts = istParts(now);
  return isoFromParts(parts.year, parts.month, parts.day);
}

function shiftIso(iso: string, days: number) {
  const date = new Date(`${iso}T12:00:00+05:30`);
  date.setUTCDate(date.getUTCDate() + days);
  const parts = istParts(date);
  return isoFromParts(parts.year, parts.month, parts.day);
}

export function dashboardRangeBounds(
  preset: DashboardRangePreset,
  custom: { from: string; to: string },
  now = new Date(),
): { start: Date; end: Date; label: string } {
  const today = istParts(now);
  const todayIso = isoFromParts(today.year, today.month, today.day);
  const utcDay = new Date(`${todayIso}T12:00:00+05:30`).getUTCDay();
  const weekdayIndex = (utcDay + 6) % 7;
  const thisMonday = shiftIso(todayIso, -weekdayIndex);

  if (preset === "this-week") {
    return {
      start: new Date(`${thisMonday}T00:00:00+05:30`),
      end: new Date(`${shiftIso(thisMonday, 7)}T00:00:00+05:30`),
      label: "This week",
    };
  }
  if (preset === "last-week") {
    const startIso = shiftIso(thisMonday, -7);
    return {
      start: new Date(`${startIso}T00:00:00+05:30`),
      end: new Date(`${thisMonday}T00:00:00+05:30`),
      label: "Last week",
    };
  }
  if (preset === "this-month") {
    const startIso = isoFromParts(today.year, today.month, 1);
    const next =
      today.month === 12
        ? isoFromParts(today.year + 1, 1, 1)
        : isoFromParts(today.year, today.month + 1, 1);
    return {
      start: new Date(`${startIso}T00:00:00+05:30`),
      end: new Date(`${next}T00:00:00+05:30`),
      label: "This month",
    };
  }
  if (preset === "last-month") {
    const month = today.month === 1 ? 12 : today.month - 1;
    const year = today.month === 1 ? today.year - 1 : today.year;
    return {
      start: new Date(`${isoFromParts(year, month, 1)}T00:00:00+05:30`),
      end: new Date(`${isoFromParts(today.year, today.month, 1)}T00:00:00+05:30`),
      label: "Last month",
    };
  }

  const from = custom.from || todayIso;
  const to = custom.to || todayIso;
  const startIso = from <= to ? from : to;
  const endIso = from <= to ? to : from;
  const startLabel = new Date(`${startIso}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
  });
  const endLabel = new Date(`${endIso}T12:00:00+05:30`).toLocaleDateString("en-IN", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
  });
  return {
    start: new Date(`${startIso}T00:00:00+05:30`),
    end: new Date(`${shiftIso(endIso, 1)}T00:00:00+05:30`),
    label: startIso === endIso ? startLabel : `${startLabel} – ${endLabel}`,
  };
}

export function rangeBuckets(start: Date, end: Date) {
  const span = Math.max(0, end.getTime() - start.getTime());
  const dayMs = 24 * 60 * 60 * 1000;
  const step = span > 16 * dayMs ? 7 * dayMs : dayMs;
  const buckets: { label: string; start: number; end: number }[] = [];
  let cursor = start.getTime();
  let guard = 0;
  while (cursor < end.getTime() && guard < 60) {
    const next = Math.min(cursor + step, end.getTime());
    buckets.push({
      label: new Date(cursor).toLocaleDateString("en-IN", {
        timeZone: TZ,
        day: "numeric",
        month: "short",
      }),
      start: cursor,
      end: next,
    });
    cursor = next;
    guard += 1;
  }
  return buckets;
}

export function createdInRange(value: string | null | undefined, start: Date, end: Date) {
  if (!value) return false;
  const time = timestampMs(value);
  return time != null && time >= start.getTime() && time < end.getTime();
}
