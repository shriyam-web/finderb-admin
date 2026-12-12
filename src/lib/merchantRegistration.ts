import {
  indianMobileValidationError,
  isValidIndianLandlineDigits,
  normalizeIndianPhoneForStorage,
} from "./indianPhone";
import { validateRegistrationPassword } from "./merchantPasswordPolicy";
import { normalizePaymentModes } from "./paymentModes";
import { mixedNameLanguageError } from "./singleLanguageName";

export const REGISTRATION_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_NAME_LENGTH = 2;
export const MIN_ADDRESS_LINE1_LENGTH = 5;

export type MerchantRegistrationPayload = {
  fullName: string;
  email: string;
  /** Backend onboarding only: no email available, generate a placeholder. */
  emailUnavailable?: boolean;
  password: string;
  mobile: string;
  /** Admin-only. Honored only when mobile is a landline or toll-free number. */
  markPhoneVerified?: boolean;
  businessName: string;
  displayName?: string;
  category: string;
  city: string;
  state: string;
  country: string;
  publicPhone: string;
  addressLine1: string;
  addressLine2?: string;
  selectedPlan?: string;
  billingCycle?: string;
  activateImmediately?: boolean;
  /** Optional profile enrichment from Google Business / AI. */
  about?: string;
  website?: string;
  mapsUrl?: string;
  facebookUrl?: string;
  instagramUrl?: string;
  youtubeUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  /** FinderB platform rating (unused by Google import). */
  rating?: number | null;
  /** Google Places / Business star rating — stored separately. */
  googleRating?: number | null;
  photos?: string[];
  timings?: unknown;
  /** Accepted payment methods shown on the listing. */
  paymentModes?: string[];
};

export type NormalizedMerchantRegistration = {
  fullName: string;
  email: string;
  emailUnavailable: boolean;
  password: string;
  mobile: string;
  markPhoneVerified: boolean;
  businessName: string;
  displayName: string;
  category: string;
  city: string;
  state: string;
  country: string;
  publicPhone: string;
  businessAddress: string;
  location: string;
  selectedPlan: string;
  billingCycle: string;
  activateImmediately: boolean;
  about: string | null;
  website: string | null;
  mapsUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  youtubeUrl: string | null;
  latitude: number | null;
  longitude: number | null;
  rating: number | null;
  googleRating: number | null;
  photos: string[];
  timings: unknown | null;
  paymentModes: string[] | null;
};

function combineBusinessAddress(line1: string, line2?: string | null): string {
  return [line1.trim(), line2?.trim() ?? ""].filter(Boolean).join(", ");
}

