"use client";

import { useEffect, useState } from "react";
import {
  DEFAULT_SITE_CONFIG_FORM,
  type PaidPlanId,
  type PricingPlanForm,
  type SiteConfigForm,
} from "../lib/siteConfigAdmin";
import AdminActivityLog from "./AdminActivityLog";
import AdminContentLoader from "./AdminContentLoader";

type Section = "Media" | "Plans" | "Promote" | "Contact";

type Props = {
  adminId: string;
  canManage: boolean;
  focusSection?: Section | null;
};

type PromotionPrice = {
  id: string;
  name: string;
  priceInr: number;
  referenceInr: number;
};

const SECTIONS: Section[] = ["Media", "Plans", "Promote", "Contact"];

function rupees(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function configurationSnapshot(form: SiteConfigForm, prices: PromotionPrice[]) {
  return JSON.stringify({
    form,
    prices: prices
      .map(({ id, priceInr, referenceInr }) => ({ id, priceInr, referenceInr }))
      .sort((a, b) => a.id.localeCompare(b.id)),
  });
}

function offPercent(price: number, retail: number) {
  if (!Number.isFinite(price) || !Number.isFinite(retail) || retail <= price || retail <= 0) return null;
  return Math.round((1 - price / retail) * 100);
}

function Field({
  label,
  value,
  onChange,
  disabled,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
  type?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="admin-label mb-1 block">{label}</span>
      <input
        type={type}
        inputMode={type === "number" ? "numeric" : undefined}
        min={type === "number" ? 0 : undefined}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="admin-input disabled:opacity-60"
      />
    </label>
  );
}

function PricePair({
  offerLabel,
  offer,
  retailLabel,
  retail,
  disabled,
  onOffer,
  onRetail,
}: {
  offerLabel: string;
  offer: number;
  retailLabel: string;
  retail: number;
  disabled: boolean;
  onOffer: (value: string) => void;
  onRetail: (value: string) => void;
}) {
  const off = offPercent(offer, retail);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={offerLabel} type="number" disabled={disabled} value={String(offer)} onChange={onOffer} />
      <Field label={retailLabel} type="number" disabled={disabled} value={String(retail)} onChange={onRetail} />
      <p className="admin-card-description sm:col-span-2">
        Merchants pay {rupees(offer)}
        {off != null ? `. MRP ${rupees(retail)}, shown as ${off}% off.` : "."}
      </p>
    </div>
  );
}

function mirrorPricingLegacy(plans: PricingPlanForm[]) {
  const growth = plans.find((p) => p.id === "growth");
  const pro = plans.find((p) => p.id === "pro");
  return {
    growthMonthly: growth?.monthly.offerInr ?? DEFAULT_SITE_CONFIG_FORM.pricing.growthMonthly,
    growthMonthlyRetail: growth?.monthly.retailInr ?? DEFAULT_SITE_CONFIG_FORM.pricing.growthMonthlyRetail,
    proAnnual: pro?.annual.offerInr ?? DEFAULT_SITE_CONFIG_FORM.pricing.proAnnual,
    proAnnualRetail: pro?.annual.retailInr ?? DEFAULT_SITE_CONFIG_FORM.pricing.proAnnualRetail,
  };
}

function PlanCyclePrices({
  title,
  offer,
  retail,
  disabled,
  onOffer,
  onRetail,
}: {
  title: string;
  offer: number;
  retail: number;
  disabled: boolean;
  onOffer: (value: string) => void;
  onRetail: (value: string) => void;
}) {
  const off = offPercent(offer, retail);
  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3">
      <p className="admin-label mb-3">{title}</p>
      <PricePair
        offerLabel="Offer (₹)"
        offer={offer}
        retailLabel="MRP (₹)"
        retail={retail}
        disabled={disabled}
        onOffer={onOffer}
        onRetail={onRetail}
      />
      {off != null ? (
        <p className="admin-card-description mt-2 text-xs">Discount shown on site: {off}%</p>
      ) : null}
    </div>
  );
}

