export const SITE_CONFIG_ID = "finderb";

export type PaidPlanId = "growth" | "pro" | "priority_plus";

export type PricingPlanForm = {
  id: PaidPlanId;
  name: string;
  badge: string;
  tagline: string;
  cta: string;
  enabled: boolean;
  sortOrder: number;
  accent: "blue" | "green" | "purple";
  features: string[];
  monthly: { offerInr: number; retailInr: number };
  annual: { offerInr: number; retailInr: number };
};

const DEFAULT_PLAN_FEATURES = [
  "Premium business listing with rich profile",
  "Verified partner badge on your profile",
  "Priority placement in local search",
  "Lead center with customer contact details",
  "Advanced analytics & performance insights",
  "Unlimited photo gallery",
  "SMS & email lead notifications",
  "Direct customer chat",
  "24/7 priority merchant support",
];

export const DEFAULT_PRICING_PLANS: PricingPlanForm[] = [
  {
    id: "growth",
    name: "Growth",
    badge: "ESSENTIAL",
    tagline: "Full power, pay as you grow",
    cta: "Get Growth",
    enabled: true,
    sortOrder: 1,
    accent: "blue",
    features: [...DEFAULT_PLAN_FEATURES],
    monthly: { offerInr: 999, retailInr: 2000 },
    annual: { offerInr: 7188, retailInr: 24000 },
  },
  {
    id: "pro",
    name: "Pro",
    badge: "MOST POPULAR",
    tagline: "Our best rate — built for serious growth",
    cta: "Go Pro",
    enabled: true,
    sortOrder: 2,
    accent: "green",
    features: [...DEFAULT_PLAN_FEATURES],
    monthly: { offerInr: 1499, retailInr: 3500 },
    annual: { offerInr: 11988, retailInr: 42000 },
  },
  {
    id: "priority_plus",
    name: "Priority Plus",
    badge: "FLAGSHIP",
    tagline: "Maximum visibility for ambitious brands",
    cta: "Get Priority Plus",
    enabled: true,
    sortOrder: 3,
    accent: "purple",
    features: [...DEFAULT_PLAN_FEATURES],
    monthly: { offerInr: 2999, retailInr: 6000 },
    annual: { offerInr: 21588, retailInr: 72000 },
  },
];

export type SiteConfigForm = {
  pricing: {
    growthMonthly: number;
    growthMonthlyRetail: number;
    proAnnual: number;
    proAnnualRetail: number;
    plans: PricingPlanForm[];
  };
  contact: {
    companyName: string;
    brand: string;
    email: string;
    phone: string;
    phoneDisplay: string;
    showPhone: boolean;
    addressLine1: string;
    addressLine2: string;
    country: string;
    pincode: string;
    showAddress: boolean;
    hoursWeekdays: string;
    hoursSaturday: string;
    hoursSunday: string;
    grievanceName: string;
    grievanceEmail: string;
    grievanceResponse: string;
  };
  features: {
    promoteBusinessOnline: boolean;
  };
  media: {
    provider: "cloudinary" | "s3";
  };
};

function mirrorLegacyFields(plans: PricingPlanForm[]) {
  const growth = plans.find((p) => p.id === "growth") || DEFAULT_PRICING_PLANS[0];
  const pro = plans.find((p) => p.id === "pro") || DEFAULT_PRICING_PLANS[1];
  return {
    growthMonthly: growth.monthly.offerInr,
    growthMonthlyRetail: growth.monthly.retailInr,
    proAnnual: pro.annual.offerInr,
    proAnnualRetail: pro.annual.retailInr,
  };
}

