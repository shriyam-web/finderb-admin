/**
 * Node test runner for admin tab access (no vitest dependency).
 * Run: npx tsx src/lib/adminTabAccess.test.ts
 */
import assert from "node:assert/strict";
import {
  canAccessTab,
  canEditTab,
  canManageAdmins,
  checkAssignedTabAccess,
  isConsoleLoginUnlocked,
  isPremiumConsoleRole,
  normalizeAccessFields,
  resolveTabAccess,
  sanitizeTabModes,
  allowedTabsFromModes,
  modesFromAllowedTabs,
  effectiveTabModes,
  draftGrantableModes,
  onlyGrantableModes,
  type AdminAccessSession,
} from "./adminTabAccess";
import { grantableAdminTabs, isLockedAdminTab } from "./adminTabCatalog";
import {
  clampLockoutSeconds,
  formatLockModalBody,
  DEFAULT_LOCKOUT_SECONDS,
} from "./lockModal";

const ALL_TABS = [
  "Dashboard",
  "Users",
  "Merchants",
  "Merchant Support Login",
  "Business Onboarding",
  "Quick Onboard",
  "Leads",
  "Categories",
  "Movies",
  "Tourist Places",
  "Payments & Subscriptions",
  "Broadcasts",
  "Broadcast Email",
  "Blogs",
  "YouTube Playlists",
  "FinderB Jobs",
  "Settings",
  "Site Configurations",
  "Reviews",
  "Change Requests",
  "Ownership Requests",
  "Ads Request",
  "Paid Positioning Requests",
  "Job Reports",
  "News",
  "FinderB E-commerce",
  "Manage Admins",
] as const;

const COMING_SOON = new Set(["News", "FinderB E-commerce"]);

function accessible(session: Parameters<typeof canAccessTab>[0]) {
  return ALL_TABS.filter((t) => canAccessTab(session, t));
}

function menuFor(session: AdminAccessSession) {
  const unrestrictedController =
    session.role === "controller" &&
    (session.allowed_tab_modes == null);
  return ALL_TABS.filter((name) => {
    if (session.role === "developer") return true;
    if (unrestrictedController) {
      return (
        name !== "Manage Admins" &&
        name !== "Merchant Support Login" &&
        name !== "Reviews" &&
        name !== "Change Requests" &&
        name !== "Ownership Requests" &&
        name !== "Job Reports" &&
        name !== "Site Configurations" &&
        name !== "Paid Positioning Requests" &&
        name !== "Reported Businesses"
      );
    }
    if (session.role === "controller") {
      if (name === "Manage Admins") return false;
      return canAccessTab(session, name);
    }
    if (name === "Manage Admins" || COMING_SOON.has(name)) return false;
    return canAccessTab(session, name);
  });
}

// Developer owns every tab, including Manage Admins.
assert.equal(resolveTabAccess({ role: "developer" }, "Manage Admins"), "edit");
assert.equal(resolveTabAccess({ role: "developer" }, "News"), "edit");
assert.equal(resolveTabAccess({ role: "developer" }, "Blogs"), "edit");
assert.equal(canManageAdmins("developer"), true);
assert.equal(menuFor({ role: "developer" }).includes("Manage Admins"), true);