function PlanEditorCard({
  plan,
  disabled,
  onChange,
}: {
  plan: PricingPlanForm;
  disabled: boolean;
  onChange: (next: PricingPlanForm) => void;
}) {
  const setField = <K extends keyof PricingPlanForm>(key: K, value: PricingPlanForm[K]) => {
    onChange({ ...plan, [key]: value });
  };
  const setCyclePrice = (
    cycle: "monthly" | "annual",
    key: "offerInr" | "retailInr",
    value: string,
  ) => {
    const amount = Number(value);
    onChange({
      ...plan,
      [cycle]: {
        ...plan[cycle],
        [key]: Number.isFinite(amount) ? amount : 0,
      },
    });
  };

  return (
    <section className="admin-card min-w-0 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="admin-card-title">
            {plan.name}{" "}
            <span className="text-slate-500 font-normal text-sm">({plan.id.replace(/_/g, " ")})</span>
          </h2>
          <p className="admin-card-description">
            Disabled plans stay visible in admin but cannot be purchased on the website.
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm shrink-0">
          <input
            type="checkbox"
            disabled={disabled}
            checked={plan.enabled}
            onChange={(event) => setField("enabled", event.target.checked)}
          />
          <span className="admin-label">Enabled for checkout</span>
        </label>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Display name" disabled={disabled} value={plan.name} onChange={(value) => setField("name", value)} />
        <Field label="Badge" disabled={disabled} value={plan.badge} onChange={(value) => setField("badge", value.toUpperCase())} />
        <Field label="Tagline" disabled={disabled} value={plan.tagline} onChange={(value) => setField("tagline", value)} />
        <Field
          label="Sort order"
          type="number"
          disabled={disabled}
          value={String(plan.sortOrder)}
          onChange={(value) => setField("sortOrder", Number(value) || 0)}
        />
      </div>
      <label className="mt-3 block min-w-0">
        <span className="admin-label mb-1 block">Features (one per line)</span>
        <textarea
          disabled={disabled}
          rows={6}
          value={plan.features.join("\n")}
          onChange={(event) =>
            setField(
              "features",
              event.target.value
                .split("\n")
                .map((line) => line.trim())
                .filter(Boolean),
            )
          }
          className="admin-input min-h-[8rem] resize-y disabled:opacity-60"
        />
      </label>
      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        <PlanCyclePrices
          title="Monthly billing"
          offer={plan.monthly.offerInr}
          retail={plan.monthly.retailInr}
          disabled={disabled}
          onOffer={(value) => setCyclePrice("monthly", "offerInr", value)}
          onRetail={(value) => setCyclePrice("monthly", "retailInr", value)}
        />
        <PlanCyclePrices
          title="Annual billing"
          offer={plan.annual.offerInr}
          retail={plan.annual.retailInr}
          disabled={disabled}
          onOffer={(value) => setCyclePrice("annual", "offerInr", value)}
          onRetail={(value) => setCyclePrice("annual", "retailInr", value)}
        />
      </div>
    </section>
  );
}

