import { getBusinessProfilePath } from "./businessSlug";

export function getPublicSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_FINDERB_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return "https://finderb.com";
}

export const PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.finderb.app&pcampaignid=web_share";

/** Browser checkout. /business/payment opens the installed app, which cannot take payment. */
export function getMerchantWebPayUrl(businessId: string): string {
  const id = encodeURIComponent(String(businessId || "").trim());
  return `${getPublicSiteUrl()}/pay/${id}?checkout=1&billing=monthly`;
}

export function getBusinessLoginUrl(): string {
  return `${getPublicSiteUrl()}/business/login`;
}

export function getBusinessProfileUrl(business: {
  id: string;
  slug?: string | null;
  name?: string | null;
  businessName?: string | null;
  city?: string | null;
}): string {
  return `${getPublicSiteUrl()}${getBusinessProfilePath(business)}`;
}