// Controller with no saved list keeps the operational console.
assert.equal(resolveTabAccess({ role: "controller" }, "Manage Admins"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Merchant Support Login"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "News"), "edit");
assert.equal(resolveTabAccess({ role: "controller" }, "Blogs"), "edit");
assert.equal(resolveTabAccess({ role: "controller" }, "Dashboard"), "edit");
assert.equal(canManageAdmins("controller"), false);
assert.equal(menuFor({ role: "controller" }).includes("Manage Admins"), false);
assert.equal(menuFor({ role: "controller" }).includes("Blogs"), true);
assert.equal(menuFor({ role: "controller" }).includes("Ads Request"), true);
assert.equal(menuFor({ role: "controller" }).includes("Reviews"), false);
assert.equal(menuFor({ role: "controller" }).includes("Paid Positioning Requests"), false);
assert.equal(menuFor({ role: "developer" }).includes("Paid Positioning Requests"), true);
assert.equal(resolveTabAccess({ role: "controller" }, "Paid Positioning Requests"), "none");
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Paid Positioning Requests": "edit" } },
    "Paid Positioning Requests",
  ),
  "edit",
);
assert.equal(
  resolveTabAccess(
    { role: "controller", allowed_tab_modes: { Blogs: "read" } },
    "Blogs",
  ),
  "read",
);
assert.equal(
  resolveTabAccess(
    { role: "controller", allowed_tab_modes: { Blogs: "read" } },
    "Merchants",
  ),
  "none",
);
assert.deepEqual(
  menuFor({ role: "controller", allowed_tab_modes: { Blogs: "read" } }),
  ["Blogs"],
);
assert.equal(resolveTabAccess({ role: "controller" }, "Reviews"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Reported Businesses"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Change Requests"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Ownership Requests"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Job Reports"), "none");
assert.equal(resolveTabAccess({ role: "controller" }, "Site Configurations"), "none");
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Payments & Subscriptions": "edit" } },
    "Business Promotions",
  ),
  "none",
);
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Payments & Subscriptions": "edit" } },
    "Ads Request",
  ),
  "none",
);
assert.equal(
  resolveTabAccess(
    { role: "controller", allowed_tab_modes: { "Business Promotions": "edit" } },
    "Ads Request",
  ),
  "none",
);
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Ads Request": "read" } },
    "Ads Request",
  ),
  "read",
);
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Business Promotions": "edit" } },
    "Payments & Subscriptions",
  ),
  "none",
);
assert.equal(resolveTabAccess({ role: "developer" }, "Site Configurations"), "edit");
assert.equal(resolveTabAccess({ role: "controller" }, "Site Configurations"), "none");
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Site Configurations": "edit" } },
    "Site Configurations",
  ),
  "edit",
);
assert.equal(
  resolveTabAccess(
    { role: "admin", allowed_tab_modes: { "Ownership Requests": "edit" } },
    "Ownership Requests",
  ),
  "edit",
);
assert.equal(
  resolveTabAccess(
    { role: "controller", allowed_tab_modes: { Reviews: "edit" } },
    "Reviews",
  ),
  "edit",
);
assert.equal(resolveTabAccess({ role: "developer" }, "Reviews"), "edit");
assert.equal(isPremiumConsoleRole("developer"), true);
assert.equal(isPremiumConsoleRole("controller"), false);
assert.equal(isPremiumConsoleRole("super_admin"), false);

// A partial grant never opens the rest of the console.
for (const role of ["admin", "super_admin"] as const) {
  const session = {
    role,
    allowed_tab_modes: { Merchants: "edit", Blogs: "read" } as const,
  };
  assert.deepEqual(accessible(session).sort(), ["Blogs", "Merchants"]);
}
{
  const session = {
    role: "controller" as const,
    allowed_tab_modes: { Merchants: "edit", Blogs: "read" } as const,
  };
  assert.deepEqual(accessible(session).sort(), ["Blogs", "Merchants"]);
}

// Exactly 2 granted tabs — nothing else
{
  const session = {
    role: "admin",
    allowed_tabs: ["Merchants", "Blogs"],
    allowed_tab_modes: { Merchants: "read", Blogs: "edit" } as const,
  };
  assert.deepEqual(accessible(session).sort(), ["Blogs", "Merchants"]);
  assert.equal(canEditTab(session, "Blogs"), true);
  assert.equal(canEditTab(session, "Merchants"), false);
  assert.equal(canAccessTab(session, "Dashboard"), false);
  assert.equal(canAccessTab(session, "Users"), false);
  assert.equal(canAccessTab(session, "Quick Onboard"), false);
  assert.equal(canAccessTab(session, "Business Onboarding"), false);
  assert.equal(canAccessTab(session, "News"), false);
  assert.equal(canAccessTab(session, "Manage Admins"), false);
}

// Empty modes object + fat legacy tabs must DENY (modes column is authoritative)
{
  const session = {
    role: "super_admin",
    allowed_tabs: [
      "Dashboard",
      "Users",
      "Merchants",
      "Leads",
      "Movies",
      "Categories",
      "Tourist Places",
      "Broadcasts",
      "News",
      "Blogs",
      "FinderB Jobs",
      "Settings",
      "Business Onboarding",
      "YouTube Playlists",
      "Quick Onboard",
    ],
    allowed_tab_modes: {},
  };
  assert.deepEqual(accessible(session), []);
}