export const DEFAULT_SITE_CONFIG_FORM: SiteConfigForm = {
  pricing: {
    ...mirrorLegacyFields(DEFAULT_PRICING_PLANS),
    plans: DEFAULT_PRICING_PLANS.map((plan) => ({
      ...plan,
      features: plan.features.slice(),
      monthly: { ...plan.monthly },
      annual: { ...plan.annual },
    })),
  },
  contact: {
    companyName: "MAAGAA Connect Private Limited",
    brand: "FinderB",
    email: "support@finderb.com",
    phone: "+919990222346",
    phoneDisplay: "+91 9990222346",
    showPhone: false,
    addressLine1: "MAAGAA Connect Private Limited",
    addressLine2: "Noida, Uttar Pradesh",
    country: "India",
    pincode: "201301",
    showAddress: false,
    hoursWeekdays: "Monday – Friday: 9:00 AM – 6:00 PM IST",
    hoursSaturday: "Saturday: 10:00 AM – 4:00 PM IST",
    hoursSunday: "Sunday: Closed",
    grievanceName: "Customer Support Team",
    grievanceEmail: "support@finderb.com",
    grievanceResponse: "within 7 working days",
  },
  features: {
    promoteBusinessOnline: false,
  },
  media: {
    provider: "cloudinary",
  },
};

function money(value: unknown, fallback: number): number {
  const amount = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(amount)) return fallback;
  const rupees = Math.round(amount);
  if (rupees < 1 || rupees > 10_000_000) return fallback;
  return rupees;
}

function text(value: unknown, fallback: string, max = 180): string {
  const next = String(value ?? "").trim();
  if (!next) return fallback;
  return next.slice(0, max);
}

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function featureList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) return fallback.slice();
  const out: string[] = [];
  for (const item of value) {
    const line = String(item ?? "")
      .trim()
      .slice(0, 160);
    if (line) out.push(line);
  }
  return out.length ? out.slice(0, 40) : fallback.slice();
}

function accentOf(value: unknown, fallback: PricingPlanForm["accent"]): PricingPlanForm["accent"] {
  if (value === "blue" || value === "green" || value === "purple") return value;
  return fallback;
}

function pricePoint(
  raw: unknown,
  fallback: { offerInr: number; retailInr: number },
): { offerInr: number; retailInr: number } {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const offerInr = money(row.offerInr ?? row.offer, fallback.offerInr);
  const retailInr = money(row.retailInr ?? row.retail, Math.max(fallback.retailInr, offerInr));
  return { offerInr, retailInr: Math.max(retailInr, offerInr) };
}

function isPaidPlanId(value: string): value is PaidPlanId {
  return value === "growth" || value === "pro" || value === "priority_plus";
}

function parsePlans(
  raw: unknown,
  legacy: {
    growthMonthly: number;
    growthMonthlyRetail: number;
    proAnnual: number;
    proAnnualRetail: number;
  },
): PricingPlanForm[] {
  const defaults = DEFAULT_PRICING_PLANS.map((plan) => {
    if (plan.id === "growth") {
      return {
        ...plan,
        features: plan.features.slice(),
        monthly: {
          offerInr: legacy.growthMonthly || plan.monthly.offerInr,
          retailInr: legacy.growthMonthlyRetail || plan.monthly.retailInr,
        },
        annual: { ...plan.annual },
      };
    }
    if (plan.id === "pro") {
      return {
        ...plan,
        features: plan.features.slice(),
        monthly: { ...plan.monthly },
        annual: {
          offerInr: legacy.proAnnual || plan.annual.offerInr,
          retailInr: legacy.proAnnualRetail || plan.annual.retailInr,
        },
      };
    }
    return {
      ...plan,
      features: plan.features.slice(),
      monthly: { ...plan.monthly },
      annual: { ...plan.annual },
    };
  });

  if (!Array.isArray(raw) || raw.length === 0) {
    return defaults;
  }

  const byId = new Map<PaidPlanId, PricingPlanForm>();
  for (const def of defaults) byId.set(def.id, def);

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const idRaw = String(row.id || "")
      .toLowerCase()
      .trim()
      .replace(/-/g, "_");
    if (!isPaidPlanId(idRaw)) continue;
    const base = byId.get(idRaw) || defaults.find((p) => p.id === idRaw)!;
    byId.set(idRaw, {
      id: idRaw,
      name: text(row.name, base.name, 40),
      badge: text(row.badge, base.badge, 32).toUpperCase(),
      tagline: text(row.tagline, base.tagline, 120),
      cta: text(row.cta, base.cta, 40),
      enabled: flag(row.enabled, base.enabled),
      sortOrder: Math.max(
        0,
        Math.min(99, Math.round(Number(row.sortOrder ?? base.sortOrder)) || base.sortOrder),
      ),
      accent: accentOf(row.accent, base.accent),
      features: featureList(row.features, base.features),
      monthly: pricePoint(row.monthly, base.monthly),
      annual: pricePoint(row.annual, base.annual),
    });
  }

  return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function parseMediaProvider(value: unknown): "cloudinary" | "s3" {
  return value === "s3" ? "s3" : "cloudinary";
}

