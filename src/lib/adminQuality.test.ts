/**
 * Plain checks for ranking rules and payment filters. Nothing here loads the panel.
 * Run: npx tsx src/lib/adminQuality.test.ts
 */
import assert from "node:assert/strict";
import {
  duplicateSponsorshipPosition,
  sponsorshipWindowInvalid,
  type SponsorshipSlotCheck,
} from "./sponsorshipRules";
import {
  inCustomRange,
  matchesDateFilter,
  matchesExpiryFilter,
  matchesPlanFilter,
} from "./paymentFilters";
import {
  checksRemaining,
  ecosystemLanded,
  ecosystemMeter,
  istDayStartIso,
} from "./ecosystemHealth";

function slot(partial: Partial<SponsorshipSlotCheck> = {}): SponsorshipSlotCheck {
  return {
    businessId: "biz-1",
    active: true,
    allowDuplicate: false,
    startsAt: "",
    expiresAt: "",
    ...partial,
  };
}

const now = Date.parse("2026-06-15T12:00:00+05:30");

assert.equal(sponsorshipWindowInvalid(slot()), false);
assert.equal(
  sponsorshipWindowInvalid(slot({ startsAt: "2026-06-01T10:00", expiresAt: "2026-06-02T10:00" })),
  false,
);
assert.equal(
  sponsorshipWindowInvalid(slot({ startsAt: "2026-06-02T10:00", expiresAt: "2026-06-02T10:00" })),
  true,
);
assert.equal(
  sponsorshipWindowInvalid(slot({ startsAt: "2026-06-03T10:00", expiresAt: "2026-06-02T10:00" })),
  true,
);

const pair = [
  slot({ expiresAt: "2026-07-01T00:00" }),
  slot({ expiresAt: "2026-07-01T00:00" }),
];
assert.equal(duplicateSponsorshipPosition(pair, 0, now), 2);
assert.equal(duplicateSponsorshipPosition(pair, 1, now), 1);
assert.equal(
  duplicateSponsorshipPosition(
    [slot({ expiresAt: "2026-07-01T00:00", allowDuplicate: true }), slot({ expiresAt: "2026-07-01T00:00" })],
    0,
    now,
  ),
  null,
);
assert.equal(
  duplicateSponsorshipPosition(
    [slot({ expiresAt: "2026-06-01T00:00" }), slot({ expiresAt: "2026-07-01T00:00" })],
    0,
    now,
  ),
  null,
);
assert.equal(
  duplicateSponsorshipPosition(
    [slot({ businessId: "a", expiresAt: "2026-07-01T00:00" }), slot({ businessId: "b", expiresAt: "2026-07-01T00:00" })],
    0,
    now,
  ),
  null,
);

assert.equal(matchesPlanFilter("free", "monthly", "starter"), true);
assert.equal(matchesPlanFilter("growth", "monthly", "starter"), false);
assert.equal(matchesPlanFilter("pro", "annual", "pro_annual"), true);
assert.equal(matchesPlanFilter("pro", "monthly", "growth_monthly"), true);
assert.equal(matchesPlanFilter("free", "monthly", "all"), true);

const clock = new Date("2026-06-15T12:00:00+05:30");
assert.equal(matchesDateFilter("not-a-date", "7d", clock), false);
assert.equal(matchesDateFilter("2026-06-14T10:00:00+05:30", "7d", clock), true);
assert.equal(matchesDateFilter("2026-05-01T10:00:00+05:30", "7d", clock), false);
assert.equal(matchesDateFilter("2026-06-15T08:00:00+05:30", "today", clock), true);
assert.equal(matchesDateFilter("2026-06-14T08:00:00+05:30", "today", clock), false);

assert.equal(inCustomRange("2026-06-10T10:00:00+05:30", "2026-06-01", "2026-06-15"), true);
assert.equal(inCustomRange("2026-05-31T10:00:00+05:30", "2026-06-01", "2026-06-15"), false);
assert.equal(inCustomRange("2026-06-16T00:00:00+05:30", "2026-06-01", "2026-06-15"), false);
assert.equal(inCustomRange("bad", "2026-06-01", "2026-06-15"), false);

assert.equal(matchesExpiryFilter(null, "expired", now), false);
assert.equal(matchesExpiryFilter("2026-06-01T00:00:00+05:30", "expired", now), true);
assert.equal(matchesExpiryFilter("2026-06-18T00:00:00+05:30", "expiring_7d", now), true);
assert.equal(matchesExpiryFilter("2026-07-20T00:00:00+05:30", "expiring_7d", now), false);
assert.equal(matchesExpiryFilter("2026-07-20T00:00:00+05:30", "all", now), true);

assert.equal(checksRemaining(0), 2);
assert.equal(checksRemaining(1), 1);
assert.equal(checksRemaining(2), 0);
assert.equal(checksRemaining(9), 0);
assert.equal(
  ecosystemLanded("https://business.finderb.com", "https://finderb.com/business/register"),
  "finderb.com/business/register",
);
assert.equal(ecosystemLanded("https://finderb.com", "https://finderb.com/"), null);
assert.equal(ecosystemMeter("down", null), 8);
assert.equal(ecosystemMeter("up", 200), 100);
assert.ok(ecosystemMeter("slow", 2500) < ecosystemMeter("up", 400));
assert.equal(
  istDayStartIso(new Date("2026-12-09T18:29:00Z")),
  new Date("2026-12-09T00:00:00+05:30").toISOString(),
);
assert.equal(
  istDayStartIso(new Date("2026-12-09T18:30:00Z")),
  new Date("2026-12-10T00:00:00+05:30").toISOString(),
);

console.log("adminQuality tests: all passed");
