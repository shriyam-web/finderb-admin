/**
 * Sidebar tabs, in the order they appear in the console.
 * Add a new tab here. It shows up in the sidebar and, unless it is listed in
 * LOCKED_ADMIN_TABS, in the Tab access window. Do not grant locked tabs.
 */

export type AdminNavChild = { name: string; label: string };
export type AdminNavEntry =
  | string
  | { name: string; children: AdminNavChild[] };
export type AdminNavGroup = { label: string; items: AdminNavEntry[] };

export const ADMIN_NAV_GROUPS: AdminNavGroup[] = [
  {
    label: "Home",
    items: [
      "Dashboard",
      "Users",
      {
        name: "Merchants",
        children: [
          { name: "Business Onboarding", label: "Merchant Onboarding Form" },
          { name: "Quick Onboard", label: "Quick Onboard" },
        ],
      },
    ],
  },
  {
    label: "Requests",
    items: [
      "Merchant Support Login",
      "Leads",
      "Reviews",
      "Reported Businesses",
      "Change Requests",
      "Ownership Requests",
      "Ads Request",
      "Paid Positioning Requests",
    ],
  },
  { label: "Payments", items: ["Payments & Subscriptions", "Business Promotions"] },
  { label: "Jobs", items: ["FinderB Jobs", "Job Reports"] },
  {
    label: "Content",
    items: ["Categories", "Blogs", "YouTube Playlists", "Tourist Places"],
  },
  { label: "Broadcasts", items: ["Broadcasts", "Broadcast Email"] },
  { label: "Platform", items: ["Site Configurations", "Settings", "Manage Admins"] },
  { label: "Not live yet", items: ["News", "Movies", "FinderB E-commerce"] },
];

/** These stay closed for every account that is not the console owner. */
export const LOCKED_ADMIN_TABS = [
  "Manage Admins",
  "News",
  "FinderB E-commerce",
] as const;

const TAB_LABELS: Record<string, string> = {
  Broadcasts: "Broadcast Notification",
  Categories: "Category & Business Rankings",
};

export function isLockedAdminTab(name: string): boolean {
  return (LOCKED_ADMIN_TABS as readonly string[]).includes(name);
}

export function adminNavTabNames(
  groups: readonly AdminNavGroup[] = ADMIN_NAV_GROUPS,
): string[] {
  const names: string[] = [];
  for (const group of groups) {
    for (const entry of group.items) {
      if (typeof entry === "string") {
        names.push(entry);
        continue;
      }
      names.push(entry.name);
      for (const child of entry.children) names.push(child.name);
    }
  }
  return names;
}

/** Tabs a developer may grant. Locked tabs are never included. */
export function grantableAdminTabs(): string[] {
  return adminNavTabNames().filter((name) => !isLockedAdminTab(name));
}

export function adminTabLabel(name: string): string {
  return TAB_LABELS[name] || name;
}
