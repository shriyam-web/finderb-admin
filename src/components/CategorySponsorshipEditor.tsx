"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
} from "react";
import { createClient } from "../../utils/supabase/client";
import { uploadAdminImage } from "../utils/cloudinary";
import {
  businessBelongsToCategory,
  splitBusinessCategories,
  type CategoryRef,
} from "../lib/categoryLabel";

type MerchantLite = { id: string; name: string; category: string; city?: string | null };
type Surface = "home" | "results";

type SlotDraft = {
  businessId: string;
  active: boolean;
  allowDuplicate: boolean;
  startsAt: string;
  expiresAt: string;
};

type BannerDraft = {
  key: string;
  id?: string;
  imageUrl: string;
  businessId: string;
  active: boolean;
};

export type SponsorshipSaveResult =
  | {
      ok: true;
      patch: {
        position_1_business_id: string | null;
        position_2_business_id: string | null;
        position_3_business_id: string | null;
        position_4_business_id: null;
        position_5_business_id: null;
        fixedSlots: number;
      };
    }
  | { ok: false };

export type SponsorshipEditorHandle = {
  save: () => Promise<SponsorshipSaveResult>;
  auditPair: () => { before: unknown; after: unknown } | null;
};

const SURFACES: { id: Surface; title: string; hint: string }[] = [
  {
    id: "home",
    title: "Home screen",
    hint: "Positions inside the category row on the home screen.",
  },
  {
    id: "results",
    title: "Category and search results",
    hint: "Positions when someone opens this category or searches it.",
  },
];

function emptySlots(): Record<Surface, SlotDraft[]> {
  const blank = (): SlotDraft => ({
    businessId: "",
    active: true,
    allowDuplicate: false,
    startsAt: "",
    expiresAt: "",
  });
  return {
    home: [blank(), blank(), blank()],
    results: [blank(), blank(), blank()],
  };
}

