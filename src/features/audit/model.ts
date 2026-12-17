import type { AuditEntry } from "../../liveApi";

const sentence = (value: string) => value.replace(/[._-]+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/\s+/g, " ").trim().toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());

/** What each kind of record is called on screen. Anything else is made readable from its name. */
const entityLabels: Record<string, string> = {
  user: "Person", organisation: "Business", participant: "Participant", employee: "Team member", candidate: "Job applicant", job: "Job",
  shift: "Shift", shift_note: "Shift note", shift_claim: "Shift claim", incident: "Incident", controlled_document: "Policy", document: "Policy",
  home: "Home", lead: "Lead", lead_source: "Lead source", invitation: "Invitation", role: "Role", access_code: "Link code", trash_item: "Trash",
  integration_connection: "Connected app", integration: "Connected app", mailbox: "Mailbox", bot: "Bot", schedule: "Repeating shift", task: "Task",
  appointment: "Appointment", audit_log: "Audit log", plan_budget: "Plan budget", credential: "Credential", announcement: "Announcement",
};
export const entityLabel = (type: string) => entityLabels[type] ?? sentence(type.replace(/^(finance|dashboard)_/, ""));

/** The area an action belongs to, for grouping the action filter. */
const areaLabels: Record<string, string> = {
  session: "Sign-ins", "mobile.session": "Sign-ins", password: "Sign-ins", security: "Sign-ins", sign_in: "Sign-ins",
  member: "Team & access", role: "Team & access", invitation: "Team & access", business_link: "Team & access", worker_link: "Team & access",
  billing: "Plan & billing", ai_credits: "Plan & billing", integration: "Connected apps", audit: "Audit log", trash: "Trash",
};
export function actionArea(action: string) {
  const prefix = action.startsWith("mobile.session") ? "mobile.session" : action.split(".")[0]!;
  return areaLabels[prefix] ?? entityLabel(prefix);
}
export const actionLabel = (action: string) => sentence(action.replace(/^mobile\.session\./, "phone app sign-in ").replace(/^integration\.([^.]+)\./, "$1 "));

/** "status", "startsAt" → "Status", "Starts at". */
export const fieldLabel = (field: string) => sentence(field);
const shown = (value: unknown) => (value === null || value === undefined || value === "" ? "–" : typeof value === "boolean" ? (value ? "Yes" : "No") : Array.isArray(value) ? value.join(", ") || "–" : String(value));

export interface ChangeRow { field: string; before?: string; after?: string }
/** One row per changed field. Values appear only when the log kept them (plain facts such as a status or a role). */
export function changeRows(entry: Pick<AuditEntry, "changes">): ChangeRow[] {
  const changes = entry.changes;
  if (!changes) return [];
  const fields = changes.fields?.length ? changes.fields : [...new Set([...Object.keys(changes.before ?? {}), ...Object.keys(changes.after ?? {})])];
  return fields.map((field) => ({
    field: fieldLabel(field),
    ...(changes.before && field in changes.before ? { before: shown(changes.before[field]) } : {}),
    ...(changes.after && field in changes.after ? { after: shown(changes.after[field]) } : {}),
  }));
}

/** Extra facts kept with an entry, as label and value, leaving out what the page already shows. */
export function detailRows(entry: Pick<AuditEntry, "metadata">): Array<{ label: string; value: string }> {
  const skip = new Set(["route", "method", "status", "fields"]);
  return Object.entries(entry.metadata ?? {}).filter(([key, value]) => !skip.has(key) && value !== null && value !== undefined && value !== "")
    .map(([key, value]) => ({ label: fieldLabel(key), value: typeof value === "object" && !Array.isArray(value) ? Object.entries(value as Record<string, unknown>).map(([name, inner]) => `${fieldLabel(name)}: ${shown(inner)}`).join(" · ") || "–" : shown(value) }));
}

/** "Chrome on macOS", "VivaWorkbench app on iPhone" — enough to tell devices apart without the raw header. */
export function deviceLabel(userAgent?: string) {
  if (!userAgent) return undefined;
  const os = /iPhone|iPad/.test(userAgent) ? (/iPad/.test(userAgent) ? "iPad" : "iPhone") : /Android/.test(userAgent) ? "Android" : /Mac OS X|Macintosh/.test(userAgent) ? "macOS" : /Windows/.test(userAgent) ? "Windows" : /Linux/.test(userAgent) ? "Linux" : undefined;
  if (/Expo|okhttp|CFNetwork|Dalvik|VivaWorkbench/i.test(userAgent) && !/Mozilla/.test(userAgent)) return `VivaWorkbench app${os ? ` on ${os}` : ""}`;
  const browser = /Edg\//.test(userAgent) ? "Edge" : /Firefox\//.test(userAgent) ? "Firefox" : /Chrome\//.test(userAgent) ? "Chrome" : /Safari\//.test(userAgent) ? "Safari" : undefined;
  if (!browser) return userAgent.slice(0, 60);
  return `${browser}${os ? ` on ${os}` : ""}`;
}

export const periods = [
  { id: "today", label: "Today", days: 0 },
  { id: "7d", label: "7 days", days: 7 },
  { id: "30d", label: "30 days", days: 30 },
  { id: "90d", label: "90 days", days: 90 },
  { id: "all", label: "All time", days: undefined },
] as const;
export type PeriodId = typeof periods[number]["id"];
/** The start of a period as an ISO time, from local midnight (so "Today" means the viewer's today). */
export function periodStart(id: PeriodId, now = new Date()): string | undefined {
  const period = periods.find((entry) => entry.id === id);
  if (!period || period.days === undefined) return undefined;
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - period.days);
  return start.toISOString();
}

/** Failed and stopped sign-ins: the entries an auditor looks at first. */
export const isWarning = (action: string) => /^(session\.(failed|code_failed|code_locked)|sign_in\.merge_refused)$/.test(action);