export function validateAndNormalizeMerchantRegistration(
  data: MerchantRegistrationPayload,
):
  | { ok: true; data: NormalizedMerchantRegistration }
  | { ok: false; error: string } {
  const fullName = data.fullName?.trim() ?? "";
  // Owner is optional — can be completed later on the merchant profile.
  if (fullName && fullName.length < MIN_NAME_LENGTH) {
    return {
      ok: false,
      error: "Owner full name must be at least 2 characters when provided.",
    };
  }

  const emailUnavailable = Boolean(data.emailUnavailable);
  const email = (data.email ?? "").trim().toLowerCase();
  // When no email is available, the server generates a placeholder instead.
  if (!emailUnavailable && (!email || !REGISTRATION_EMAIL_REGEX.test(email))) {
    return { ok: false, error: "Please enter a valid email address." };
  }

  const passwordError = validateRegistrationPassword(data.password ?? "");
  if (passwordError) return { ok: false, error: passwordError };

  const mobileError = indianMobileValidationError(data.mobile ?? "", {
    label: "phone number",
    allowLandline: true,
  });
  if (mobileError) return { ok: false, error: mobileError };

  const businessName = data.businessName?.trim() ?? "";
  if (!businessName || businessName.length < MIN_NAME_LENGTH) {
    return {
      ok: false,
      error: "Legal business name must be at least 2 characters.",
    };
  }
  if (businessName.length > 50) {
    return { ok: false, error: "Business name must be 50 characters or fewer." };
  }

  const displayNameRaw = data.displayName?.trim() ?? "";
  if (displayNameRaw && displayNameRaw.length < MIN_NAME_LENGTH) {
    return {
      ok: false,
      error: "Business display name must be at least 2 characters.",
    };
  }
  if (displayNameRaw.length > 50) {
    return { ok: false, error: "Display name must be 50 characters or fewer." };
  }
  const displayNameLanguage = mixedNameLanguageError(displayNameRaw);
  if (displayNameLanguage) return { ok: false, error: displayNameLanguage };

  const category = data.category?.trim() ?? "";
  if (!category)
    return { ok: false, error: "Please select a business category." };

  const addressLine1 = data.addressLine1?.trim() ?? "";
  if (!addressLine1 || addressLine1.length < MIN_ADDRESS_LINE1_LENGTH) {
    return {
      ok: false,
      error: `Address line 1 must be at least ${MIN_ADDRESS_LINE1_LENGTH} characters.`,
    };
  }

  const country = data.country?.trim() || "India";
  const state = data.state?.trim() ?? "";
  const city = data.city?.trim() ?? "";
  if (!state) return { ok: false, error: "Please select your state." };
  if (!city) return { ok: false, error: "Please select your city." };

  const publicPhoneError = indianMobileValidationError(data.publicPhone ?? "", {
    label: "display phone number",
    allowLandline: true,
  });
  if (publicPhoneError) return { ok: false, error: publicPhoneError };

  const selectedPlan = (data.selectedPlan || "free").trim().toLowerCase();
  const billingCycle = (data.billingCycle || "monthly").trim().toLowerCase();
  const allowedPlans = new Set(["free", "starter", "growth", "pro"]);

  const lat =
    typeof data.latitude === "number" && Number.isFinite(data.latitude)
      ? data.latitude
      : null;
  const lng =
    typeof data.longitude === "number" && Number.isFinite(data.longitude)
      ? data.longitude
      : null;
  const rating =
    typeof data.rating === "number" && Number.isFinite(data.rating)
      ? data.rating
      : null;
  const googleRating =
    typeof data.googleRating === "number" && Number.isFinite(data.googleRating)
      ? data.googleRating
      : null;
  const photos = Array.isArray(data.photos)
    ? data.photos
        .filter((u): u is string => typeof u === "string" && Boolean(u.trim()))
        .map((u) => u.trim())
        .slice(0, 5)
    : [];

  const paymentModesList = normalizePaymentModes(data.paymentModes);

  return {
    ok: true,
    data: {
      fullName,
      email: emailUnavailable ? "" : email,
      emailUnavailable,
      password: data.password,
      mobile: normalizeIndianPhoneForStorage(data.mobile),
      markPhoneVerified:
        Boolean(data.markPhoneVerified) &&
        isValidIndianLandlineDigits(normalizeIndianPhoneForStorage(data.mobile)),
      businessName,
      displayName: displayNameRaw || businessName,
      category,
      city,
      state,
      country,
      publicPhone: normalizeIndianPhoneForStorage(data.publicPhone),
      businessAddress: combineBusinessAddress(addressLine1, data.addressLine2),
      location: [city, state].filter(Boolean).join(", "),
      selectedPlan: allowedPlans.has(selectedPlan) ? selectedPlan : "free",
      billingCycle: billingCycle === "annual" ? "annual" : "monthly",
      activateImmediately: Boolean(data.activateImmediately),
      about: data.about?.trim() || null,
      website: data.website?.trim() || null,
      mapsUrl: data.mapsUrl?.trim() || null,
      facebookUrl: data.facebookUrl?.trim() || null,
      instagramUrl: data.instagramUrl?.trim() || null,
      youtubeUrl: data.youtubeUrl?.trim() || null,
      latitude: lat,
      longitude: lng,
      rating,
      googleRating,
      photos,
      timings: data.timings ?? null,
      paymentModes: paymentModesList.length ? paymentModesList : null,
    },
  };
}