// null modes + legacy tabs still works for pre-migration accounts
{
  const session = {
    role: "super_admin",
    allowed_tabs: ["Merchants", "Blogs"],
    allowed_tab_modes: null,
  };
  assert.deepEqual(accessible(session).sort(), ["Blogs", "Merchants"]);
}

// Modes win over fat allowed_tabs — the original bug case
{
  const session = {
    role: "admin",
    allowed_tabs: [
      "Dashboard",
      "Users",
      "Merchants",
      "Leads",
      "Movies",
      "Categories",
      "Blogs",
      "Settings",
    ],
    allowed_tab_modes: { Merchants: "read", Blogs: "read" } as const,
  };
  assert.deepEqual(accessible(session).sort(), ["Blogs", "Merchants"]);
}

// Menu filter + normalize: fat tabs in DB but only 2 modes
{
  const raw = {
    role: "admin",
    allowed_tabs: [...ALL_TABS.filter((n) => n !== "Manage Admins")],
    allowed_tab_modes: { Merchants: "edit", Blogs: "read" },
  };
  const access = normalizeAccessFields(raw.allowed_tabs, raw.allowed_tab_modes);
  const session = { role: raw.role, ...access };
  assert.deepEqual(menuFor(session).sort(), ["Blogs", "Merchants"]);
  assert.deepEqual(access.allowed_tabs.sort(), ["Blogs", "Merchants"]);
}

// Business Onboarding must NOT auto-grant Quick Onboard
{
  const session = {
    role: "admin",
    allowed_tabs: ["Business Onboarding"],
    allowed_tab_modes: { "Business Onboarding": "edit" } as const,
  };
  assert.equal(canAccessTab(session, "Business Onboarding"), true);
  assert.equal(canAccessTab(session, "Quick Onboard"), false);
  assert.equal(canAccessTab(session, "Merchants"), false);
}

// Merchants alone does not open onboarding tabs
{
  const session = {
    role: "admin",
    allowed_tabs: ["Merchants"],
    allowed_tab_modes: { Merchants: "edit" } as const,
  };
  assert.deepEqual(accessible(session), ["Merchants"]);
}

// Zero grants → locked
{
  const session = {
    role: "admin",
    allowed_tabs: [] as string[],
    allowed_tab_modes: {},
  };
  assert.deepEqual(accessible(session), []);
}

// normalizeAccessFields keeps tabs synced with modes
{
  const saved = normalizeAccessFields(
    ["Dashboard", "Users", "Merchants", "Blogs", "News"],
    { Merchants: "read", Blogs: "edit", Users: "none" },
  );
  assert.deepEqual(saved.allowed_tabs.sort(), ["Blogs", "Merchants"]);
  assert.deepEqual(saved.allowed_tab_modes, {
    Merchants: "read",
    Blogs: "edit",
  });
}

// sanitize drops none / junk
assert.deepEqual(
  sanitizeTabModes({ A: "edit", B: "none", C: "nope", D: "read" }),
  { A: "edit", D: "read" },
);

// Merchant Registration alias
assert.equal(
  resolveTabAccess(
    {
      role: "admin",
      allowed_tab_modes: { "Merchant Registration": "read" },
    },
    "Business Onboarding",
  ),
  "read",
);

assert.deepEqual(
  allowedTabsFromModes({ X: "edit", Y: "read", Z: "none" as never }),
  ["X", "Y"],
);

assert.deepEqual(modesFromAllowedTabs(["News", "Merchants"]), {
  Merchants: "edit",
});

assert.deepEqual(
  Object.keys(
    effectiveTabModes({
      allowed_tabs: ["Users"],
      allowed_tab_modes: null,
    }),
  ),
  ["Users"],
);

// Read vs edit: view allowed, mutate denied
{
  const session = {
    role: "admin",
    allowed_tabs: ["Blogs", "Merchants", "Broadcasts", "Settings"],
    allowed_tab_modes: {
      Blogs: "read",
      Merchants: "read",
      Broadcasts: "read",
      Settings: "edit",
    } as const,
  };
  assert.equal(canAccessTab(session, "Blogs"), true);
  assert.equal(canEditTab(session, "Blogs"), false);
  assert.equal(canAccessTab(session, "Merchants"), true);
  assert.equal(canEditTab(session, "Merchants"), false);
  assert.equal(canEditTab(session, "Broadcasts"), false);
  assert.equal(canAccessTab(session, "Broadcast Email"), false);
  assert.equal(canEditTab(session, "Settings"), true);
  assert.equal(canAccessTab(session, "Users"), false);
}

