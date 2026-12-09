export type SponsorshipSlotCheck = {
  businessId: string;
  active: boolean;
  allowDuplicate: boolean;
  startsAt: string;
  expiresAt: string;
};

export function sponsorshipInstantPast(value: string, now = Date.now()) {
  if (!value) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= now;
}

export function sponsorshipWindowInvalid(slot: Pick<SponsorshipSlotCheck, "startsAt" | "expiresAt">) {
  if (!slot.startsAt || !slot.expiresAt) return false;
  const start = Date.parse(slot.startsAt);
  const end = Date.parse(slot.expiresAt);
  return Number.isFinite(start) && Number.isFinite(end) && end <= start;
}

/** Position number of the other slot, or null when this pair is allowed. */
export function duplicateSponsorshipPosition(
  slots: SponsorshipSlotCheck[],
  index: number,
  now = Date.now(),
) {
  const slot = slots[index];
  if (!slot) return null;
  const businessId = slot.businessId.trim();
  if (!businessId || !slot.active || slot.allowDuplicate || sponsorshipInstantPast(slot.expiresAt, now)) {
    return null;
  }
  for (let otherIndex = 0; otherIndex < slots.length; otherIndex += 1) {
    if (otherIndex === index) continue;
    const other = slots[otherIndex];
    if (other.businessId.trim() !== businessId) continue;
    if (!other.active || other.allowDuplicate || sponsorshipInstantPast(other.expiresAt, now)) continue;
    return otherIndex + 1;
  }
  return null;
}
