import type { Page, PermissionMap, PermissionResource, Principal } from "../types";

export const productionFeatures = {
  widgetBuilder: false,
  performanceGoals: false,
  sharedInbox: false,
  genericAnalytics: false,
  integrationMarketplace: false,
  standaloneIntelligence: false,
} as const;

/** Who is asking: the signed-in principal (or just the parts access is decided from). */
export type AccessSubject = Pick<Principal, "role"> & { permissions?: PermissionMap };

const allMvpPages: Page[] = [
  "dashboard",
  "participants",
  "roster",
  "people",
  "recruitment",
  "compliance",
  "finance",
  "reports",
  "settings",
  "integrations",
  "access",
];

/** Demo-workspace fallback only: the mock principal carries no permission map, so pages follow the built-in role. */
const rolePages: Record<string, Page[]> = {
  owner: allMvpPages,
  administrator: allMvpPages,
  hr_manager: ["dashboard", "people", "recruitment", "compliance", "reports", "settings"],
  roster_coordinator: ["dashboard", "participants", "roster", "people", "reports", "settings"],
  compliance_manager: ["dashboard", "participants", "people", "compliance", "reports", "settings"],
  finance_officer: ["dashboard", "participants", "finance", "reports", "integrations", "settings"],
  support_worker: ["dashboard", "roster", "settings"],
  auditor: ["dashboard", "participants", "people", "finance", "compliance", "reports", "settings"],
};

/** The permission a page needs in a live workspace. Pages not listed here are open to every signed-in person. */
const pagePermission: Partial<Record<Page, Array<[PermissionResource, string]>>> = {
  participants: [["participants", "read"]],
  roster: [["roster", "read"]],
  people: [["workforce", "read"]],
  recruitment: [["recruitment", "read"]],
  finance: [["finance", "read"]],
  compliance: [["compliance", "read"]],
  reports: [["reports", "read"]],
  analytics: [["reports", "read"]],
  integrations: [["integrations", "read"]],
  access: [["access", "read"]],
  shifts: [["roster", "perform"]],
  notes: [["shift_notes", "read"], ["shift_notes", "review"]],
  // Anyone who works shifts or looks after them can report an incident; compliance (and auditors) see them all.
  incidents: [["roster", "perform"], ["roster", "manage"], ["shift_notes", "review"], ["participants", "manage"], ["compliance", "read"], ["organisation", "admin"]],
  // Bots act across the roster and finance, so they are for people who administer the organisation.
  // Who lives where is part of a participant's record.
  homes: [["participants", "read"]],
  // A plan's money is part of the participant's record and of finance.
  budgets: [["participants", "read"], ["finance", "read"]],
  leads: [["leads", "read"]],
  bots: [["organisation", "admin"]],
  // Anyone who can delete something that goes to Trash can open it; the list shows only what they could delete.
  trash: [["recruitment", "manage"], ["participants", "manage"], ["organisation", "admin"]],
  audit: [["audit", "read"]],
};

/** Pages with a real (API-backed) screen. Others exist only in the demo workspace. */
const livePages = new Set<Page>(["dashboard", "bots", "inbox", "trash", "audit", "analytics", "participants", "roster", "people", "recruitment", "finance", "settings", "integrations", "access", "shifts", "notes", "incidents", "homes", "budgets", "documents", "leads"]);
/** Live-only screens: the demo workspace has no data behind them. */
const liveOnlyPages = new Set<Page>(["shifts", "notes", "bots", "trash", "audit","incidents", "homes", "budgets", "documents", "leads"]);

/** Whether the principal holds `resource.action`. Without a permission map (demo), owners and administrators hold everything. */
export function can(subject: AccessSubject | null | undefined, resource: PermissionResource, action: string) {
  if (!subject) return false;
  if (subject.permissions) return subject.permissions[resource]?.includes(action) ?? false;
  return subject.role === "owner" || subject.role === "administrator";
}

/** A worker who performs shifts but does not build the roster: they get "My shifts" instead of the manager's roster board. */
export function isFrontlineWorker(subject: AccessSubject | null | undefined) {
  return Boolean(subject?.permissions) && can(subject, "roster", "perform") && !can(subject, "roster", "manage");
}

export function canAccessPage(subject: AccessSubject | null | undefined, page: Page) {
  if (!subject) return false;
  // Everyone has notifications; what appears in them is already limited to what each person may see.
  if (page === "notifications") return true;
  const mock = import.meta.env.VITE_DATA_MODE === "mock";
  if (!mock && !livePages.has(page)) return false;
  if (!subject.permissions) {
    if (liveOnlyPages.has(page)) return false;
    return (rolePages[subject.role] ?? ["dashboard"]).includes(page);
  }
  if (mock && liveOnlyPages.has(page)) return false;
  // Workers read the roster only to see their own shifts; that lives on My shifts, not the manager board.
  if (page === "roster" && isFrontlineWorker(subject)) return false;
  const needs = pagePermission[page];
  // Email is each person's own mailbox, and the policy library is for everyone who works for the business.
  if (!needs) return page === "dashboard" || page === "settings" || ((page === "inbox" || page === "documents") && !mock);
  return needs.some(([resource, action]) => can(subject, resource, action));
}

/** Where a person lands after signing in, and where an inaccessible address falls back to. */
export function defaultPage(subject: AccessSubject | null | undefined): Page {
  return isFrontlineWorker(subject) && canAccessPage(subject, "shifts") ? "shifts" : "dashboard";
}

/** The role label people see: the custom or built-in role name, else the role key made readable. */
export function displayRoleName(principal: Pick<Principal, "role" | "roleName"> | null | undefined) {
  if (!principal) return "";
  return principal.roleName || principal.role.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());
}