// Edit grant allows both access + edit
{
  const session = {
    role: "super_admin",
    allowed_tab_modes: { Categories: "edit", Movies: "read" } as const,
  };
  assert.equal(canAccessTab(session, "Categories"), true);
  assert.equal(canEditTab(session, "Categories"), true);
  assert.equal(canAccessTab(session, "Movies"), true);
  assert.equal(canEditTab(session, "Movies"), false);
}

assert.equal(isConsoleLoginUnlocked("developer", false), true);
assert.equal(isConsoleLoginUnlocked("developer", null), true);
assert.equal(isConsoleLoginUnlocked("super_admin", false), false);
assert.equal(isConsoleLoginUnlocked("super_admin", true), true);
assert.equal(isConsoleLoginUnlocked("admin", undefined), false);
assert.equal(isConsoleLoginUnlocked("controller", false), false);

assert.equal(DEFAULT_LOCKOUT_SECONDS, 60);
assert.equal(clampLockoutSeconds(60), 60);
assert.equal(clampLockoutSeconds(5), 10);
assert.equal(
  formatLockModalBody("You'll be auto logged out in {countdown}.", 60),
  "You'll be auto logged out in 60 seconds.",
);

{
  const names = ["Dashboard", "Merchants", "Reviews", "News", "Manage Admins", "FinderB E-commerce"];
  const matched = checkAssignedTabAccess({
    role: "admin",
    modes: { Merchants: "edit", Reviews: "read" },
    sidebarTabs: names,
  });
  assert.equal(matched.ok, true);
  assert.deepEqual(
    matched.visible.map((item) => `${item.tab}:${item.mode}`),
    ["Merchants:edit", "Reviews:read"],
  );
  const limited = checkAssignedTabAccess({
    role: "controller",
    modes: { Reviews: "read" },
    sidebarTabs: names,
  });
  assert.equal(limited.ok, true);
  assert.deepEqual(limited.visible.map((item) => item.tab), ["Reviews"]);
  const developer = checkAssignedTabAccess({
    role: "developer",
    modes: { Merchants: "edit" },
    sidebarTabs: names,
  });
  assert.equal(developer.ok, false);
  assert.equal(developer.developerSeesEverything, true);
  assert.ok(developer.visibleButNotAssigned.includes("News"));
}

assert.equal(grantableAdminTabs().includes("Paid Positioning Requests"), true);
assert.equal(grantableAdminTabs().includes("Manage Admins"), false);
assert.equal(grantableAdminTabs().includes("News"), false);
assert.equal(grantableAdminTabs().includes("FinderB E-commerce"), false);
assert.equal(isLockedAdminTab("Manage Admins"), true);
for (const tab of [
  "Merchant Support Login",
  "Reviews",
  "Reported Businesses",
  "Change Requests",
  "Ownership Requests",
  "Job Reports",
  "Site Configurations",
  "Paid Positioning Requests",
]) {
  assert.equal(grantableAdminTabs().includes(tab), true, tab);
}

const openController = draftGrantableModes({
  role: "controller",
  allowed_tabs: null,
  allowed_tab_modes: null,
});
assert.equal(openController.Dashboard, "edit");
assert.equal(openController["Paid Positioning Requests"], undefined);
assert.equal(openController.Reviews, undefined);
assert.equal(openController["Manage Admins"], undefined);
assert.equal(
  draftGrantableModes({ role: "developer", allowed_tabs: null, allowed_tab_modes: null })[
    "Paid Positioning Requests"
  ],
  "edit",
);
assert.deepEqual(
  onlyGrantableModes({
    "Manage Admins": "edit",
    News: "edit",
    "Paid Positioning Requests": "read",
    Blogs: "edit",
  }),
  { "Paid Positioning Requests": "read", Blogs: "edit" },
);

console.log("adminTabAccess tests: all passed");