function toLocalInput(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function fromLocalInput(value: string) {
  if (!value.trim()) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function missingTable(error: { message?: string; code?: string } | null) {
  const msg = `${error?.code || ""} ${error?.message || ""}`.toLowerCase();
  return (
    msg.includes("42p01") ||
    msg.includes("pgrst205") ||
    msg.includes("does not exist") ||
    msg.includes("schema cache") ||
    msg.includes("could not find")
  );
}

function slotError(slots: SlotDraft[], label: string) {
  const seen = new Map<string, number>();
  slots.forEach((slot, index) => {
    const businessId = slot.businessId.trim();
    if (!businessId || !slot.active) return;
    if (slot.expiresAt) {
      const end = Date.parse(slot.expiresAt);
      if (Number.isFinite(end) && end <= Date.now()) return;
    }
    const previous = seen.get(businessId);
    if (previous && !slot.allowDuplicate) {
      throw new Error(
        `${label} position ${index + 1} uses a business already in position ${previous}. Allow it in another position, or pick a different business.`,
      );
    }
    if (!seen.has(businessId)) seen.set(businessId, index + 1);
  });
}

function categoryLabels(value: string) {
  const labels = splitBusinessCategories(value);
  return labels.length ? labels.join(", ") : "no category";
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function isPast(value: string) {
  if (!value) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time <= Date.now();
}

function isFuture(value: string) {
  if (!value) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && time > Date.now();
}

function slotStatus(slot: SlotDraft): { key: string; label: string } {
  if (!slot.businessId.trim()) return { key: "empty", label: "Empty" };
  if (!slot.active) return { key: "inactive", label: "Inactive" };
  if (isFuture(slot.startsAt)) return { key: "scheduled", label: `Starts ${formatWhen(slot.startsAt)}` };
  if (isPast(slot.expiresAt)) return { key: "expired", label: `Expired ${formatWhen(slot.expiresAt)}` };
  return { key: "live", label: "Occupied" };
}

function duplicatePosition(slots: SlotDraft[], index: number) {
  const slot = slots[index];
  const businessId = slot.businessId.trim();
  if (!businessId || !slot.active || slot.allowDuplicate || isPast(slot.expiresAt)) return null;
  for (let otherIndex = 0; otherIndex < slots.length; otherIndex += 1) {
    if (otherIndex === index) continue;
    const other = slots[otherIndex];
    if (other.businessId.trim() !== businessId) continue;
    if (!other.active || other.allowDuplicate || isPast(other.expiresAt)) continue;
    return otherIndex + 1;
  }
  return null;
}

function sponsorshipSnapshot(
  nextSlots: Record<Surface, SlotDraft[]>,
  nextBanners: BannerDraft[],
  removed: string[],
) {
  return JSON.stringify({
    slots: nextSlots,
    banners: nextBanners.map((banner) => ({
      key: banner.key,
      id: banner.id || "",
      imageUrl: banner.imageUrl,
      businessId: banner.businessId,
      active: banner.active,
    })),
    removed,
  });
}

function businessLabel(id: string, list: MerchantLite[]) {
  const trimmed = id.trim();
  if (!trimmed) return "empty";
  return list.find((merchant) => merchant.id === trimmed)?.name || "a business that is not in the list";
}

function invalidWindow(slot: SlotDraft) {
  if (!slot.startsAt || !slot.expiresAt) return false;
  const start = Date.parse(slot.startsAt);
  const end = Date.parse(slot.expiresAt);
  return Number.isFinite(start) && Number.isFinite(end) && end <= start;
}

function BusinessPicker({
  field,
  merchant,
  categoryName,
  inCategory,
  categoryOnly,
  canManage,
  query,
  open,
  results,
  more,
  onQuery,
  onOpen,
  onClose,
  onSelect,
  onClear,
}: {
  field: string;
  merchant: MerchantLite | undefined;
  categoryName: string;
  inCategory: (merchant: MerchantLite) => boolean;
  categoryOnly: boolean;
  canManage: boolean;
  query: string;
  open: boolean;
  results: MerchantLite[];
  more: boolean;
  onQuery: (value: string) => void;
  onOpen: () => void;
  onClose: () => void;
  onSelect: (merchant: MerchantLite) => void;
  onClear: () => void;
}) {
  const mismatch = merchant ? !inCategory(merchant) : false;
  return (
    <div className="space-y-1.5">
      {merchant ? (
        <div className="rounded-md border border-slate-200 bg-white px-2.5 py-2">
          <p className="text-xs font-medium text-slate-900">
            {merchant.name}
            {merchant.city ? ` · ${merchant.city}` : ""}
          </p>
          <p className="truncate font-mono text-[11px] text-slate-600">{merchant.id}</p>
        </div>
      ) : null}
      {mismatch && merchant ? (
        <p className="sponsor-category-warn">
          This business belongs to {categoryLabels(merchant.category)}, a different category than {categoryName}. You can keep it, or choose a business from {categoryName}.
        </p>
      ) : null}
      <label className="block text-[11px] font-medium text-slate-600" htmlFor={field}>
        Search by name or business id
      </label>
      <div className="flex items-center gap-2">
        <input
          id={field}
          value={query}
          disabled={!canManage}
          onChange={(event) => onQuery(event.target.value)}
          onFocus={onOpen}
          onBlur={onClose}
          placeholder="Name, city, or business id"
          className="flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
        />
        {merchant ? (
          <button
            type="button"
            className="rounded-md px-2 py-1 text-[11px] text-rose-700 hover:bg-rose-50"
            onMouseDown={(event) => event.preventDefault()}
            onClick={onClear}
          >
            Clear
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="max-h-52 overflow-y-auto rounded-md border border-slate-200 bg-white">
          {results.length === 0 ? (
            <p className="px-2.5 py-2 text-xs text-slate-600">
              {query.trim()
                ? "No business matches that name, city, or id."
                : categoryOnly
                  ? `No businesses are in ${categoryName} yet. Turn off Only this category to search every business.`
                  : "Type a name, city, or business id."}
            </p>
          ) : (
            results.map((item) => {
              const sameCategory = inCategory(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  className="block w-full border-b border-slate-100 px-2.5 py-2 text-left last:border-0 hover:bg-slate-50"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => onSelect(item)}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block text-xs font-medium text-slate-900">{item.name}</span>
                      <span className="block truncate font-mono text-[10px] text-slate-500">{item.id}</span>
                      <span className="block truncate text-[11px] text-slate-600">
                        {[item.city, categoryLabels(item.category)].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span
                      className={`sponsor-pick-tag ${sameCategory ? "is-same" : "is-other"}`}
                    >
                      {sameCategory ? "This category" : "Different category"}
                    </span>
                  </span>
                </button>
              );
            })
          )}
          {more ? (
            <p className="px-2.5 py-1.5 text-[11px] text-slate-500">Keep typing to narrow the list.</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const CategorySponsorshipEditor = forwardRef<
  SponsorshipEditorHandle,
  {
    categoryId: string;
    categoryName: string;
    categories: CategoryRef[];
    merchants: MerchantLite[];
    canManage: boolean;
    onDirtyChange?: (dirty: boolean) => void;
  }
>(function CategorySponsorshipEditor(
  { categoryId, categoryName, categories, merchants, canManage, onDirtyChange },
  ref,
) {
  const [slots, setSlots] = useState(emptySlots);
  const [banners, setBanners] = useState<BannerDraft[]>([]);
  const [removedBannerIds, setRemovedBannerIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState<Record<string, string>>({});
  const [openField, setOpenField] = useState<string | null>(null);
  const [onlyThisCategory, setOnlyThisCategory] = useState(true);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [savedMark, setSavedMark] = useState("");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      const supabase = createClient();
      const [placementRes, bannerRes, categoryRes] = await Promise.all([
        supabase
          .from("category_sponsored_placements")
          .select("surface, position, business_id, active, allow_duplicate, starts_at, expires_at")
          .eq("category_id", categoryId),
        supabase
          .from("category_sponsored_banners")
          .select("id, image_url, business_id, active, sort_order")
          .eq("category_id", categoryId)
          .order("sort_order", { ascending: true }),
        supabase
          .from("categories")
          .select("position_1_business_id, position_2_business_id, position_3_business_id")
          .eq("id", categoryId)
          .maybeSingle(),
      ]);
      if (cancelled) return;
      if (missingTable(placementRes.error) || missingTable(bannerRes.error)) {
        setError(
          "Sponsored rankings are not in the database yet. Apply supabase/category_sponsorships.sql, then reload.",
        );
        setLoading(false);
        return;
      }
      if (placementRes.error) setError(placementRes.error.message);
      if (bannerRes.error) setError(bannerRes.error.message);
      const next = emptySlots();
      for (const row of placementRes.data ?? []) {
        const surface = row.surface === "home" ? "home" : row.surface === "results" ? "results" : null;
        const position = Number(row.position);
        if (!surface || position < 1 || position > 3) continue;
        next[surface][position - 1] = {
          businessId: row.business_id || "",
          active: row.active !== false,
          allowDuplicate: Boolean(row.allow_duplicate),
          startsAt: toLocalInput(row.starts_at),
          expiresAt: toLocalInput(row.expires_at),
        };
      }
      const hasSaved = (placementRes.data ?? []).length > 0;
      if (!hasSaved && categoryRes.data) {
        [1, 2, 3].forEach((position) => {
          const businessId = categoryRes.data?.[`position_${position}_business_id` as "position_1_business_id"] || "";
          if (!businessId) return;
          next.home[position - 1].businessId = businessId;
          next.results[position - 1].businessId = businessId;
        });
      }
      const loadedBanners = (bannerRes.data ?? []).map((row) => ({
        key: row.id,
        id: row.id,
        imageUrl: row.image_url || "",
        businessId: row.business_id || "",
        active: row.active !== false,
      }));
      setSlots(next);
      setBanners(loadedBanners);
      setRemovedBannerIds([]);
      setSavedMark(sponsorshipSnapshot(next, loadedBanners, []));
      setLoading(false);
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [categoryId]);

  const categoryRef = useMemo<CategoryRef>(() => {
    return (
      categories.find((item) => item.id === categoryId) || {
        id: categoryId,
        name: categoryName,
      }
    );
  }, [categories, categoryId, categoryName]);

  const inCategory = (merchant: MerchantLite) =>
    businessBelongsToCategory(merchant.category, categoryRef, categories);

  function merchantResults(term: string) {
    const q = term.trim().toLowerCase();
    const pool = merchants.filter((merchant) => {
      if (onlyThisCategory && !inCategory(merchant)) return false;
      if (!q) return onlyThisCategory;
      return (
        merchant.name.toLowerCase().includes(q) ||
        merchant.id.toLowerCase().includes(q) ||
        (merchant.city || "").toLowerCase().includes(q)
      );
    });
    const sorted = [...pool].sort((a, b) => {
      const rank = Number(inCategory(b)) - Number(inCategory(a));
      if (rank !== 0) return rank;
      return a.name.localeCompare(b.name);
    });
    return { rows: sorted.slice(0, 8), more: sorted.length > 8 };
  }

  const activeBannerCount = banners.filter((banner) => banner.active).length;
  const sponsorshipDirty =
    !loading && savedMark !== "" && sponsorshipSnapshot(slots, banners, removedBannerIds) !== savedMark;
  const positionNotes = [0, 1, 2].flatMap((index) => {
    const homeId = slots.home[index]?.businessId.trim() || "";
    const resultsId = slots.results[index]?.businessId.trim() || "";
    if (homeId === resultsId) return [];
    return [
      `Home #${index + 1} is ${businessLabel(homeId, merchants)} and category #${index + 1} is ${businessLabel(resultsId, merchants)}.`,
    ];
  });

  useEffect(() => {
    onDirtyChange?.(sponsorshipDirty);
  }, [onDirtyChange, sponsorshipDirty]);

  useEffect(() => {
    return () => onDirtyChange?.(false);
  }, [onDirtyChange]);

  function updateSlot(surface: Surface, index: number, patch: Partial<SlotDraft>) {
    setSlots((current) => {
      const next = { ...current, [surface]: current[surface].map((slot) => ({ ...slot })) };
      next[surface][index] = { ...next[surface][index], ...patch };
      return next;
    });
  }

  async function uploadBanner(file: File, key: string) {
    if (!canManage) return;
    try {
      setUploadingKey(key);
      const url = await uploadAdminImage(file, "Categories");
      setBanners((current) =>
        current.map((banner) => (banner.key === key ? { ...banner, imageUrl: url } : banner)),
      );
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : "Upload failed");
    } finally {
      setUploadingKey(null);
    }
  }

  function moveBanner(index: number, direction: -1 | 1) {
    setBanners((current) => {
      const target = index + direction;
      if (target < 0 || target >= current.length) return current;
      const next = current.slice();
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  }

  function addBanner() {
    if (activeBannerCount >= 3) {
      setError("Only 3 banners can be active. Deactivate one before adding another active banner.");
      return;
    }
    setError(null);
    setBanners((current) => [
      ...current,
      {
        key: `new-${Date.now()}`,
        imageUrl: "",
        businessId: "",
        active: true,
      },
    ]);
  }

  useImperativeHandle(ref, () => ({
    auditPair: () => {
      if (!savedMark) return null;
      try {
        return {
          before: JSON.parse(savedMark),
          after: JSON.parse(sponsorshipSnapshot(slots, banners, removedBannerIds)),
        };
      } catch {
        return null;
      }
    },
    save: async () => {
      if (!canManage) return { ok: false };
      try {
        for (const surface of ["home", "results"] as const) {
          const label = surface === "home" ? "Home" : "Category results";
          slots[surface].forEach((slot, index) => {
            if (invalidWindow(slot)) {
              throw new Error(`${label} position ${index + 1} must expire after it starts.`);
            }
          });
          slotError(slots[surface], label);
        }
        const active = banners.filter((banner) => banner.active);
        if (active.length > 3) {
          throw new Error("Only 3 banners can be active in one category.");
        }
        for (const banner of banners) {
          if (!banner.businessId.trim()) throw new Error("Choose the business profile each banner opens.");
          if (!banner.imageUrl.trim() || banner.imageUrl === "Not Set") {
            throw new Error("Upload an image for each banner.");
          }
        }
      } catch (validationError) {
        const message = validationError instanceof Error ? validationError.message : "Check the sponsored settings.";
        setError(message);
        return { ok: false };
      }

      const supabase = createClient();
      const now = new Date().toISOString();
      for (const surface of ["home", "results"] as const) {
        for (let index = 0; index < 3; index += 1) {
          const slot = slots[surface][index];
          const position = index + 1;
          if (!slot.businessId.trim()) {
            const removed = await supabase
              .from("category_sponsored_placements")
              .delete()
              .eq("category_id", categoryId)
              .eq("surface", surface)
              .eq("position", position);
            if (removed.error && !missingTable(removed.error)) {
              setError(removed.error.message);
              return { ok: false };
            }
            continue;
          }
          const saved = await supabase.from("category_sponsored_placements").upsert(
            {
              category_id: categoryId,
              surface,
              position,
              business_id: slot.businessId.trim(),
              active: slot.active,
              allow_duplicate: slot.allowDuplicate,
              starts_at: fromLocalInput(slot.startsAt),
              expires_at: fromLocalInput(slot.expiresAt),
              updated_at: now,
            },
            { onConflict: "category_id,surface,position" },
          );
          if (saved.error) {
            setError(saved.error.message);
            return { ok: false };
          }
        }
      }

      for (const id of removedBannerIds) {
        const removed = await supabase.from("category_sponsored_banners").delete().eq("id", id);
        if (removed.error) {
          setError(removed.error.message);
          return { ok: false };
        }
      }
      for (let index = 0; index < banners.length; index += 1) {
        const banner = banners[index];
        const payload = {
          category_id: categoryId,
          business_id: banner.businessId.trim(),
          image_url: banner.imageUrl.trim(),
          active: banner.active,
          sort_order: index,
          updated_at: now,
        };
        const saved = banner.id
          ? await supabase.from("category_sponsored_banners").update(payload).eq("id", banner.id)
          : await supabase.from("category_sponsored_banners").insert(payload);
        if (saved.error) {
          setError(saved.error.message);
          return { ok: false };
        }
      }

      const liveResults = slots.results.map((slot) => {
        if (!slot.businessId.trim() || !slot.active) return null;
        if (isFuture(slot.startsAt)) return null;
        if (slot.expiresAt) {
          const end = Date.parse(slot.expiresAt);
          if (Number.isFinite(end) && end <= Date.now()) return null;
        }
        return slot.businessId.trim();
      });
      setError(null);
      return {
        ok: true,
        patch: {
          position_1_business_id: liveResults[0],
          position_2_business_id: liveResults[1],
          position_3_business_id: liveResults[2],
          position_4_business_id: null,
          position_5_business_id: null,
          fixedSlots: 3,
        },
      };
    },
  }));

  if (loading) {
    return <p className="text-xs text-slate-500">Loading sponsored positions…</p>;
  }

  return (
    <div className="space-y-4">
      {error ? <p className="sponsor-panel-error">{error}</p> : null}
      {sponsorshipDirty ? (
        <p className="sponsor-unsaved">
          Sponsorship changes are not saved. Save changes keeps them. Cancel drops them.
        </p>
      ) : null}
      {positionNotes.length > 0 ? (
        <div className="sponsor-drift">
          {positionNotes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
      <label className="sponsor-category-toggle">
        <input
          type="checkbox"
          checked={onlyThisCategory}
          onChange={(event) => setOnlyThisCategory(event.target.checked)}
        />
        Only this category
        <span>Search stays inside {categoryName} until this is turned off.</span>
      </label>
      {SURFACES.map((surface) => (
        <section key={surface.id} className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{surface.title}</h3>
              <p className="text-[11px] text-slate-400">{surface.hint}</p>
            </div>
            {surface.id === "results" ? (
              <button
                type="button"
                disabled={!canManage}
                className="sponsor-copy-btn"
                onClick={() => {
                  const filled = slots.results.some((slot) => slot.businessId.trim());
                  if (
                    filled &&
                    !confirm("Replace the category and search positions with the home screen positions?")
                  ) {
                    return;
                  }
                  setSlots((current) => ({
                    ...current,
                    results: current.home.map((slot) => ({ ...slot })),
                  }));
                }}
              >
                Copy from Home
              </button>
            ) : null}
          </div>
          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
            {slots[surface.id].map((slot, index) => {
              const field = `${surface.id}-${index}`;
              const occupied = Boolean(slot.businessId);
              const merchant = merchants.find((item) => item.id === slot.businessId);
              const results = merchantResults(search[field] || "");
              const status = slotStatus(slot);
              const duplicate = duplicatePosition(slots[surface.id], index);
              return (
                <div key={field} className="space-y-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`sponsor-slot-status is-${status.key}`}>
                      #{index + 1} · {status.label}
                    </span>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={slot.active}
                        disabled={!canManage}
                        onChange={(event) => updateSlot(surface.id, index, { active: event.target.checked })}
                      />
                      Active
                    </label>
                  </div>
                  <BusinessPicker
                    field={field}
                    merchant={merchant}
                    categoryName={categoryName}
                    inCategory={inCategory}
                    categoryOnly={onlyThisCategory}
                    canManage={canManage}
                    query={search[field] || ""}
                    open={openField === field}
                    results={results.rows}
                    more={results.more}
                    onQuery={(value) => {
                      setSearch((current) => ({ ...current, [field]: value }));
                      setOpenField(field);
                    }}
                    onOpen={() => setOpenField(field)}
                    onClose={() => setOpenField((current) => (current === field ? null : current))}
                    onSelect={(item) => {
                      updateSlot(surface.id, index, { businessId: item.id });
                      setSearch((current) => ({ ...current, [field]: "" }));
                      setOpenField(null);
                    }}
                    onClear={() => {
                      updateSlot(surface.id, index, {
                        businessId: "",
                        active: true,
                        allowDuplicate: false,
                        startsAt: "",
                        expiresAt: "",
                      });
                      setSearch((current) => ({ ...current, [field]: "" }));
                      setOpenField(null);
                    }}
                  />
                  {occupied && !merchant ? (
                    <p className="sponsor-category-warn">
                      Saved business {slot.businessId} is not in the current business list. You can keep it or clear it.
                    </p>
                  ) : null}
                  {duplicate ? (
                    <p className="sponsor-category-warn">
                      This business is already in position {duplicate}. Turn on “Allow this business in another position”, or pick a different business.
                    </p>
                  ) : null}
                  {invalidWindow(slot) ? (
                    <p className="sponsor-category-warn">The expiry has to be after the start.</p>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-3">
                    <label className="text-[11px] text-slate-500">
                      Starts
                      <input
                        type="datetime-local"
                        value={slot.startsAt}
                        disabled={!canManage}
                        onChange={(event) => updateSlot(surface.id, index, { startsAt: event.target.value })}
                        className="sponsor-datetime"
                      />
                    </label>
                    <label className="text-[11px] text-slate-500">
                      Expires
                      <input
                        type="datetime-local"
                        value={slot.expiresAt}
                        disabled={!canManage}
                        onChange={(event) => updateSlot(surface.id, index, { expiresAt: event.target.value })}
                        className="sponsor-datetime"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={slot.allowDuplicate}
                        disabled={!canManage}
                        onChange={(event) =>
                          updateSlot(surface.id, index, { allowDuplicate: event.target.checked })
                        }
                      />
                      Allow this business in another position
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Sponsored banners
            </h3>
            <p className="text-[11px] text-slate-400">
              Up to 3 active banners on this category page. Each one opens a business profile. {activeBannerCount}/3 active.
            </p>
          </div>
          <button
            type="button"
            disabled={!canManage}
            onClick={addBanner}
            className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Add banner
          </button>
        </div>
        {banners.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-xs text-slate-400">
            No sponsored banners yet.
          </p>
        ) : (
          <div className="space-y-2">
            {banners.map((banner, index) => {
              const field = `banner-${banner.key}`;
              const merchant = merchants.find((item) => item.id === banner.businessId);
              const results = merchantResults(search[field] || "");
              return (
                <div key={banner.key} className="space-y-2 rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      Banner {index + 1} · {banner.active ? "Active" : "Inactive"}
                      {index === 0 ? " · Shows first" : ""}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        className="sponsor-order-btn"
                        disabled={!canManage || index === 0}
                        onClick={() => moveBanner(index, -1)}
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="sponsor-order-btn"
                        disabled={!canManage || index === banners.length - 1}
                        onClick={() => moveBanner(index, 1)}
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="text-[11px] text-rose-600"
                        onClick={() => {
                          if (banner.id) setRemovedBannerIds((current) => [...current, banner.id as string]);
                          setBanners((current) => current.filter((item) => item.key !== banner.key));
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="sponsor-banner-preview">
                    {banner.imageUrl ? (
                      <img src={banner.imageUrl} alt="" />
                    ) : (
                      <div className="sponsor-banner-empty">No image</div>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500">
                    This is the wide crop visitors see on the category page. Anything outside the frame is cut off.
                  </p>
                  <div className="flex items-center gap-3">
                    <label className="cursor-pointer rounded-md border border-dashed border-slate-300 px-3 py-2 text-[11px] text-slate-600">
                      {uploadingKey === banner.key ? "Uploading…" : banner.imageUrl ? "Replace image" : "Upload image"}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={!canManage || uploadingKey === banner.key}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void uploadBanner(file, banner.key);
                        }}
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
                      <input
                        type="checkbox"
                        checked={banner.active}
                        disabled={!canManage}
                        onChange={(event) => {
                          const nextActive = event.target.checked;
                          if (nextActive && banners.filter((item) => item.active && item.key !== banner.key).length >= 3) {
                            setError("Only 3 banners can be active at the same time.");
                            return;
                          }
                          setError(null);
                          setBanners((current) =>
                            current.map((item) =>
                              item.key === banner.key ? { ...item, active: nextActive } : item,
                            ),
                          );
                        }}
                      />
                      Active
                    </label>
                  </div>
                  <BusinessPicker
                    field={field}
                    merchant={merchant}
                    categoryName={categoryName}
                    inCategory={inCategory}
                    categoryOnly={onlyThisCategory}
                    canManage={canManage}
                    query={search[field] || ""}
                    open={openField === field}
                    results={results.rows}
                    more={results.more}
                    onQuery={(value) => {
                      setSearch((current) => ({ ...current, [field]: value }));
                      setOpenField(field);
                    }}
                    onOpen={() => setOpenField(field)}
                    onClose={() => setOpenField((current) => (current === field ? null : current))}
                    onSelect={(item) => {
                      setBanners((current) =>
                        current.map((itemBanner) =>
                          itemBanner.key === banner.key ? { ...itemBanner, businessId: item.id } : itemBanner,
                        ),
                      );
                      setSearch((current) => ({ ...current, [field]: "" }));
                      setOpenField(null);
                    }}
                    onClear={() => {
                      setBanners((current) =>
                        current.map((itemBanner) =>
                          itemBanner.key === banner.key ? { ...itemBanner, businessId: "" } : itemBanner,
                        ),
                      );
                      setSearch((current) => ({ ...current, [field]: "" }));
                      setOpenField(null);
                    }}
                  />
                  {!banner.businessId ? (
                    <p className="sponsor-category-warn">Choose a business before saving.</p>
                  ) : !merchant ? (
                    <p className="sponsor-category-warn">
                      Saved business {banner.businessId} is not in the current business list. You can keep it or clear it.
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
});

export default CategorySponsorshipEditor;