export default function SiteConfigurationsContent({ adminId, canManage, focusSection = null }: Props) {
  const [form, setForm] = useState<SiteConfigForm>(DEFAULT_SITE_CONFIG_FORM);
  const [promotionPrices, setPromotionPrices] = useState<PromotionPrice[]>([]);
  const [section, setSection] = useState<Section>("Plans");
  const [s3Configured, setS3Configured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (focusSection) setSection(focusSection);
  }, [focusSection]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`/api/admin/site-config?adminId=${encodeURIComponent(adminId)}`);
        const body = (await response.json()) as {
          success?: boolean;
          config?: SiteConfigForm;
          promotionPrices?: PromotionPrice[];
          storage?: { s3Configured?: boolean };
          error?: string;
        };
        if (!cancelled && body.success && body.config) {
          const nextPrices = body.promotionPrices ?? [];
          setForm(body.config);
          setPromotionPrices(nextPrices);
          setSavedSnapshot(configurationSnapshot(body.config, nextPrices));
        }
        if (!cancelled && body.success) setS3Configured(Boolean(body.storage?.s3Configured));
        if (!cancelled && !body.success) setError(body.error || "Could not load site configuration.");
      } catch {
        if (!cancelled) setError("Could not load site configuration.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [adminId]);

  const dirty = savedSnapshot !== "" && configurationSnapshot(form, promotionPrices) !== savedSnapshot;

  const save = async () => {
    if (!dirty) return;
    const savingForm = form;
    const savingPrices = promotionPrices;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await fetch("/api/admin/site-config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminId, config: savingForm, promotionPrices: savingPrices }),
      });
      const body = (await response.json()) as { success?: boolean; error?: string };
      if (!body.success) setError(body.error || "Could not save.");
      else {
        setSavedSnapshot(configurationSnapshot(savingForm, savingPrices));
        setMessage("Saved. The website shows the new contact details within 15 minutes. Phone and the office address appear when their show boxes are checked. New plan prices apply to the next checkout. Existing mandates and promotion orders keep the price already charged.");
      }
    } catch {
      setError("Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const updatePlan = (id: PaidPlanId, next: PricingPlanForm) => {
    setForm((current) => {
      const plans = current.pricing.plans.map((plan) => (plan.id === id ? next : plan));
      return {
        ...current,
        pricing: {
          plans,
          ...mirrorPricingLegacy(plans),
        },
      };
    });
  };

  const setPromotionPrice = (id: string, key: "priceInr" | "referenceInr", value: string) => {
    const amount = Number(value);
    setPromotionPrices((current) =>
      current.map((item) =>
        item.id === id ? { ...item, [key]: Number.isFinite(amount) ? amount : 0 } : item,
      ),
    );
  };

  const setContact = (key: keyof SiteConfigForm["contact"], value: string | boolean) => {
    setForm((current) => ({
      ...current,
      contact: { ...current.contact, [key]: value },
    }));
  };

  if (loading) return <AdminContentLoader label="Loading site configuration" />;

  return (
    <div className="w-full min-w-0 max-w-5xl space-y-4">
      <div className="admin-page-header">
        <div className="min-w-0">
          <h1 className="admin-page-title">Site Configurations</h1>
          <p className="admin-page-subtitle">
            Photo storage, plan prices, Promote your business online, and the public contact details. A Developer sees this tab. Other accounts see it only after it is granted.
          </p>
        </div>
        <button
          type="button"
          disabled={!canManage || saving || !dirty}
          onClick={() => void save()}
          className="admin-btn-primary self-start shrink-0 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save configuration"}
        </button>
      </div>

      {!canManage ? (
        <div className="admin-card px-4 py-3">
          <p className="admin-card-description">You can read this page. Saving is turned off for this account.</p>
        </div>
      ) : null}
      {error ? <div className="admin-alert-error">{error}</div> : null}
      {message ? (
        <div className="admin-card px-4 py-3">
          <p className="admin-card-title">Saved</p>
          <p className="admin-card-description">{message}</p>
        </div>
      ) : null}

      <div className="admin-segmented flex-wrap">
        {SECTIONS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setSection(item)}
            className={`admin-segmented-btn ${section === item ? "admin-segmented-btn-active" : "admin-segmented-btn-idle"}`}
          >
            {item}
          </button>
        ))}
      </div>

      {section === "Media" ? (
        <section className="admin-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 max-w-2xl">
              <h2 className="admin-card-title">Photo storage</h2>
              <p className="admin-card-description">
                Saving Amazon S3 points the copied public photos and the copied promotion video at Amazon S3 on the website, the app, and Admin. New photos, promotion videos, CVs, and verification files then go to Amazon S3. Saving Cloudinary restores the copied addresses. Anything that was not copied stays on its current address. Verification files stay private.
              </p>
            </div>
            <div className="admin-segmented shrink-0">
              <button
                type="button"
                disabled={!canManage}
                onClick={() => setForm((current) => ({ ...current, media: { provider: "cloudinary" } }))}
                className={`admin-segmented-btn ${form.media.provider === "cloudinary" ? "admin-segmented-btn-active" : "admin-segmented-btn-idle"} disabled:opacity-50`}
                aria-pressed={form.media.provider === "cloudinary"}
              >
                Cloudinary
              </button>
              <button
                type="button"
                disabled={!canManage}
                onClick={() => {
                  if (!s3Configured) {
                    setMessage("");
                    setError("Amazon S3 is not connected on this server yet. Photos stay on Cloudinary.");
                    return;
                  }
                  setError("");
                  setForm((current) => ({ ...current, media: { provider: "s3" } }));
                }}
                className={`admin-segmented-btn ${form.media.provider === "s3" ? "admin-segmented-btn-active" : "admin-segmented-btn-idle"} disabled:opacity-50`}
                aria-pressed={form.media.provider === "s3"}
              >
                Amazon S3
              </button>
            </div>
          </div>
          <p className="admin-card-description mt-4">
            {form.media.provider === "cloudinary"
              ? "Cloudinary is selected. The website, the Android app, and this admin keep the current photos and uploads."
              : s3Configured
                ? "Amazon S3 is selected and connected. New public photos from the website, the Android app, and this admin go to Amazon S3 after you save."
                : "Amazon S3 cannot be selected until storage is connected. Photos and uploads keep using Cloudinary."}
          </p>
        </section>
      ) : null}

      {section === "Plans" ? (
        <div className="space-y-4">
          <section className="admin-card p-4 sm:p-5">
            <h2 className="admin-card-title">Subscription plans</h2>
            <p className="admin-card-description">
              Growth, Pro, and Priority Plus — monthly and annual prices, copy, and feature lists. Starter stays free on the website. Legacy API fields (
              growthMonthly, proAnnual) are mirrored automatically from Growth monthly and Pro annual when you save.
            </p>
          </section>
          {form.pricing.plans.map((plan) => (
            <PlanEditorCard
              key={plan.id}
              plan={plan}
              disabled={!canManage}
              onChange={(next) => updatePlan(plan.id, next)}
            />
          ))}
        </div>
      ) : null}

      {section === "Promote" ? (
        <div className="space-y-4">
          <section className="admin-card p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="admin-card-title">Promote your business online</h2>
                <p className="admin-card-description max-w-xl">
                  Hidden removes the feature and its pages. Visible shows them. Package prices apply to the next checkout. An order already placed keeps the price the merchant paid.
                </p>
              </div>
              <button
                type="button"
                disabled={!canManage}
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    features: { promoteBusinessOnline: !current.features.promoteBusinessOnline },
                  }))
                }
                className={`${
                  form.features.promoteBusinessOnline ? "admin-btn-primary" : "admin-btn-secondary"
                } shrink-0 disabled:opacity-50`}
                aria-pressed={form.features.promoteBusinessOnline}
              >
                {form.features.promoteBusinessOnline ? "Visible" : "Hidden"}
              </button>
            </div>
          </section>
          {promotionPrices.length === 0 ? (
            <section className="admin-card p-4 sm:p-5">
              <p className="admin-card-description">No promotion packages are stored yet.</p>
            </section>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {promotionPrices.map((item) => (
                <section key={item.id} className="admin-card min-w-0 p-4 sm:p-5">
                  <h2 className="admin-card-title">{item.name}</h2>
                  <p className="admin-card-description">Offer price and MRP, in rupees.</p>
                  <div className="mt-4">
                    <PricePair
                      offerLabel="Offer price (₹)"
                      offer={item.priceInr}
                      retailLabel="MRP (₹)"
                      retail={item.referenceInr}
                      disabled={!canManage}
                      onOffer={(value) => setPromotionPrice(item.id, "priceInr", value)}
                      onRetail={(value) => setPromotionPrice(item.id, "referenceInr", value)}
                    />
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {section === "Contact" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="admin-card p-4 sm:p-5">
            <h2 className="admin-card-title">Business</h2>
            <p className="admin-card-description">Name and the address used when it is shown.</p>
            <div className="mt-4 grid gap-3">
              <Field label="Company name" disabled={!canManage} value={form.contact.companyName} onChange={(value) => setContact("companyName", value)} />
              <Field label="Brand" disabled={!canManage} value={form.contact.brand} onChange={(value) => setContact("brand", value)} />
              <Field label="Address line 1" disabled={!canManage} value={form.contact.addressLine1} onChange={(value) => setContact("addressLine1", value)} />
              <Field label="Address line 2" disabled={!canManage} value={form.contact.addressLine2} onChange={(value) => setContact("addressLine2", value)} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Country" disabled={!canManage} value={form.contact.country} onChange={(value) => setContact("country", value)} />
                <Field label="Pincode" disabled={!canManage} value={form.contact.pincode} onChange={(value) => setContact("pincode", value)} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.contact.showAddress}
                  onChange={(event) => setContact("showAddress", event.target.checked)}
                />
                <span className="admin-label">Show address on the website</span>
              </label>
            </div>
          </section>

          <section className="admin-card p-4 sm:p-5">
            <h2 className="admin-card-title">Reach</h2>
            <p className="admin-card-description">Email, phone, and the support hours.</p>
            <div className="mt-4 grid gap-3">
              <Field label="Email" disabled={!canManage} value={form.contact.email} onChange={(value) => setContact("email", value)} />
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Phone" disabled={!canManage} value={form.contact.phone} onChange={(value) => setContact("phone", value)} />
                <Field label="Phone as shown" disabled={!canManage} value={form.contact.phoneDisplay} onChange={(value) => setContact("phoneDisplay", value)} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={form.contact.showPhone}
                  onChange={(event) => setContact("showPhone", event.target.checked)}
                />
                <span className="admin-label">Show phone on the website</span>
              </label>
              <Field label="Weekday hours" disabled={!canManage} value={form.contact.hoursWeekdays} onChange={(value) => setContact("hoursWeekdays", value)} />
              <Field label="Saturday hours" disabled={!canManage} value={form.contact.hoursSaturday} onChange={(value) => setContact("hoursSaturday", value)} />
              <Field label="Sunday hours" disabled={!canManage} value={form.contact.hoursSunday} onChange={(value) => setContact("hoursSunday", value)} />
            </div>
          </section>

          <section className="admin-card p-4 sm:p-5 lg:col-span-2">
            <h2 className="admin-card-title">Grievance</h2>
            <p className="admin-card-description">Shown with the public contact details.</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <Field label="Officer" disabled={!canManage} value={form.contact.grievanceName} onChange={(value) => setContact("grievanceName", value)} />
              <Field label="Email" disabled={!canManage} value={form.contact.grievanceEmail} onChange={(value) => setContact("grievanceEmail", value)} />
              <Field label="Response time" disabled={!canManage} value={form.contact.grievanceResponse} onChange={(value) => setContact("grievanceResponse", value)} />
            </div>
          </section>
        </div>
      ) : null}

      <AdminActivityLog />
    </div>
  );
}