export type PromotionPriceInput = {
  id: string;
  priceInr: number;
  referenceInr: number;
};

export function parsePromotionPrices(
  raw: unknown,
): { ok: true; prices: PromotionPriceInput[] } | { ok: false; error: string } {
  if (raw == null) return { ok: true, prices: [] };
  if (!Array.isArray(raw)) return { ok: false, error: "Check the promotion package prices." };
  const prices: PromotionPriceInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") {
      return { ok: false, error: "Check the promotion package prices." };
    }
    const row = item as Record<string, unknown>;
    const id = String(row.id || "").trim();
    const priceInr = Math.round(Number(row.priceInr));
    const referenceInr = Math.round(Number(row.referenceInr));
    if (!/^[a-z0-9_-]{1,40}$/i.test(id) || !Number.isFinite(priceInr) || priceInr < 1 || priceInr > 10_000_000) {
      return { ok: false, error: "Check the offer price for each promotion package." };
    }
    if (!Number.isFinite(referenceInr) || referenceInr < priceInr || referenceInr > 10_000_000) {
      return { ok: false, error: "Each promotion MRP must be at least the offer price." };
    }
    prices.push({ id, priceInr, referenceInr });
  }
  return { ok: true, prices };
}

export function parseSiteConfigForm(raw: unknown): SiteConfigForm {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const pricing = (row.pricing && typeof row.pricing === "object" ? row.pricing : {}) as Record<string, unknown>;
  const contact = (row.contact && typeof row.contact === "object" ? row.contact : {}) as Record<string, unknown>;
  const features = (row.features && typeof row.features === "object" ? row.features : {}) as Record<string, unknown>;
  const media = (row.media && typeof row.media === "object" ? row.media : {}) as Record<string, unknown>;
  const base = DEFAULT_SITE_CONFIG_FORM;

  const legacy = {
    growthMonthly: money(pricing.growthMonthly, base.pricing.growthMonthly),
    growthMonthlyRetail: money(pricing.growthMonthlyRetail, base.pricing.growthMonthlyRetail),
    proAnnual: money(pricing.proAnnual, base.pricing.proAnnual),
    proAnnualRetail: money(pricing.proAnnualRetail, base.pricing.proAnnualRetail),
  };
  const plans = parsePlans(pricing.plans, legacy);
  const mirrors = mirrorLegacyFields(plans);

  return {
    pricing: {
      ...mirrors,
      plans,
    },
    contact: {
      companyName: text(contact.companyName, base.contact.companyName),
      brand: text(contact.brand, base.contact.brand, 40),
      email: text(contact.email, base.contact.email),
      phone: text(contact.phone, base.contact.phone, 20),
      phoneDisplay: text(contact.phoneDisplay, base.contact.phoneDisplay, 32),
      showPhone: flag(contact.showPhone, base.contact.showPhone),
      addressLine1: text(contact.addressLine1, base.contact.addressLine1),
      addressLine2: text(contact.addressLine2, base.contact.addressLine2),
      country: text(contact.country, base.contact.country, 60),
      pincode: text(contact.pincode, base.contact.pincode, 12),
      showAddress: flag(contact.showAddress, base.contact.showAddress),
      hoursWeekdays: text(contact.hoursWeekdays, base.contact.hoursWeekdays),
      hoursSaturday: text(contact.hoursSaturday, base.contact.hoursSaturday),
      hoursSunday: text(contact.hoursSunday, base.contact.hoursSunday),
      grievanceName: text(contact.grievanceName, base.contact.grievanceName),
      grievanceEmail: text(contact.grievanceEmail, base.contact.grievanceEmail),
      grievanceResponse: text(contact.grievanceResponse, base.contact.grievanceResponse),
    },
    features: {
      promoteBusinessOnline: flag(features.promoteBusinessOnline, false),
    },
    media: {
      provider: parseMediaProvider(media.provider),
    },
  };
}