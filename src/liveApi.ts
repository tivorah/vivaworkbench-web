import type { DashboardInsights, DashboardLayoutItem, AppointmentInput, PlannerAppointment, PlannerTask, TaskInput, WorkerCredential, CredentialKind, AccessCatalogue, AccessMember, CreatedInvitation, CustomRole, InvitationPreview, Paged, PendingInvitation, PermissionMap, Role, ShiftNote, ShiftNoteSource, ShiftNoteStatus, Wellbeing, AgreementStatus, Candidate, CandidateStage, DashboardData, DocumentCategory, FinanceSnapshot, Job, NoteCategory, NotificationFeed, Participant, ParticipantContact, ParticipantDocument, ParticipantNote, ParticipantPlan, ParticipantRecord, PlanManagement, Principal, ServiceAgreement, Shift, Worker, XeroConnection, ApplySettings, CandidateDocument } from "./types";

import type { Onboarding, OnboardingAction } from "./features/onboarding/model";

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public fields?: Record<string, string[]>) { super(message); }
}

export interface TwoStepChallenge { challengeId: string; email: string; expiresAt: string; resendAfter: number }
export interface SecuritySettings { available: boolean; emailReady: boolean; emailCode: boolean; organisationRequires: boolean; requiredByAnotherBusiness: boolean; canRequireForOrganisation: boolean }
export const isTwoStep = (value: unknown): value is { twoStep: TwoStepChallenge } => Boolean(value && typeof value === "object" && "twoStep" in value);

export const apiBaseUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, "") ?? "";

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  // Only declare a JSON body when one is sent: the API rejects "application/json" with an empty body (sign out, sync, disconnect…).
  // Public endpoints are open to any website and never see the session cookie; everything else is sent with it.
  const response = await fetch(`${apiBaseUrl}${url}`, { ...options, credentials: url.startsWith("/v1/public/") ? "omit" : "include", headers: { ...(options?.body ? { "content-type": "application/json" } : {}), ...options?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({ error: { code: "REQUEST_FAILED", message: `Request failed with status ${response.status}` } }));
    // The plan doesn't include this (or the trial has ended): the workspace shows a way to the Billing settings.
    if (response.status === 402) window.dispatchEvent(new CustomEvent("provider-plan-needed", { detail: { code: body.error?.code, message: body.error?.message, needs: body.error?.needs } }));
    throw new ApiError(response.status, body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "Something went wrong", body.error?.fields);
  }
  return response.status === 204 ? (undefined as T) : response.json() as Promise<T>;
}

/** Partial shift update. `employeeId: null` unassigns the worker; start and end must be sent together. */
export type AssistantStreamEvent =
  | { type: "step"; text: string }
  | { type: "text"; delta: string }
  | { type: "restart" }
  | { type: "proposal"; proposal: AssistantProposal }
  | { type: "done"; reply: string; proposals: AssistantProposal[] }
  | { type: "error"; code: string; message: string };
export interface AssistantTurn { role: "user" | "assistant"; content: string }
export type AssistantProposal =
  | { id: string; kind: "assign_worker"; shiftId: string; employeeId: string; title: string; detail: string; reason: string }
  | { id: string; kind: "publish_shift"; shiftId: string; title: string; detail: string; reason: string }
  | { id: string; kind: "create_shift"; participantId: string; employeeId?: string; startsAt: string; endsAt: string; location: string; notes: string; title: string; detail: string; reason: string };
export interface PublicQuestion { id: string; prompt: string; kind: "yes_no" | "text"; required: boolean }
export interface PublicJob { id: string; title: string; location: string; employmentType: string; description: string; postedAt: string; apply?: ApplySettings; questions?: PublicQuestion[] }
// ── Recruitment scoring ──
export interface JobCriterion { id: string; label: string; kind: "must" | "nice" }
export interface JobQuestion { id: string; prompt: string; kind: "yes_no" | "text"; required: boolean; knockout?: "yes" | "no"; criterionId?: string }
export interface JobScreening { criteria: JobCriterion[]; questions: JobQuestion[]; version: string; updatedAt?: string; aiAvailable: boolean }
export type Verdict = "met" | "partly" | "not_met" | "unknown";
export type Recommendation = "strong" | "possible" | "unlikely" | "not_enough_information";
export interface CandidateAssessment {
  candidateId: string; jobId?: string; score: number; recommendation: Recommendation; summary: string; highlights: string[]; concerns: string[]; interviewQuestions: string[];
  findings: Array<{ criterionId: string; label: string; kind: "must" | "nice"; verdict: Verdict; evidence: string }>; source: "ai" | "rules"; model?: string; criteriaVersion: string; assessedAt: string;
}
export interface CandidateAssessmentView { assessment?: CandidateAssessment; stale: boolean; hasCriteria: boolean; aiAvailable: boolean; answers: Array<{ questionId: string; prompt: string; kind: "yes_no" | "text"; knockout?: "yes" | "no"; answer: string }> }
export interface JobAnalysis {
  job: { id: string; title: string; location: string; employmentType: string; status: string; createdAt: string };
  daysOpen: number;
  totals: { applicants: number; active: number; hired: number; archived: number; lastSevenDays: number };
  funnel: Array<{ stage: string; count: number }>;
  daily: Array<{ date: string; count: number }>;
  sources: Array<{ source: string; count: number; hired: number; averageScore?: number }>;
  scores: { assessed: number; unassessed: number; stale: number; average?: number; buckets: Array<{ from: number; to: number; count: number }>; recommendations: { strong: number; possible: number; unlikely: number; notEnoughInformation: number } };
  criteria: Array<{ id: string; label: string; kind: "must" | "nice"; met: number; partly: number; notMet: number; unknown: number }>;
  ranked: Array<{ candidateId: string; name: string; stage: string; source: string; appliedAt: string; score: number; recommendation: Recommendation; summary: string; stale: boolean; met: number; total: number }>;
  hasCriteria: boolean; aiAvailable: boolean;
}
export interface ShiftOffer { id: string; shiftId: string; employeeId: string; workerName: string; status: "pending" | "accepted" | "declined" | "withdrawn" | "expired"; message: string; createdAt: string; expiresAt: string; participantName: string; startsAt: string; endsAt: string; location: string }
// ── Finance ──────────────────────────────────────────────────────────────────
export type PayerType = "plan_managed" | "self_managed" | "ndia_managed";
export interface FinanceSettings { invoicePrefix: string; nextInvoiceNumber: number; paymentTermsDays: number; gstRegistered: boolean; businessName: string; abn: string; paymentDetails: string; payrollMode: "built_in" | "external"; payrollProvider: string }
export interface SupportRate { id: string; code: string; name: string; unit: "hour" | "each" | "km"; rate: number; gstFree: boolean; active: boolean }
export interface BillingRow { participantId: string; participantName: string; status: string; payerType: PayerType; payerName: string; payerEmail: string; defaultRateId?: string; problem?: string }
export interface UnbilledGroup { participantId: string; participantName: string; payerType: PayerType; payerName: string; rateName?: string; shifts: number; hours: number; amount: number; problem?: string; claims: number; claimAmount: number; claimsHeld?: string;
  /** The participant's plan, when this invoice would go to a plan that is over its budget or running out. */
  budget?: { status: "over" | "at_risk"; label: string; remaining: number; runOutOn?: string } }
export interface InvoiceSummary { id: string; reference: string; participantName: string; payerName: string; payerType: string; periodStart: string; periodEnd: string; subtotal: number; tax: number; total: number; status: string; dueDate?: string; paidAt?: string; createdAt: string; lineCount: number; overdue: boolean }
export interface InvoiceDetail extends InvoiceSummary { payerEmail: string; lines: { id: string; code: string; description: string; serviceDate: string; quantity: number; unitAmount: number; lineTotal: number }[]; issuer: { name: string; abn: string; paymentDetails: string } }
export interface TimesheetRow { shiftId: string; employeeId: string; employeeName: string; participantName: string; date: string; startsAt: string; endsAt: string; hours: number; clocked: boolean; status: "pending" | "approved"; inPayRun: boolean; claims: Claim[] }
export interface PayRate { employeeId: string; employeeName: string; jobTitle: string; status: string; hourlyRate: number; classification: string }
export interface PayRun { id: string; periodStart: string; periodEnd: string; paymentDate: string; status: string; people: number; hours: number; gross: number; reimbursements: number }
export interface PayRunDetail extends PayRun { lines: { employeeName: string; classification: string; hours: number; gross: number; reimbursements: number; travelMinutes: number; km: number; expenses: number; status: string }[] }

// ── Travel and expenses ──────────────────────────────────────────────────────
export type ClaimKind = "participant_km" | "travel_km" | "travel_time" | "expense";
export type ExpenseCategory = "parking" | "tolls" | "activity" | "meal" | "public_transport" | "other";
export type ClaimStatus = "pending" | "approved" | "rejected";
export interface Claim {
  id: string; shiftId: string; employeeId?: string; kind: ClaimKind; quantity: number; amount: number; category?: ExpenseCategory; note: string; billable: boolean;
  status: ClaimStatus; reason?: string; autoApproved: boolean; decidedBy?: string; decidedAt?: string; hasReceipt: boolean; receiptName?: string; needsReceipt: boolean;
  invoiced: boolean; paid: boolean; createdAt: string; date: string; employeeName?: string; participantName?: string;
}
export interface ClaimInput { kind: ClaimKind; quantity?: number; amount?: number; category?: ExpenseCategory; note?: string }
export interface ClaimSettings {
  kmReimbursementRate: number | null; claimBetweenTravel: boolean;
  participantKmRateId: string | null; travelKmRateId: string | null; travelTimeRateId: string | null; expenseRateId: string | null;
  expenseCategories: Record<ExpenseCategory, { on: boolean; bill: boolean }>; receiptRequiredOver: number; autoApproveLimit: number;
  categoryLabels: Record<ExpenseCategory, string>;
}
export interface ClaimOptions { betweenTravel: boolean; kmRateSet: boolean; kmRate: number | null; receiptRequiredOver: number; categories: Array<{ id: ExpenseCategory; label: string }> }
export const expenseCategoryLabel: Record<ExpenseCategory, string> = { parking: "Parking", tolls: "Tolls", activity: "Activity entry or cost", meal: "Meal with the participant", public_transport: "Public transport", other: "Other" };
/** "18 km with the participant", "25 min travel", or "Parking · $12.50". */
export const claimText = (claim: Pick<Claim, "kind" | "quantity" | "amount" | "category">) =>
  claim.kind === "expense" ? `${claim.category ? expenseCategoryLabel[claim.category] : "Expense"} · ${new Intl.NumberFormat("en-AU", { style: "currency", currency: "AUD" }).format(claim.amount)}`
    : claim.kind === "travel_time" ? `${Math.round(claim.quantity)} min travelling between shifts` : `${claim.quantity} km ${claim.kind === "participant_km" ? "with the participant" : "between shifts"}`;
/** Travel and expenses on a shift: workers on their own shifts, coordinators on any, finance to approve. */
export const claimsApi = {
  options: () => request<{ data: ClaimOptions }>("/v1/claims/options").then((result) => result.data),
  forShift: (shiftId: string) => request<{ data: Claim[] }>(`/v1/shifts/${encodeURIComponent(shiftId)}/claims`).then((result) => result.data),
  add: (shiftId: string, claims: ClaimInput[]) => request<{ data: Claim[] }>(`/v1/shifts/${encodeURIComponent(shiftId)}/claims`, { method: "POST", body: JSON.stringify({ claims }) }).then((result) => result.data),
  update: (id: string, input: Partial<Omit<ClaimInput, "kind">> & { billable?: boolean }) => request<{ data: Claim }>(`/v1/claims/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  remove: (id: string) => request<{ data: { removed: boolean } }>(`/v1/claims/${encodeURIComponent(id)}`, { method: "DELETE" }).then((result) => result.data),
  receipt: (id: string, file: File) => { const form = new FormData(); form.append("file", file); return sendForm<{ data: Claim }>(`/v1/claims/${encodeURIComponent(id)}/receipt`, "PUT", form).then((result) => result.data); },
  receiptUrl: (id: string) => `${apiBaseUrl}/v1/claims/${encodeURIComponent(id)}/receipt`,
  list: (filter: { status?: ClaimStatus; from?: string; to?: string } = {}) => request<{ data: Claim[] }>(`/v1/finance/claims?${new URLSearchParams(Object.entries(filter).filter(([, value]) => value) as [string, string][]).toString()}`).then((result) => result.data),
  decide: (claimIds: string[], decision: "approve" | "reject" | "reopen", reason?: string) => request<{ data: { changed: number; told: number } }>("/v1/finance/claims/decision", { method: "POST", body: JSON.stringify({ claimIds, decision, ...(reason ? { reason } : {}) }) }).then((result) => result.data),
  settings: () => request<{ data: ClaimSettings }>("/v1/finance/claim-settings").then((result) => result.data),
  saveSettings: (input: Partial<Omit<ClaimSettings, "categoryLabels">>) => request<{ data: ClaimSettings }>("/v1/finance/claim-settings", { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
};
const data = <T,>(promise: Promise<{ data: T }>) => promise.then((result) => result.data);
/** Everything the Accounting and payroll screens do on real data. */
export const financeApi = {
  settings: () => data(request<{ data: FinanceSettings }>("/v1/finance/settings")),
  saveSettings: (input: Partial<Omit<FinanceSettings, "nextInvoiceNumber">>) => data(request<{ data: FinanceSettings }>("/v1/finance/settings", { method: "PATCH", body: JSON.stringify(input) })),
  rates: () => data(request<{ data: SupportRate[] }>("/v1/finance/rates")),
  saveRate: (input: Omit<SupportRate, "id"> & { id?: string }) => data(request<{ data: SupportRate }>("/v1/finance/rates", { method: "PUT", body: JSON.stringify(input) })),
  billing: () => data(request<{ data: BillingRow[] }>("/v1/finance/billing")),
  saveBilling: (participantId: string, input: { payerType: PayerType; payerName: string; payerEmail: string; defaultRateId: string | null }) => data(request<{ data: { saved: boolean } }>(`/v1/finance/billing/${participantId}`, { method: "PUT", body: JSON.stringify(input) })),
  payRates: () => data(request<{ data: PayRate[] }>("/v1/finance/pay")),
  savePayRate: (employeeId: string, input: { hourlyRate: number; classification: string }) => data(request<{ data: { saved: boolean } }>(`/v1/finance/pay/${employeeId}`, { method: "PUT", body: JSON.stringify(input) })),
  unbilled: (from: string, to: string) => data(request<{ data: UnbilledGroup[] }>(`/v1/finance/unbilled?from=${from}&to=${to}`)),
  generateInvoices: (input: { from: string; to: string; participantIds?: string[] }) => data(request<{ data: { created: { id: string; reference: string; participantName: string; total: number }[]; skipped: { participantName: string; reason: string }[] } }>("/v1/finance/invoices/generate", { method: "POST", body: JSON.stringify(input) })),
  invoices: () => data(request<{ data: InvoiceSummary[] }>("/v1/finance/invoices")),
  invoice: (id: string) => data(request<{ data: InvoiceDetail }>(`/v1/finance/invoices/${id}`)),
  invoiceAction: (id: string, action: "approve" | "send" | "pay" | "void", paidOn?: string) => data(request<{ data: InvoiceDetail }>(`/v1/finance/invoices/${id}/${action}`, { method: "POST", body: JSON.stringify(paidOn ? { paidOn } : {}) })),
  timesheets: (from: string, to: string) => data(request<{ data: TimesheetRow[] }>(`/v1/finance/timesheets?from=${from}&to=${to}`)),
  setTimesheets: (shiftIds: string[], approved: boolean) => data(request<{ data: { changed: number } }>("/v1/finance/timesheets/approval", { method: "POST", body: JSON.stringify({ shiftIds, approved }) })),
  payRuns: () => data(request<{ data: PayRun[] }>("/v1/finance/pay-runs")),
  payRun: (id: string) => data(request<{ data: PayRunDetail }>(`/v1/finance/pay-runs/${id}`)),
  createPayRun: (input: { periodStart: string; periodEnd: string; paymentDate: string }) => data(request<{ data: PayRunDetail }>("/v1/finance/pay-runs", { method: "POST", body: JSON.stringify(input) })),
  approvePayRun: (id: string) => data(request<{ data: PayRunDetail }>(`/v1/finance/pay-runs/${id}/approve`, { method: "POST" })),
  /** Fetch a CSV with the session and hand it to the browser as a download. */
  download: async (path: string, fileName: string) => {
    const response = await fetch(`${apiBaseUrl}${path}`, { credentials: "include" });
    if (!response.ok) throw new ApiError(response.status, "DOWNLOAD_FAILED", "Could not prepare that file.");
    const url = URL.createObjectURL(await response.blob());
    const link = Object.assign(window.document.createElement("a"), { href: url, download: fileName });
    window.document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

// ── Bots ─────────────────────────────────────────────────────────────────────
export type BotKind = "shift_filler" | "timesheet_chaser" | "invoice_run" | "overdue_followup" | "note_checker" | "news_watch" | "roster_builder" | "lead_triage" | "budget_watch" | "policy_watch" | "custom";
/** A shape and a colour, as "apple:red" (or one of the first six names: sunny, sky, mint, plum, rose, slate). */
export type BotPersona = string;
export type BotNotify = "off" | "attention" | "always";
export interface BotEvent { key: string; area: string; label: string }
export interface BotOptions { ready: boolean; emailReady: boolean; recipients: { firstName: string; email: string }[]; answerHours: number[]; events: BotEvent[]; eventsFor: Record<BotKind, string[]> }
export interface BotPresence { id: string; name: string; persona: BotPersona; kind: BotKind; role: string; mode: "suggest" | "act"; nextRunAt?: string; lastRunAt?: string; lastSummary?: string; needsYou?: number }
export interface ReadUp { runId: string; botName: string; persona: BotPersona; at: string; items: { title: string; summary: string; url: string; source: string }[] }
export type BotSchedule = "manual" | "daily" | "weekdays" | "weekly" | "fortnightly";
export interface BotFinding { title: string; detail: string; page?: string; tone?: "info" | "warning" | "done"; url?: string; source?: string }
export interface BotRun { id: string; trigger: "manual" | "schedule" | "answer" | "event"; status: "ok" | "failed"; summary: string; findings: BotFinding[]; startedAt: string; finishedAt?: string; emailStatus?: "sent" | "failed" | "not_set_up" | "no_recipient"; emailCount?: number }
export interface Bot { id: string; kind: BotKind; name: string; persona: BotPersona; prompt: string; schedule: BotSchedule; runHour: number; mode: "suggest" | "act"; enabled: boolean; notify: BotNotify; answerHours: number; events: string[]; nextRunAt?: string; lastRunAt?: string; lastRun?: BotRun }
export const botsApi = {
  list: () => request<{ data: Bot[] }>("/v1/bots").then((result) => result.data),
  create: (input: { name: string; persona: BotPersona; prompt: string; schedule: BotSchedule; runHour: number; events?: string[] }) => request<{ data: Bot }>("/v1/bots", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  options: () => request<{ data: BotOptions }>("/v1/bots/options").then((result) => result.data),
  /** The bots that are switched on (for the faces on Home and in the menu) and the latest news read-up. */
  presence: () => request<{ data: { manager?: boolean; bots: BotPresence[]; briefing: ReadUp | null } }>("/v1/bots/presence").then((result) => result.data),
  testEmail: () => request<{ data: { sentTo: string } }>("/v1/bots/test-email", { method: "POST" }).then((result) => result.data),
  update: (id: string, input: Partial<Pick<Bot, "name" | "persona" | "prompt" | "schedule" | "runHour" | "mode" | "enabled" | "notify" | "answerHours" | "events">>) => request<{ data: Bot }>(`/v1/bots/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  remove: (id: string) => request<void>(`/v1/bots/${id}`, { method: "DELETE" }),
  run: (id: string) => request<{ data: BotRun }>(`/v1/bots/${id}/run`, { method: "POST" }).then((result) => result.data),
  runs: (id: string) => request<{ data: BotRun[] }>(`/v1/bots/${id}/runs`).then((result) => result.data),
};

export type ImportEntity = "participants" | "workers" | "shifts" | "support_rates" | "pay_rates";
export type ImportRowState = "new" | "possible" | "update" | "exists" | "imported" | "incomplete";
/** Our own file format for one kind of record: a CSV with our headings and two made-up rows, and what is required. */
export interface ImportTemplate { filename: string; csv: string; note: string; columns: { heading: string; required: boolean; hint?: string }[] }
/** A person has names and contact details; a shift or a rate has a title and a few cells to show. */
export interface ImportRow { externalId: string; firstName?: string; lastName?: string; title?: string; cells?: string[]; email?: string; phone?: string; dateOfBirth?: string; ndisNumber?: string; jobTitle?: string; employmentType?: string; state: ImportRowState; reason?: string; note?: string }
export interface ImportRun { id: string; entity: ImportEntity; sourceName?: string; added: number; skipped: number; failed: number; createdAt: string }
export interface IntegrationItem {
  id: string; name: string; category: "Finance" | "Workforce" | "Files"; summary: string; dataUsed: string; mark: string; colour: string;
  connect: { kind: "oauth" | "key" | "file"; fields?: { name: string; label: string; help: string; secret?: boolean; optional?: boolean }[]; accepts?: string[] };
  /** False when this VivaWorkbench has not been set up to offer it yet. */
  available: boolean;
  /** Whether "Arrange with Sage" can be offered for an uploaded file. */
  arrange?: boolean;
  imports: { entity: ImportEntity; from: string }[];
  connection: { status: "connected" | "error" | "disconnected"; accountName?: string; lastError?: string };
  history: ImportRun[];
}
export interface ImportPreview { rows: ImportRow[]; counts: Record<ImportRowState, number>; file?: { columns: string[]; fields: { name: string; label: string; required?: boolean }[]; mapping: Record<string, string | null> } }
export interface ImportSource { entity: ImportEntity; file?: { name: string; text: string }; mapping?: Record<string, string | null> }
export const integrationsApi = {
  list: () => request<{ data: { integrations: IntegrationItem[] } }>("/v1/integrations").then((result) => result.data.integrations),
  authorize: (id: string) => request<{ data: { authorizeUrl: string } }>(`/v1/integrations/${id}/authorize`, { method: "POST" }).then((result) => result.data.authorizeUrl),
  /** Finish connecting after the sign-in at the other service; only works for the person who started it. */
  complete: (id: string, hold: string) => request<{ data: { connected: boolean; organisationName?: string } }>(`/v1/integrations/${id}/complete`, { method: "POST", body: JSON.stringify({ hold }) }).then((result) => result.data),
  connect: (id: string, values: Record<string, string>) => request<{ data: { accountName?: string } }>(`/v1/integrations/${id}/connect`, { method: "POST", body: JSON.stringify({ values }) }).then((result) => result.data),
  disconnect: (id: string) => request<void>(`/v1/integrations/${id}`, { method: "DELETE" }),
  preview: (id: string, source: ImportSource) => request<{ data: ImportPreview }>(`/v1/integrations/${id}/import/preview`, { method: "POST", body: JSON.stringify(source) }).then((result) => result.data),
  run: (id: string, source: ImportSource, selected: string[]) => request<{ data: { added: number; skipped: number; failed: number } }>(`/v1/integrations/${id}/import`, { method: "POST", body: JSON.stringify({ ...source, selected }) }).then((result) => result.data),
  requestApp: (name: string, need: string) => request<{ data: { recorded: boolean } }>("/v1/integrations/requests", { method: "POST", body: JSON.stringify({ name, need }) }),
  template: (id: string, entity: ImportEntity) => request<{ data: ImportTemplate }>(`/v1/integrations/${id}/template?entity=${entity}`).then((result) => result.data),
  /** Ask Sage which column is which. Only the headings and the shape of the values leave the server, never a row. */
  arrange: (id: string, entity: ImportEntity, file: { name: string; text: string }) => request<{ data: { mapping: Record<string, string | null>; suggested: number } }>(`/v1/integrations/${id}/import/arrange`, { method: "POST", body: JSON.stringify({ entity, file }) }).then((result) => result.data),
};

export type TrashKind = "candidate" | "participant_note" | "participant_document" | "participant_contact" | "bot" | "employee" | "participant";

/** What removing someone would mean, shown before anyone confirms. */
export interface SignInFacts { exists: boolean; userId?: string; active?: boolean; canStop?: boolean; reason?: string }
export interface WorkerRemoval { id: string; name: string; email: string; status: string; shifts: number; payLines: number; upcoming: number; underway: number; offers: number; canDelete: boolean; signIn: SignInFacts }
export interface ParticipantRemoval { id: string; name: string; status: string; shifts: number; invoices: number; agreements: number; upcoming: number; plans: number; contacts: number; notes: number; documents: number; canDelete: boolean }
export const removalApi = {
  worker: (id: string) => request<{ data: WorkerRemoval }>(`/v1/employees/${id}/removal`).then((result) => result.data),
  leave: (id: string, stopSignIn: boolean) => request<{ data: { shiftsFreed: number; offersWithdrawn: number; signInStopped: boolean } }>(`/v1/employees/${id}/leave`, { method: "POST", body: JSON.stringify({ stopSignIn }) }).then((result) => result.data),
  returnWorker: (id: string) => request<{ data: { status: string } }>(`/v1/employees/${id}/return`, { method: "POST" }),
  deleteWorker: (id: string, stopSignIn: boolean) => request<{ data: { signInStopped: boolean } }>(`/v1/employees/${id}`, { method: "DELETE", body: JSON.stringify({ stopSignIn }) }).then((result) => result.data),
  participant: (id: string) => request<{ data: ParticipantRemoval }>(`/v1/participants/${id}/removal`).then((result) => result.data),
  close: (id: string) => request<{ data: { shiftsCancelled: number; offersWithdrawn: number } }>(`/v1/participants/${id}/close`, { method: "POST" }).then((result) => result.data),
  deleteParticipant: (id: string) => request<void>(`/v1/participants/${id}`, { method: "DELETE" }),
};
export interface TrashItem { id: string; kind: TrashKind; title: string; label: string; detail: string; includes: string; deletedBy?: string; deletedAt: string; expiresAt: string }
export const trashApi = {
  list: () => request<{ data: { items: TrashItem[]; days: number; kinds: { kind: TrashKind; title: string }[]; ready: boolean } }>("/v1/trash").then((result) => result.data),
  restore: (id: string) => request<{ data: { restored: boolean } }>(`/v1/trash/${id}/restore`, { method: "POST" }),
  purge: (id: string) => request<void>(`/v1/trash/${id}`, { method: "DELETE" }),
  empty: () => request<{ data: { removed: number } }>("/v1/trash", { method: "DELETE" }).then((result) => result.data.removed),
  /** Delete a job applicant: they go to Trash with their resume and cover letter. */
  deleteCandidate: (id: string) => request<void>(`/v1/candidates/${id}`, { method: "DELETE" }),
};

// ── Audit log ────────────────────────────────────────────────────────────────
/** Which fields changed; values only for plain facts (a status, a role, a date). Never secrets or free text. */
export interface AuditChanges { fields?: string[]; before?: Record<string, unknown>; after?: Record<string, unknown> }
export interface AuditEntry {
  id: string; at: string; actor?: { id?: string; name: string }; action: string; summary: string; entityType: string; entityId?: string;
  changes?: AuditChanges; metadata: Record<string, unknown>; ipAddress?: string; userAgent?: string; requestId?: string;
}
/** `from` and `to` are ISO times (`to` exclusive). `action` ending in "." matches every action that starts with it. */
export interface AuditFilters { from?: string; to?: string; actor?: string; entityType?: string; entityId?: string; action?: string; q?: string }
export interface AuditOptions { actors: Array<{ id: string; name: string }>; entityTypes: string[]; actions: string[] }
const auditSearch = (filters: AuditFilters, extra: Record<string, string | undefined> = {}) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) if (value) params.set(key, value);
  return params.toString();
};
export const auditApi = {
  list: (filters: AuditFilters, cursor?: string) => request<{ data: AuditEntry[]; nextCursor: string | null }>(`/v1/audit?${auditSearch(filters, { cursor, limit: "50" })}`),
  options: () => request<{ data: AuditOptions }>("/v1/audit/options").then((result) => result.data),
  /** The filtered log as a CSV download (times in the viewer's zone). */
  exportCsv: (filters: AuditFilters) => financeApi.download(`/v1/audit/export.csv?${auditSearch(filters, { tz: Intl.DateTimeFormat().resolvedOptions().timeZone })}`, `audit-log-${new Date().toLocaleDateString("en-CA")}.csv`),
};

export interface AnalyticsRanked { name: string; hours: number; shifts: number }
export interface Analytics {
  period: { weeks: number; from: string; to: string };
  totals: { hours: number; completed: number; cancelled: number; unfilled: number; fillRate: number | null; notesRate: number | null };
  previous: { hours: number; completed: number; cancelled: number };
  upcoming: { shifts: number; unfilled: number };
  people: { activeParticipants: number; activeWorkers: number };
  weekly: { weekStart: string; hours: number; completed: number; cancelled: number; unfilled: number }[];
  /** Sections the person may not read are left out. */
  workers?: AnalyticsRanked[]; participants?: AnalyticsRanked[];
  pipeline?: { stage: string; count: number }[]; planManagement?: { management: string; count: number }[];
  finance?: { invoiced: number; previousInvoiced: number; paid: number; outstanding: number; drafts: number };
}
export const analyticsApi = { read: (weeks: number) => request<{ data: Analytics }>(`/v1/analytics?weeks=${weeks}`).then((result) => result.data) };

export type JobWorkType = "casual" | "part_time" | "full_time" | "contract";
export interface JobBoardQuery { search?: string; state?: string; type?: JobWorkType; organisation?: string; postedWithin?: number; sort?: "newest" | "oldest" | "title"; limit?: number; offset?: number }
export interface JobBoardFilters { total: number; states: { value: string; count: number }[]; types: { value: JobWorkType; count: number }[]; organisations: { name: string; slug: string; count: number }[] }
export interface BoardJob extends PublicJob { organisation: { name: string; slug: string } }
export interface ShiftUpdateInput { startsAt?: string; endsAt?: string; employeeId?: string | null; status?: "draft" | "published"; location?: string; notes?: string; }

export interface ParticipantUpdateInput { preferredName?: string | null; dateOfBirth?: string | null; email?: string | null; phone?: string | null; status?: Participant["status"]; criticalAlerts?: string[]; communicationPreferences?: Record<string, string | number | boolean | null | string[]>; }
export interface PlanInput { planNumber?: string | null; management: PlanManagement; startsOn: string; endsOn: string; totalBudget: number; }
export interface ContactInput { name: string; relationship: string; email?: string | null; phone?: string | null; isPrimary: boolean; }
const jsonBody = (method: "POST" | "PATCH", input: unknown): RequestInit => ({ method, body: JSON.stringify(input) });
const participantPath = (id: string, rest = "") => `/v1/participants/${encodeURIComponent(id)}${rest}`;

function apiErrorFrom(status: number, text: string) {
  let body: { error?: { code?: string; message?: string; fields?: Record<string, string[]> } } = {};
  try { body = JSON.parse(text); } catch { /* not JSON: fall through to the generic message */ }
  return new ApiError(status, body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? (status === 413 ? "That file is too large" : `Request failed with status ${status}`), body.error?.fields);
}

/**
 * Sends one file as multipart form data with the session cookie. The browser sets the multipart content type and boundary,
 * and `onProgress` reports the share of bytes sent (0–1); `fetch` cannot report upload progress, so this uses XMLHttpRequest.
 */
function uploadFile<T>(url: string, file: File, fields: Record<string, string>, onProgress?: (share: number) => void, signal?: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) form.append(name, value);
    form.append("file", file, file.name);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${apiBaseUrl}${url}`);
    xhr.withCredentials = true;
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(event.loaded / event.total); };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return reject(apiErrorFrom(xhr.status, xhr.responseText));
      try { resolve((JSON.parse(xhr.responseText) as { data: T }).data); } catch { reject(new ApiError(xhr.status, "REQUEST_FAILED", "The upload finished but the reply could not be read")); }
    };
    xhr.onerror = () => reject(new ApiError(0, "NETWORK_ERROR", "The upload was interrupted. Check your connection and try again."));
    xhr.onabort = () => reject(new ApiError(0, "ABORTED", "Upload cancelled"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(form);
  });
}

/** Fetches a file's bytes with the session cookie (a plain link would not send it cross-origin). */
async function downloadFile(url: string): Promise<Blob> {
  const response = await fetch(`${apiBaseUrl}${url}`, { credentials: "include" });
  if (!response.ok) throw apiErrorFrom(response.status, await response.text().catch(() => ""));
  return response.blob();
}

/**
 * Sends multipart form data (files and text fields) with the session cookie and reads the `{ data }` envelope.
 * The browser sets the multipart content type and boundary, so no content-type header is set here.
 */
async function sendForm<T>(url: string, method: "POST" | "PUT", form: FormData): Promise<T> {
  let response: Response;
  try { response = await fetch(`${apiBaseUrl}${url}`, { method, body: form, credentials: "include" }); }
  catch { throw new ApiError(0, "NETWORK_ERROR", "The upload was interrupted. Check your connection and try again."); }
  if (!response.ok) throw apiErrorFrom(response.status, await response.text().catch(() => ""));
  return ((await response.json()) as { data: T }).data;
}

/** A recorded clip as a named file, so the API sees a sensible extension. */
function audioForm(audio: Blob, fields: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  const type = audio.type.split(";")[0];
  const extension = type.includes("mp4") || type.includes("m4a") || type.includes("aac") ? "m4a" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : type.includes("mpeg") ? "mp3" : "webm";
  form.append("audio", audio, `voice-note.${extension}`);
  return form;
}

export type MemberAccessInput = { role: Role } | { customRoleId: string };
export interface CustomRoleInput { name: string; description?: string; baseRole: Role; permissions: PermissionMap }
export interface ShiftNoteInput { body: string; kind?: "progress" | "completion"; wellbeing?: Wellbeing; goals?: string; incidentOccurred?: boolean; source?: ShiftNoteSource; transcript?: string; incidentNumber?: string }
export interface ShiftNoteRevision { body: string; wellbeing?: Wellbeing | null; goals?: string | null; incidentOccurred?: boolean; source?: ShiftNoteSource; transcript?: string | null; incidentNumber?: string | null }
export interface ShiftNoteQuery { status?: ShiftNoteStatus; participantId?: string; authorUserId?: string; mine?: boolean; limit?: number; offset?: number }
const queryString = (query: object) => new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== "" && value !== false).map(([key, value]) => [key, String(value)])).toString();
const notePath = (id: string, rest = "") => `/v1/shift-notes/${encodeURIComponent(id)}${rest}`;
const shiftPath = (id: string, rest = "") => `/v1/shifts/${encodeURIComponent(id)}${rest}`;

function viewerTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Australia/Sydney"; } catch { return "Australia/Sydney"; }
}

export const liveApi = {
  me: () => request<{ data: Principal }>("/v1/auth/me").then((result) => result.data),
  register: (input: { organisationName: string; firstName: string; lastName: string; email: string; password: string }) => request<{ data: Principal }>("/v1/auth/register", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  /** A principal when signed in, or a two-step challenge when an emailed code is due first. */
  login: (input: { email: string; password: string }) => request<{ data: Principal | { twoStep: TwoStepChallenge } }>("/v1/auth/login", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  verifyLoginCode: (input: { challengeId: string; code: string }) => request<{ data: Principal }>("/v1/auth/login/verify", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  resendLoginCode: (challengeId: string) => request<{ data: { expiresAt: string; resendAfter: number; sendsLeft: number } }>("/v1/auth/login/resend", { method: "POST", body: JSON.stringify({ challengeId }) }).then((result) => result.data),
  saveDashboardLayout: (widgets: DashboardLayoutItem[]) => request<{ data: { widgets: DashboardLayoutItem[] } }>("/v1/dashboard/layout", { method: "PUT", body: JSON.stringify({ widgets }) }).then((result) => result.data),
  postAnnouncement: (input: { title: string; body: string; pinned: boolean }) => request<{ data: NonNullable<DashboardInsights["announcements"]>[number] }>("/v1/dashboard/announcements", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  removeAnnouncement: (id: string) => request<void>(`/v1/dashboard/announcements/${id}`, { method: "DELETE" }),
  addTask: (input: TaskInput & { title: string }) => request<{ data: PlannerTask }>("/v1/dashboard/tasks", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  updateTask: (id: string, input: TaskInput) => request<{ data: PlannerTask }>(`/v1/dashboard/tasks/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  removeTask: (id: string) => request<void>(`/v1/dashboard/tasks/${id}`, { method: "DELETE" }),
  bookAppointment: (input: AppointmentInput & { title: string; startsAt: string }) => request<{ data: PlannerAppointment }>("/v1/dashboard/appointments", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  updateAppointment: (id: string, input: AppointmentInput) => request<{ data: PlannerAppointment }>(`/v1/dashboard/appointments/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  workerCredentials: (employeeId: string) => request<{ data: { credentials: WorkerCredential[]; dates: { dateOfBirth?: string; nextReviewOn?: string }; kinds: CredentialKind[] } }>(`/v1/employees/${employeeId}/credentials`).then((result) => result.data),
  addCredential: (employeeId: string, input: { kind: CredentialKind; label?: string; reference?: string | null; issuedOn?: string | null; expiresOn?: string | null }) => request<{ data: WorkerCredential }>(`/v1/employees/${employeeId}/credentials`, { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  updateCredential: (id: string, input: { kind?: CredentialKind; label?: string; reference?: string | null; issuedOn?: string | null; expiresOn?: string | null }) => request<{ data: WorkerCredential }>(`/v1/credentials/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  removeCredential: (id: string) => request<void>(`/v1/credentials/${id}`, { method: "DELETE" }),
  saveWorkerDates: (employeeId: string, input: { dateOfBirth?: string | null; nextReviewOn?: string | null }) => request<{ data: { dateOfBirth?: string; nextReviewOn?: string } }>(`/v1/employees/${employeeId}/dates`, { method: "PUT", body: JSON.stringify(input) }).then((result) => result.data),
  securitySettings: () => request<{ data: SecuritySettings }>("/v1/auth/security").then((result) => result.data),
  saveSecuritySettings: (input: { emailCode: boolean; password?: string }) => request<{ data: { emailCode: boolean } }>("/v1/auth/security", { method: "PUT", body: JSON.stringify(input) }).then((result) => result.data),
  saveOrganisationSecurity: (requireTwoStep: boolean) => request<{ data: { requireTwoStep: boolean } }>("/v1/auth/security/organisation", { method: "PUT", body: JSON.stringify({ requireTwoStep }) }).then((result) => result.data),
  logout: () => request<void>("/v1/auth/logout", { method: "POST" }),
  // The viewer's time zone decides which calendar day is "today" and how the seven-day outlook is bucketed.
  dashboard: () => request<{ data: DashboardData }>(`/v1/dashboard?tz=${encodeURIComponent(viewerTimeZone())}`).then((result) => result.data),
  participants: () => request<{ data: Participant[] }>("/v1/participants").then((result) => result.data),
  createParticipant: (input: { firstName: string; lastName: string; preferredName?: string; dateOfBirth?: string; ndisNumber?: string; email?: string; phone?: string; status: Participant["status"] }) => request<{ data: Participant }>("/v1/participants", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  /** The directory read: every participant with their current plan and next shift (when the role may see the roster). */
  participantDirectory: () => request<{ data: Participant[] }>("/v1/participants?include=summary").then((result) => result.data),
  /** One participant's whole record. Shift times inside the timeline text are written in the viewer's time zone. */
  participantRecord: (id: string) => request<{ data: ParticipantRecord }>(participantPath(id, `/record?tz=${encodeURIComponent(viewerTimeZone())}`)).then((result) => result.data),
  updateParticipant: (id: string, input: ParticipantUpdateInput) => request<{ data: Participant }>(participantPath(id), jsonBody("PATCH", input)).then((result) => result.data),
  createParticipantPlan: (id: string, input: PlanInput) => request<{ data: ParticipantPlan }>(participantPath(id, "/plans"), jsonBody("POST", input)).then((result) => result.data),
  updateParticipantPlan: (id: string, planId: string, input: Partial<PlanInput>) => request<{ data: ParticipantPlan }>(participantPath(id, `/plans/${planId}`), jsonBody("PATCH", input)).then((result) => result.data),
  createParticipantContact: (id: string, input: ContactInput) => request<{ data: ParticipantContact }>(participantPath(id, "/contacts"), jsonBody("POST", input)).then((result) => result.data),
  updateParticipantContact: (id: string, contactId: string, input: Partial<ContactInput>) => request<{ data: ParticipantContact }>(participantPath(id, `/contacts/${contactId}`), jsonBody("PATCH", input)).then((result) => result.data),
  deleteParticipantContact: (id: string, contactId: string) => request<void>(participantPath(id, `/contacts/${contactId}`), { method: "DELETE" }),
  createServiceAgreement: (id: string, input: { version: string; startsOn: string; endsOn: string; planId?: string }) => request<{ data: ServiceAgreement }>(participantPath(id, "/agreements"), jsonBody("POST", input)).then((result) => result.data),
  /** Agreements only move forward: draft → sent → active → ended. */
  setServiceAgreementStatus: (id: string, agreementId: string, input: { status: Exclude<AgreementStatus, "draft" | "superseded">; signedByName?: string }) => request<{ data: ServiceAgreement }>(participantPath(id, `/agreements/${agreementId}/status`), jsonBody("PATCH", input)).then((result) => result.data),
  createParticipantNote: (id: string, input: { category: NoteCategory; body: string }) => request<{ data: ParticipantNote }>(participantPath(id, "/notes"), jsonBody("POST", input)).then((result) => result.data),
  deleteParticipantNote: (id: string, noteId: string) => request<void>(participantPath(id, `/notes/${noteId}`), { method: "DELETE" }),
  uploadParticipantDocument: (id: string, file: File, category: DocumentCategory, onProgress?: (share: number) => void, signal?: AbortSignal) => uploadFile<ParticipantDocument>(participantPath(id, "/documents"), file, { category }, onProgress, signal),
  downloadParticipantDocument: (id: string, documentId: string) => downloadFile(participantPath(id, `/documents/${documentId}/download`)),
  deleteParticipantDocument: (id: string, documentId: string) => request<void>(participantPath(id, `/documents/${documentId}`), { method: "DELETE" }),
  workers: () => request<{ data: Worker[] }>("/v1/workers").then((result) => result.data),
  employees: () => request<{ data: Worker[] }>("/v1/employees").then((result) => result.data),
  createEmployee: (input: { firstName: string; lastName: string; email: string; phone?: string; jobTitle: string; employmentType: string; status: "onboarding" | "active" }) => request<{ data: Worker }>("/v1/employees", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  /** Shifts starting 60 days back to 120 days ahead (the API default window). */
  shifts: () => request<{ data: Shift[] }>("/v1/shifts").then((result) => result.data),
  /** Shifts starting inside an explicit window (ISO date-times, at most 400 days apart). */
  shiftsBetween: (from: string, to: string) => request<{ data: Shift[] }>(`/v1/shifts?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then((result) => result.data),
  updateShift: (shiftId: string, input: ShiftUpdateInput) => request<{ data: Shift }>(`/v1/shifts/${shiftId}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  createShift: (input: { participantId: string; employeeId?: string; startsAt: string; endsAt: string; status: "draft" | "published"; location: string; notes: string }) => request<{ data: Shift }>("/v1/shifts", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  jobs: () => request<{ data: Job[] }>("/v1/jobs").then((result) => result.data),
  createJob: (input: { title: string; location: string; employmentType: string; description: string; status: "draft" | "open"; channels?: string[]; apply?: ApplySettings }) => request<{ data: Job }>("/v1/jobs", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  updateJob: (id: string, input: { title: string; location: string; employmentType: string; description: string; status: Job["status"]; channels?: string[]; apply?: ApplySettings }) => request<{ data: Job }>(`/v1/jobs/${id}`, { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  candidates: () => request<{ data: Candidate[] }>("/v1/candidates").then((result) => result.data),
  createCandidate: (input: { jobId?: string; firstName: string; lastName: string; email: string; phone?: string; location: string; score: number; source: string; notes?: string }) => request<{ data: Candidate }>("/v1/candidates", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  moveCandidate: (id: string, stage: CandidateStage) => request<{ data: Candidate }>(`/v1/candidates/${id}/stage`, { method: "PATCH", body: JSON.stringify({ stage }) }).then((result) => result.data),
  convertCandidate: (id: string) => request<{ data: unknown }>(`/v1/candidates/${id}/convert`, { method: "POST" }).then((result) => result.data)
  ,xeroStatus: () => request<{ data: XeroConnection }>("/v1/integrations/xero/status").then((result) => result.data),
  xeroAuthorize: () => request<{ data: { authorizeUrl: string } }>("/v1/integrations/xero/authorize", { method: "POST" }).then((result) => result.data),
  xeroSync: () => request<{ data: XeroConnection }>("/v1/integrations/xero/sync", { method: "POST" }).then((result) => result.data),
  xeroDisconnect: () => request<void>("/v1/integrations/xero", { method: "DELETE" })
  ,finance: () => request<{ data: FinanceSnapshot }>("/v1/finance").then((result) => result.data),
  notifications: () => request<{ data: NotificationFeed }>(`/v1/notifications?tz=${encodeURIComponent(viewerTimeZone())}`).then((result) => result.data),
  markNotificationsRead: (ids: string[]) => request<void>("/v1/notifications/read", { method: "POST", body: JSON.stringify({ ids }) }),
  assistantStatus: () => request<{ data: { enabled: boolean; tidy?: { general: boolean; notes: boolean } } }>("/v1/assistant/status").then((result) => result.data),
  /** Clean up typed or dictated text without changing what it says. Nothing is saved by this call. */
  tidyText: (text: string, kind: "general" | "job" | "note") => request<{ data: { text: string; changed: boolean } }>("/v1/assistant/tidy", { method: "POST", body: JSON.stringify({ text, kind }) }).then((result) => result.data),
  /**
   * Ask Sage and receive progress as it happens. `onEvent` is called for each step, piece of text and
   * suggested change, and finally once with "done" or "error". Abort the signal to stop the answer.
   */
  askAssistantStream: async (messages: AssistantTurn[], onEvent: (event: AssistantStreamEvent) => void, signal?: AbortSignal) => {
    const response = await fetch(`${apiBaseUrl}/v1/assistant/stream`, { method: "POST", credentials: "include", headers: { "content-type": "application/json", accept: "text/event-stream" }, body: JSON.stringify({ messages }), signal });
    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => ({}));
      throw new ApiError(response.status, body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "Sage could not be reached. Try again shortly.");
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      for (let cut = buffer.indexOf("\n\n"); cut >= 0; cut = buffer.indexOf("\n\n")) {
        const frame = buffer.slice(0, cut);
        buffer = buffer.slice(cut + 2);
        for (const line of frame.split("\n")) if (line.startsWith("data: ")) onEvent(JSON.parse(line.slice(6)) as AssistantStreamEvent);
      }
    }
  },
  askAssistant: (messages: AssistantTurn[]) => request<{ data: { reply: string; proposals: AssistantProposal[] } }>("/v1/assistant", { method: "POST", body: JSON.stringify({ messages }) }).then((result) => result.data),
  publicCareers: (slug: string, jobId?: string) => request<{ data: { organisation: { name: string; slug: string }; jobs: PublicJob[] } }>(`/v1/public/careers/${encodeURIComponent(slug)}${jobId ? `?job=${encodeURIComponent(jobId)}` : ""}`).then((result) => result.data),
  applyToJob: (slug: string, jobId: string, input: { firstName: string; lastName: string; email: string; phone?: string; location: string; message?: string; website?: string }) => request<{ data: { received: boolean } }>(`/v1/public/careers/${encodeURIComponent(slug)}/jobs/${jobId}/apply`, { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  // Access management (team members, custom roles, invitations).
  accessCatalogue: () => request<{ data: AccessCatalogue }>("/v1/access/catalogue").then((result) => result.data),
  accessMembers: () => request<{ data: AccessMember[] }>("/v1/access/members").then((result) => result.data),
  setMemberAccess: (userId: string, input: MemberAccessInput) => request<{ data: AccessMember }>(`/v1/access/members/${encodeURIComponent(userId)}`, jsonBody("PATCH", input)).then((result) => result.data),
  suspendMember: (userId: string) => request<{ data: AccessMember }>(`/v1/access/members/${encodeURIComponent(userId)}/suspend`, { method: "POST" }).then((result) => result.data),
  reactivateMember: (userId: string) => request<{ data: AccessMember }>(`/v1/access/members/${encodeURIComponent(userId)}/reactivate`, { method: "POST" }).then((result) => result.data),
  customRoles: () => request<{ data: CustomRole[] }>("/v1/access/roles").then((result) => result.data),
  createCustomRole: (input: CustomRoleInput) => request<{ data: CustomRole }>("/v1/access/roles", jsonBody("POST", input)).then((result) => result.data),
  updateCustomRole: (id: string, input: CustomRoleInput) => request<{ data: CustomRole }>(`/v1/access/roles/${encodeURIComponent(id)}`, jsonBody("PATCH", input)).then((result) => result.data),
  deleteCustomRole: (id: string) => request<void>(`/v1/access/roles/${encodeURIComponent(id)}`, { method: "DELETE" }),
  invitations: () => request<{ data: PendingInvitation[] }>("/v1/access/invitations").then((result) => result.data),
  invite: (input: { email: string; role: Role } | { email: string; customRoleId: string }) => request<{ data: CreatedInvitation }>("/v1/access/invitations", jsonBody("POST", input)).then((result) => result.data),
  revokeInvitation: (id: string) => request<void>(`/v1/access/invitations/${encodeURIComponent(id)}`, { method: "DELETE" }),
  // Public invitation acceptance.
  invitation: (token: string) => request<{ data: InvitationPreview }>(`/v1/auth/invitations/${encodeURIComponent(token)}`).then((result) => result.data),
  acceptInvitation: (input: { token: string; firstName: string; lastName: string; password: string }) => request<{ data: Principal }>("/v1/auth/accept-invitation", jsonBody("POST", input)).then((result) => result.data),
  // A worker's own shift: attendance, AI draft, notes, voice.
  clockIn: (shiftId: string) => request<{ data: Shift }>(shiftPath(shiftId, "/clock-in"), { method: "POST" }).then((result) => result.data),
  clockOut: (shiftId: string, input: { completionNote: string; noteSource: "manual" | "ai_assisted" }) => request<{ data: Shift }>(shiftPath(shiftId, "/clock-out"), jsonBody("POST", input)).then((result) => result.data),
  draftShiftNote: (shiftId: string, observations: string) => request<{ data: { note: string } }>(shiftPath(shiftId, "/draft-note"), jsonBody("POST", { observations })).then((result) => result.data.note),
  shiftNotesFor: (shiftId: string) => request<{ data: ShiftNote[] }>(shiftPath(shiftId, "/notes")).then((result) => result.data),
  createShiftNote: (shiftId: string, input: ShiftNoteInput) => request<{ data: ShiftNote }>(shiftPath(shiftId, "/notes"), jsonBody("POST", input)).then((result) => result.data),
  transcribe: (shiftId: string, audio: Blob) => sendForm<{ transcript: string }>(shiftPath(shiftId, "/transcribe"), "POST", audioForm(audio)).then((result) => result.transcript),
  /** Newest first, with `meta.total` for paging. */
  shiftNotes: (query: ShiftNoteQuery = {}) => request<Paged<ShiftNote>>(`/v1/shift-notes?${queryString(query)}`),
  shiftNote: (id: string) => request<{ data: ShiftNote }>(notePath(id)).then((result) => result.data),
  reviseShiftNote: (id: string, input: ShiftNoteRevision) => request<{ data: ShiftNote }>(notePath(id), jsonBody("PATCH", input)).then((result) => result.data),
  attachNoteAudio: (id: string, audio: Blob, durationSeconds?: number) => sendForm<ShiftNote>(notePath(id, "/audio"), "PUT", audioForm(audio, durationSeconds !== undefined ? { durationSeconds: String(Math.min(600, Math.max(0, Math.round(durationSeconds)))) } : {})),
  noteAudio: (id: string) => downloadFile(notePath(id, "/audio")),
  reviewShiftNote: (id: string, input: { decision: "approved" | "returned"; comment?: string }) => request<{ data: ShiftNote }>(notePath(id, "/review"), jsonBody("POST", input)).then((result) => result.data),
  publicJobs: (query: JobBoardQuery) => request<{ data: { jobs: BoardJob[]; hasMore: boolean } }>(`/v1/public/jobs?${new URLSearchParams(Object.entries(query).filter(([, value]) => value !== undefined && value !== "").map(([key, value]) => [key, String(value)])).toString()}`).then((result) => result.data),
  workspaces: () => request<{ data: { current: string; linkedThrough?: string; workerLimit?: number; workerCount?: number; workspaces: { id: string; name: string; slug: string; role: string; roleName?: string; worksShifts?: boolean; contactEmail?: string | null }[] } }>("/v1/auth/workspaces").then((result) => result.data),
  switchWorkspace: (organisationId: string) => request<{ data: Principal }>("/v1/auth/workspaces/switch", { method: "POST", body: JSON.stringify({ organisationId }) }).then((result) => result.data),
  /** `contactEmail` gives the business an email of its own; leave it out to use the owner's sign-in email. */
  createWorkspace: (input: { name: string; contactEmail?: string }) => request<{ data: Principal }>("/v1/auth/workspaces", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  offerShift: (shiftId: string, input: { employeeId: string; message?: string }) => request<{ data: ShiftOffer }>(`/v1/shifts/${shiftId}/offers`, { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  myShiftOffers: () => request<{ data: ShiftOffer[] }>("/v1/shift-offers/mine").then((result) => result.data),
  respondShiftOffer: (offerId: string, decision: "accept" | "decline") => request<{ data: ShiftOffer }>(`/v1/shift-offers/${offerId}/${decision}`, { method: "POST" }).then((result) => result.data),
  /** Send an application that carries files (resume, cover letter). Public: no session is sent. */
  applyToJobForm: async (slug: string, jobId: string, form: FormData) => {
    const response = await fetch(`${apiBaseUrl}/v1/public/careers/${encodeURIComponent(slug)}/jobs/${jobId}/apply`, { method: "POST", credentials: "omit", body: form });
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw new ApiError(response.status, body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "We couldn’t send your application. Please try again.", body.error?.fields); }
  },
  jobScreening: (jobId: string) => request<{ data: JobScreening }>(`/v1/jobs/${jobId}/screening`).then((result) => result.data),
  saveJobScreening: (jobId: string, input: { criteria: Array<Omit<JobCriterion, "id"> & { id?: string }>; questions: Array<Omit<JobQuestion, "id"> & { id?: string }>; rescore?: boolean }) => request<{ data: JobScreening & { queued: number } }>(`/v1/jobs/${jobId}/screening`, { method: "PUT", body: JSON.stringify(input) }).then((result) => result.data),
  suggestJobScreening: (jobId: string) => request<{ data: { criteria: JobCriterion[]; questions: JobQuestion[]; source: "ai" | "standard" } }>(`/v1/jobs/${jobId}/screening/suggest`, { method: "POST" }).then((result) => result.data),
  assessJob: (jobId: string) => request<{ data: { queued: number } }>(`/v1/jobs/${jobId}/assess`, { method: "POST" }).then((result) => result.data),
  jobAnalysis: (jobId: string) => request<{ data: JobAnalysis }>(`/v1/jobs/${jobId}/analysis`).then((result) => result.data),
  candidateAssessment: (candidateId: string) => request<{ data: CandidateAssessmentView }>(`/v1/candidates/${candidateId}/assessment`).then((result) => result.data),
  assessCandidate: (candidateId: string) => request<{ data: CandidateAssessment }>(`/v1/candidates/${candidateId}/assess`, { method: "POST" }).then((result) => result.data),
  candidateDocuments: (candidateId: string) => request<{ data: CandidateDocument[] }>(`/v1/candidates/${candidateId}/documents`).then((result) => result.data),
  /** Fetch a candidate's file with the session and hand it to the browser as a download. */
  downloadCandidateDocument: async (document: CandidateDocument) => {
    const response = await fetch(`${apiBaseUrl}/v1/candidates/${document.candidateId}/documents/${document.id}`, { credentials: "include" });
    if (!response.ok) throw new ApiError(response.status, "DOWNLOAD_FAILED", "Could not download that file.");
    const url = URL.createObjectURL(await response.blob());
    const link = Object.assign(window.document.createElement("a"), { href: url, download: document.fileName });
    window.document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
  publicJobFilters: () => request<{ data: JobBoardFilters }>("/v1/public/jobs/filters").then((result) => result.data)
};

export type MailFolder = "inbox" | "starred" | "sent" | "drafts" | "archive" | "trash";
export interface MailAddress { name?: string; address: string }
export interface MailService { id: string; name: string; mark: string; colour: string; hint: string; available: boolean }
export interface Mailbox { id: string; provider: string; address: string; name: string; status: "connected" | "error"; lastError?: string; folders: MailFolder[] }
export interface MailSummary { id: string; from: MailAddress; to: MailAddress[]; subject: string; snippet: string; date: string; unread: boolean; starred: boolean; hasAttachments?: boolean }
export interface MailAttachment { id: string; name: string; type: string; size: number }
export interface MailMessage extends MailSummary { cc: MailAddress[]; html?: string; text?: string; attachments: MailAttachment[] }
export interface MailOverview { ready: boolean; providers: MailService[]; mailboxes: Mailbox[]; limits: { mailboxes: number; attachments: number; attachmentBytes: number } }
export interface MailDraft { to: string[]; cc: string[]; bcc: string[]; subject: string; text: string; quote?: { id: string; mode: "reply" | "forward" }; attachments: { name: string; type: string; data: string }[] }
/** Email: each person's own connected mailboxes. Nothing here is kept by VivaWorkbench; every call reads from or sends through their mail service. */
export const mailApi = {
  overview: () => request<{ data: MailOverview }>("/v1/mail").then((result) => result.data),
  authorize: (provider: string) => request<{ data: { authorizeUrl: string } }>(`/v1/mail/${provider}/authorize`, { method: "POST" }).then((result) => result.data.authorizeUrl),
  /** Finish connecting after the sign-in at the mail service; only works for the person who started it. */
  complete: (provider: string, hold: string) => request<{ data: { mailboxId: string; address: string } }>(`/v1/mail/${provider}/complete`, { method: "POST", body: JSON.stringify({ hold }) }).then((result) => result.data),
  disconnect: (mailboxId: string) => request<void>(`/v1/mail/mailboxes/${mailboxId}`, { method: "DELETE" }),
  list: (mailboxId: string, folder: MailFolder, query?: string, cursor?: string) => {
    const params = new URLSearchParams({ folder }); if (query) params.set("q", query); if (cursor) params.set("cursor", cursor);
    return request<{ data: { messages: MailSummary[]; next?: string } }>(`/v1/mail/mailboxes/${mailboxId}/messages?${params}`).then((result) => result.data);
  },
  read: (mailboxId: string, messageId: string) => request<{ data: MailMessage }>(`/v1/mail/mailboxes/${mailboxId}/messages/${encodeURIComponent(messageId)}`).then((result) => result.data),
  change: (mailboxId: string, messageId: string, change: { read?: boolean; starred?: boolean; folder?: "inbox" | "archive" | "trash" }) => request<void>(`/v1/mail/mailboxes/${mailboxId}/messages/${encodeURIComponent(messageId)}`, { method: "PATCH", body: JSON.stringify(change) }),
  send: (mailboxId: string, draft: MailDraft) => request<{ data: { sent: boolean } }>(`/v1/mail/mailboxes/${mailboxId}/send`, { method: "POST", body: JSON.stringify(draft) }),
  /** Fetch one attached file and hand it to the browser as a download. */
  download: async (mailboxId: string, messageId: string, attachment: MailAttachment) => {
    const response = await fetch(`${apiBaseUrl}/v1/mail/mailboxes/${mailboxId}/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachment.id)}`, { credentials: "include" });
    if (!response.ok) { const body = await response.json().catch(() => ({})); throw new ApiError(response.status, body.error?.code ?? "REQUEST_FAILED", body.error?.message ?? "That file could not be downloaded."); }
    const url = URL.createObjectURL(await response.blob());
    const link = window.document.createElement("a"); link.href = url; link.download = attachment.name;
    window.document.body.append(link); link.click(); link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
};

// ── Incident reports ─────────────────────────────────────────────────────────
export type IncidentCategory = "injury" | "health" | "medication" | "behaviour" | "abuse_neglect" | "property" | "missing_person" | "vehicle" | "near_miss" | "complaint" | "other";
export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "submitted" | "reviewing" | "actions" | "closed";
export type ReportableKind = "death" | "serious_injury" | "abuse_neglect" | "unlawful_contact" | "sexual_misconduct" | "restrictive_practice";
export type ReportableDecision = "not_assessed" | "yes" | "no";
export type IncidentView = "open" | "reportable" | "closed" | "all";
export interface IncidentSummary {
  id: string; number: string; status: IncidentStatus; category: IncidentCategory; severity: IncidentSeverity; summary: string; occurredAt: string; location?: string;
  participantId?: string; participantName?: string; shiftId?: string; reportedBy?: string; reporterName: string; injury: boolean;
  reportableKind?: ReportableKind; reportable: ReportableDecision; commissionNotifiedAt?: string; commissionDueAt?: string; createdAt: string; updatedAt: string; closedAt?: string;
}
export interface IncidentUpdate { id: string; kind: string; body: string; authorName: string; createdAt: string }
export interface Incident extends IncidentSummary {
  description: string; immediateActions: string; othersInvolved?: string; medicalAttention: boolean; policeNotified: boolean; policeReference?: string; familyNotified: boolean;
  commissionReference?: string; investigation?: string; correctiveActions?: string; outcome?: string; reviewerName?: string; closedByName?: string;
  shift?: { id: string; startsAt: string; endsAt: string; workerName?: string };
  updates: IncidentUpdate[]; notes: Array<{ id: string; authorName: string; createdAt: string; status: string }>;
}
export interface IncidentInput {
  category: IncidentCategory; severity: IncidentSeverity; occurredAt: string; location?: string; participantId?: string; shiftId?: string; noteId?: string;
  summary: string; description: string; immediateActions: string; othersInvolved?: string; injury: boolean; medicalAttention: boolean; policeNotified: boolean; familyNotified: boolean; reportableKind?: ReportableKind; policeReference?: string;
}
export interface IncidentChange {
  status?: IncidentStatus; category?: IncidentCategory; severity?: IncidentSeverity; reportable?: ReportableDecision; reportableKind?: ReportableKind | null;
  commissionNotifiedAt?: string | null; commissionReference?: string | null; investigation?: string | null; correctiveActions?: string | null; outcome?: string | null;
  policeNotified?: boolean; policeReference?: string | null;
}
export interface IncidentCounts { open: number; new: number; toNotify: number; reportable: number; closedThisMonth: number; closed: number; all: number }
export interface IncidentPage { items: IncidentSummary[]; total: number; counts: IncidentCounts; scope: "mine" | "all" }
export interface IncidentOptions { shifts: Array<{ id: string; startsAt: string; endsAt: string; status: string; participantId: string; participantName: string; workerName?: string }>; participants: Array<{ id: string; name: string }> }
export interface IncidentAccess { report: boolean; readAll: boolean; manage: boolean; ready: boolean }
export interface ShiftIncident { id: string; number: string; summary: string; occurredAt: string }
/** Incident reports: report one and get its number, follow it, and (for reviewers) take it through to closed. */
export const incidentsApi = {
  access: () => request<{ data: IncidentAccess }>("/v1/incidents/access").then((result) => result.data),
  list: (query: { view: IncidentView; q?: string; mine?: boolean; limit: number; offset: number }) => {
    const params = new URLSearchParams({ view: query.view, limit: String(query.limit), offset: String(query.offset) });
    if (query.q?.trim()) params.set("q", query.q.trim());
    if (query.mine) params.set("mine", "true");
    return request<{ data: IncidentSummary[]; meta: { total: number; counts: IncidentCounts; scope: "mine" | "all" } }>(`/v1/incidents?${params}`).then((result): IncidentPage => ({ items: result.data, total: result.meta.total, counts: result.meta.counts, scope: result.meta.scope }));
  },
  get: (id: string) => request<{ data: Incident }>(`/v1/incidents/${encodeURIComponent(id)}`).then((result) => result.data),
  options: () => request<{ data: IncidentOptions }>("/v1/incidents/options").then((result) => result.data),
  forShift: (shiftId: string) => request<{ data: ShiftIncident[] }>(`/v1/shifts/${encodeURIComponent(shiftId)}/incidents`).then((result) => result.data),
  report: (input: IncidentInput) => request<{ data: Incident }>("/v1/incidents", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  change: (id: string, change: IncidentChange) => request<{ data: Incident }>(`/v1/incidents/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(change) }).then((result) => result.data),
  addUpdate: (id: string, body: string) => request<{ data: Incident }>(`/v1/incidents/${encodeURIComponent(id)}/updates`, { method: "POST", body: JSON.stringify({ body }) }).then((result) => result.data),
};

// ── App access, joining with a code, and a worker's own pay ─────────────────
export type AppAccessState = "active" | "invited" | "off" | "none";
export interface AppAccessStatus {
  state: AppAccessState;
  employee: { id: string; name: string; firstName: string; email: string; status: string };
  account?: { userId: string; email: string; active: boolean; role: string; lastLoginAt?: string; protected?: string };
  code?: { createdAt: string; expiresAt: string };
  canManage: boolean; emailReady: boolean; codeDays: number;
}
export interface IssuedAccessCode { code: string; expiresAt: string; emailed: "sent" | "failed" | "not_set_up" | "skipped"; sentTo?: string }
export interface AccessCodePreview { /** worker: from Workforce, opens the shift app. member: a link code from Settings, with a role. */ kind?: "worker" | "member"; roleName?: string; organisationName: string; firstName: string; lastName: string; email: string; accountExists: boolean; /** Absent: no end date. */ expiresAt?: string }
const post = <T,>(url: string, body?: unknown) => request<{ data: T }>(url, { method: "POST", ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then((result) => result.data);
/** Business side: give a team member the shift app, see whether they use it, and switch it off or on. */
export const appAccessApi = {
  states: () => request<{ data: { states: Record<string, AppAccessState>; codeDays: number; businessLimit: number; emailReady: boolean } }>("/v1/app-access").then((result) => result.data),
  status: (employeeId: string) => request<{ data: AppAccessStatus }>(`/v1/employees/${encodeURIComponent(employeeId)}/app-access`).then((result) => result.data),
  issue: (employeeId: string, sendEmail = true) => post<IssuedAccessCode>(`/v1/employees/${encodeURIComponent(employeeId)}/app-access`, { sendEmail }),
  cancelCode: (employeeId: string) => request<{ data: { cancelled: number } }>(`/v1/employees/${encodeURIComponent(employeeId)}/app-access/code`, { method: "DELETE" }).then((result) => result.data),
  switchAccess: (employeeId: string, on: boolean) => post<AppAccessStatus>(`/v1/employees/${encodeURIComponent(employeeId)}/app-access/${on ? "on" : "off"}`),
};
/** Link codes (Settings → Linked businesses): add this business to the sign-in of someone who already uses VivaWorkbench. */
export interface LinkCode { id: string; email: string; role: string; roleName: string; note?: string; createdAt: string; /** Absent: no end date. */ expiresAt?: string; madeBy?: string; usedBy?: string; usedAt?: string; state: "waiting" | "used" | "cancelled" | "expired" }
export interface IssuedLinkCode { id: string; code: string; expiresAt?: string; email: string; roleName: string; emailed: "sent" | "failed" | "not_set_up" | "skipped"; sentTo?: string }
export type LinkCodeInput = ({ role: Role } | { customRoleId: string }) & { email: string; note?: string; sendEmail: boolean; days: LinkCodeDays };
/** How long a link code lasts: 7, 30 or 90 days, a year, or null for no end date. */
export type LinkCodeDays = 7 | 30 | 90 | 365 | null;
export const linkCodesApi = {
  list: () => request<{ data: LinkCode[]; meta: { codeDays: number; emailReady: boolean } }>("/v1/access/link-codes"),
  create: (input: LinkCodeInput) => post<IssuedLinkCode>("/v1/access/link-codes", input),
  cancel: (id: string) => request<void>(`/v1/access/link-codes/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
/** Worker side: use an access code to set up a sign-in, or add a business to the one they have. */
export const accessCodeApi = {
  check: (code: string) => post<AccessCodePreview>("/v1/auth/access-code/check", { code }),
  activate: (input: { code: string; firstName: string; lastName: string; password: string }) => post<Principal>("/v1/auth/access-code/activate", input),
  signIn: (input: { code: string; email: string; password: string }) => post<Principal>("/v1/auth/access-code/sign-in", input),
  redeem: (code: string) => post<Principal & { alreadyMember?: boolean }>("/v1/auth/access-code/redeem", { code }),
};
/** Worker link codes: a worker makes a code from their own sign-in; another business enters it and confirms who they are. */
export interface WorkerLinkPreview {
  firstName: string; lastName: string; /** Masked: a•••s@gmail.com */ email: string; expiresAt: string;
  membership: "active" | "suspended" | "none";
  tiedRecord?: { id: string; name: string };
  suggestions: Array<{ id: string; name: string; email: string; jobTitle: string; status: string; reason: "email" | "name" }>;
  atLimit: boolean;
}
export type WorkerLinkChoice = { employeeId: string } | { newWorker: { jobTitle: string; employmentType: string; status: "active" | "onboarding" } };
export const workerLinksApi = {
  mine: () => request<{ data: { waiting?: { createdAt: string; expiresAt: string }; days: number } }>("/v1/me/link-code").then((result) => result.data),
  make: () => post<{ code: string; createdAt: string; expiresAt: string }>("/v1/me/link-code"),
  cancel: () => request<{ data: { cancelled: boolean } }>("/v1/me/link-code", { method: "DELETE" }).then((result) => result.data),
  leave: (organisationId: string) => post<{ left: string; upcoming: number; next?: Principal }>(`/v1/me/businesses/${encodeURIComponent(organisationId)}/leave`),
  check: (code: string) => post<WorkerLinkPreview>("/v1/workers/link-code/check", { code }),
  accept: (input: { code: string } & WorkerLinkChoice) => post<{ employeeId: string; name: string; created: boolean; joined: boolean; reactivated: boolean; emailed: boolean }>("/v1/workers/link-code/accept", input),
};

/** Forgot password: a reset link by email, then a new password from that link. Both work without a session. */
export const passwordApi = {
  forgot: (email: string) => post<{ sent: boolean; message: string }>("/v1/auth/password/forgot", { email }),
  reset: (token: string, password: string) => post<{ reset: boolean }>("/v1/auth/password/reset", { token, password }),
};
/** Delete my account: whether it can be closed now, and closing it with the password again. */
export const closeAccountApi = {
  check: () => request<{ data: { canClose: boolean; soleOwnerOf: string[] } }>("/v1/me/close-account").then((result) => result.data),
  close: (password: string) => post<{ closed: boolean }>("/v1/me/close-account", { password }),
};
/** Export all business data (owners only): a ZIP of CSV files and uploaded files, by an emailed link or straight away. */
export interface DataExport { id: string; requestedByName: string; includeFiles: boolean; status: "ready" | "revoked" | "expired" | "used_up"; expiresAt: string; downloads: number; lastDownloadedAt?: string; emailStatus?: string; createdAt: string }
export interface DataExportOverview { items: DataExport[]; nextRequestAt?: string; emailReady: boolean; linkHours: number; maxDownloads: number }
export const dataExportApi = {
  list: () => request<{ data: DataExportOverview }>("/v1/data-exports").then((result) => result.data),
  request: (includeFiles: boolean) => post<{ export: DataExport; emailed: boolean; downloadPath: string }>("/v1/data-exports", { includeFiles }),
  link: (id: string) => post<{ downloadPath: string }>(`/v1/data-exports/${encodeURIComponent(id)}/link`, {}),
  cancel: (id: string) => request<{ data: DataExport }>(`/v1/data-exports/${encodeURIComponent(id)}`, { method: "DELETE" }).then((result) => result.data),
  /** The download is a plain navigation to the API, so a large export streams to disk instead of into the page's memory. */
  start: (downloadPath: string) => window.location.assign(`${apiBaseUrl}${downloadPath}`),
};
export interface MergeBusiness { id: string; name: string; outcome: "moves" | "both"; role: string; switchedOff: boolean }
export interface MergePreview { other: { name: string; email: string }; businesses: MergeBusiness[]; records: number; blocks: Array<{ code: string; message: string }>; confirmBy: string }
/** Combining two sign-ins: the other one's email and password, then a code sent to it, then a look at what moves. */
export const signInMergeApi = {
  start: (input: { email: string; password: string }) => post<{ id: string; email: string; expiresAt: string; resendAfter: number }>("/v1/me/merge", input),
  resend: (id: string) => post<{ expiresAt: string; resendAfter: number; sendsLeft: number }>(`/v1/me/merge/${encodeURIComponent(id)}/resend`),
  verify: (id: string, code: string) => post<MergePreview>(`/v1/me/merge/${encodeURIComponent(id)}/verify`, { code }),
  confirm: (id: string) => post<{ otherEmail: string; businesses: MergeBusiness[]; records: number }>(`/v1/me/merge/${encodeURIComponent(id)}/confirm`, {}),
};

export type TimesheetState = "waiting" | "approved" | "in_pay_run" | "paid";
export interface MyClaim { id: string; kind: ClaimKind; quantity: number; amount: number; category?: ExpenseCategory; note: string; status: ClaimStatus; reason?: string; hasReceipt: boolean; needsReceipt: boolean; paid: boolean; autoApproved: boolean }
export interface MyTimesheetRow { shiftId: string; date: string; participant: string; location: string; rosteredStart: string; rosteredEnd: string; clockedIn?: string; clockedOut?: string; hours: number; state: TimesheetState; paymentDate?: string; claims: MyClaim[] }
export interface MyTimesheets { linked: boolean; from: string; to: string; items: MyTimesheetRow[]; totals: { hours: number; waiting: number; approved: number; inPayRun: number; paid: number; claims?: { waiting: number; rejected: number; expensesWaiting: number; expensesApproved: number } } }
export interface MyPayslipSummary { id: string; periodStart: string; periodEnd: string; paymentDate: string; hours: number; gross: number; reimbursements: number }
export interface MyPayslip {
  id: string; periodStart: string; periodEnd: string; paymentDate: string;
  employer: { name: string; abn?: string }; employee: { name: string; classification: string };
  hourlyRate: number; hours: number; gross: number; yearToDate: { from: string; gross: number; hours: number };
  shifts: Array<{ shiftId: string; date: string; participant: string; hours: number; amount: number }>; taxAndSuper: string;
  travelTime?: { minutes: number; hours: number; amount: number };
  reimbursements?: { total: number; km?: { km: number; rate: number; amount: number }; expenses: Array<{ id: string; date: string; label: string; note?: string; amount: number }> };
}
export interface MyPaySummary {
  linked: boolean; employeeName?: string; classification?: string; hourlyRate?: number;
  notYetPaid?: { hours: number; approvedHours: number; waitingHours: number; shifts: number };
  nextPayment?: { date: string; gross: number }; lastPayslip?: { id: string; date: string; gross: number; hours: number }; week?: { shifts: number; next?: string };
  claims?: { waiting: number; approved: number; expenses: number; km: number };
}
export interface ShiftBrief {
  shiftId: string; location: string; notes?: string;
  participant: { name: string; preferredName?: string; phone?: string; alerts: string[]; communication: Array<{ label: string; value: string }> };
  contact?: { name: string; relationship: string; phone?: string };
  handover?: { body: string; wellbeing?: string; author: string; at: string };
}
/** A worker's own pay, timesheets and the brief before each shift. */
export const myWorkApi = {
  summary: () => request<{ data: MyPaySummary }>("/v1/me/pay-summary").then((result) => result.data),
  timesheets: (from?: string, to?: string) => request<{ data: MyTimesheets }>(`/v1/me/timesheets${from && to ? `?from=${from}&to=${to}` : ""}`).then((result) => result.data),
  payslips: () => request<{ data: { linked: boolean; items: MyPayslipSummary[] } }>("/v1/me/payslips").then((result) => result.data),
  payslip: (id: string) => request<{ data: MyPayslip }>(`/v1/me/payslips/${encodeURIComponent(id)}`).then((result) => result.data),
  brief: (shiftId: string) => request<{ data: ShiftBrief }>(`/v1/shifts/${encodeURIComponent(shiftId)}/brief`).then((result) => result.data),
};

// ── Emails to job applicants ─────────────────────────────────────────────────
export type CandidateEmailStage = "screening" | "interview" | "offer" | "hired" | "rejected";
export interface CandidateEmailDraft { subject: string; body: string; source: "ai" | "template"; to: string; emailReady: boolean; aiReady: boolean; /** Why the ready-made wording was used: the business's AI credits are paused or used up. */ creditsNote?: string }
export interface CandidateEmail { id: string; stage: CandidateEmailStage; subject: string; body: string; status: "sent" | "failed"; draftedByAi: boolean; sentBy?: string; at: string }
/** Suggest, send and list the emails a recruiter sends an applicant as they move through the pipeline. */
export const candidateEmailApi = {
  draft: (candidateId: string, stage: CandidateEmailStage, note?: string) => request<{ data: CandidateEmailDraft }>(`/v1/candidates/${encodeURIComponent(candidateId)}/email/draft`, { method: "POST", body: JSON.stringify({ stage, ...(note?.trim() ? { note: note.trim() } : {}) }) }).then((result) => result.data),
  send: (candidateId: string, input: { stage: CandidateEmailStage; subject: string; body: string; draftedByAi: boolean }) => request<{ data: { sent: boolean; to: string } }>(`/v1/candidates/${encodeURIComponent(candidateId)}/email`, { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  list: (candidateId: string) => request<{ data: CandidateEmail[] }>(`/v1/candidates/${encodeURIComponent(candidateId)}/emails`).then((result) => result.data),
};

// ── Repeating schedules and availability ────────────────────────────────────
/** ISO weekday: 1 is Monday, 7 is Sunday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export interface Schedule {
  id: string; participantId: string; participantName: string; participantStatus: string;
  days: number[]; startTime: string; endTime: string; everyWeeks: 1 | 2; startsOn: string; endsOn?: string;
  location: string; notes: string; supportRateId?: string; supportRateName?: string; preferredEmployeeId?: string; preferredWorkerName?: string; paused: boolean;
  /** In words: "Tue and Thu, 9:00 am to 12:00 pm, every week". */
  summary: string; nextDates: string[]; skips: string[]; upcoming: number; createdAt: string; updatedAt: string;
}
export interface ScheduleInput { participantId: string; days: number[]; startTime: string; endTime: string; everyWeeks: 1 | 2; startsOn: string; endsOn?: string | null; location: string; notes: string; supportRateId?: string | null; preferredEmployeeId?: string | null; paused?: boolean }
export interface BuiltShift { shiftId?: string; scheduleId: string; participantName: string; occursOn: string; startsAt: string; endsAt: string; workerName?: string; why?: string }
export interface BuildResult { dryRun: boolean; weeks: number; status: "draft" | "published"; schedules: number; count: number; open: number; shifts: BuiltShift[]; waiting: Array<{ participantName: string; reason: string }>; endingSoon: Array<{ participantName: string; summary: string; endsOn: string }> }
export interface RosterSettings { buildWeeks: number; buildStatus: "draft" | "published" }
export const schedulesApi = {
  list: (participantId?: string) => data(request<{ data: Schedule[] }>(`/v1/schedules${participantId ? `?participantId=${participantId}` : ""}`)),
  create: (input: ScheduleInput & { buildNow?: boolean }) => data(request<{ data: { schedule: Schedule; built?: { created: number; open: number; weeks: number; status: "draft" | "published"; notes: string[] } } }>("/v1/schedules", { method: "POST", body: JSON.stringify(input) })),
  update: (id: string, input: Partial<Omit<ScheduleInput, "participantId">> & { applyToFuture?: boolean }) => data(request<{ data: { schedule: Schedule; moved: number; removed: number; added: number } }>(`/v1/schedules/${id}`, { method: "PATCH", body: JSON.stringify(input) })),
  remove: (id: string, removeFuture: boolean) => data(request<{ data: { deleted: boolean; cancelled: number } }>(`/v1/schedules/${id}?removeFuture=${removeFuture}`, { method: "DELETE" })),
  skip: (id: string, occursOn: string) => data(request<{ data: { skipped: boolean; cancelled: number } }>(`/v1/schedules/${id}/skip`, { method: "POST", body: JSON.stringify({ occursOn }) })),
  unskip: (id: string, occursOn: string) => data(request<{ data: { restored: number; added: number } }>(`/v1/schedules/${id}/skip/${occursOn}`, { method: "DELETE" })),
  build: (input: { scheduleId?: string; dryRun?: boolean } = {}) => data(request<{ data: BuildResult }>("/v1/schedules/build", { method: "POST", body: JSON.stringify(input) })),
  settings: () => data(request<{ data: RosterSettings }>("/v1/roster/settings")),
  saveSettings: (input: Partial<RosterSettings>) => data(request<{ data: RosterSettings }>("/v1/roster/settings", { method: "PATCH", body: JSON.stringify(input) })),
};
export interface AvailabilityWindow { weekday: number; starts: string; ends: string }
export interface TimeOff { id: string; startsOn: string; endsOn: string; kind: "leave" | "unavailable"; note?: string }
export interface Availability { employeeId: string; name: string; set: boolean; windows: AvailabilityWindow[]; leave: TimeOff[] }
export interface TeamAvailability extends Availability { status: string }
export interface AvailabilityWarning { shiftId: string; employeeId: string; workerName: string; startsAt: string; reason: string }
export interface WorkerMatch { id: string; name: string; firstName: string; hours: number; supportedBefore: number; availabilitySet: boolean; why: string }
export type AvailabilityChange = { windows: AvailabilityWindow[] } | { notSet: true };
export type TimeOffInput = { startsOn: string; endsOn: string; kind: "leave" | "unavailable"; note: string };
export interface TimeOffResult { id: string; clashes: Array<{ shiftId: string; startsAt: string; participantName?: string }>; availability: Availability }
export const availabilityApi = {
  mine: () => data(request<{ data: Availability }>("/v1/me/availability")),
  saveMine: (input: AvailabilityChange) => data(request<{ data: Availability }>("/v1/me/availability", { method: "PUT", body: JSON.stringify(input) })),
  addMyTimeOff: (input: TimeOffInput) => data(request<{ data: TimeOffResult }>("/v1/me/time-off", { method: "POST", body: JSON.stringify(input) })),
  removeMyTimeOff: (id: string) => data(request<{ data: Availability }>(`/v1/me/time-off/${id}`, { method: "DELETE" })),
  of: (employeeId: string) => data(request<{ data: Availability }>(`/v1/employees/${employeeId}/availability`)),
  save: (employeeId: string, input: AvailabilityChange) => data(request<{ data: Availability }>(`/v1/employees/${employeeId}/availability`, { method: "PUT", body: JSON.stringify(input) })),
  addTimeOff: (employeeId: string, input: TimeOffInput) => data(request<{ data: TimeOffResult }>(`/v1/employees/${employeeId}/time-off`, { method: "POST", body: JSON.stringify(input) })),
  removeTimeOff: (employeeId: string, id: string) => data(request<{ data: Availability }>(`/v1/employees/${employeeId}/time-off/${id}`, { method: "DELETE" })),
  team: () => data(request<{ data: TeamAvailability[] }>("/v1/availability")),
  warnings: (from?: string, to?: string) => data(request<{ data: AvailabilityWarning[] }>(`/v1/availability/warnings${from && to ? `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}` : ""}`)),
  check: (input: { employeeId: string; startsAt: string; endsAt: string; shiftId?: string; participantId?: string }) => data(request<{ data: { ok: boolean; reason?: string; availabilitySet: boolean } }>(`/v1/availability/check?${new URLSearchParams(Object.entries(input).filter(([, value]) => value) as [string, string][]).toString()}`)),
  matches: (shiftId: string) => data(request<{ data: { matches: WorkerMatch[]; skipped: Array<{ id: string; name: string; reason: string }> } }>(`/v1/shifts/${shiftId}/matches`)),
};

// ── Homes (SIL and SDA houses) ───────────────────────────────────────────────
export type HomeKind = "sil" | "sda" | "sil_sda" | "respite" | "other";
export type SdaCategory = "basic" | "improved_liveability" | "fully_accessible" | "robust" | "high_physical_support";
export type RoomState = "occupied" | "moving_out" | "vacant" | "moving_in" | "unavailable";
export type LeaseState = "none" | "active" | "ending" | "ended" | "not_started";
export type HomeNoteCategory = "general" | "maintenance" | "safety" | "handover";
export type HomeDocumentCategory = "lease" | "sda" | "safety" | "inspection" | "insurance" | "floor_plan" | "other";
export interface HomeResidency { id: string; roomId: string; roomName: string; participantId: string; participantName: string; movesInOn: string; movesOutOn?: string; moveOutReason?: string; notes?: string }
export interface HomeRoom { id: string; name: string; features: string[]; weeklyRent?: number; available: boolean; notes?: string; position: number; state: RoomState; current?: HomeResidency; next?: HomeResidency; vacantSince?: string; vacantFrom?: string }
export interface HomeSummary {
  id: string; name: string; kind: HomeKind; sdaCategory?: SdaCategory; addressLine: string; suburb: string; state: string; postcode: string; phone?: string;
  managerId?: string; managerName?: string; landlord?: string; leaseStartsOn?: string; leaseEndsOn?: string; leaseState: LeaseState; staffing?: string; features: string[];
  status: "active" | "archived"; rooms: number; occupied: number; vacant: number; movingOut: number; movingIn: number; unavailable: number; weeklyRent: number; vacantRent: number;
  residents: Array<{ participantId: string; name: string }>; openIssues: number; updatedAt: string; roomStates: RoomState[];
}
export interface HomeNote { id: string; category: HomeNoteCategory; body: string; resolvedAt?: string; authorName: string; authorUserId?: string; createdAt: string }
export interface HomeDocument { id: string; homeId: string; name: string; category: HomeDocumentCategory; contentType: string; sizeBytes: number; uploadedByName?: string; createdAt: string }
export interface Home extends HomeSummary { accessNotes?: string; roomList: HomeRoom[]; residencies: HomeResidency[]; notes: HomeNote[]; documents: HomeDocument[]; today: string }
export interface HomeInput {
  name: string; kind: HomeKind; sdaCategory?: SdaCategory | null; addressLine?: string; suburb?: string; state?: string; postcode?: string; phone?: string | null;
  managerId?: string | null; landlord?: string | null; leaseStartsOn?: string | null; leaseEndsOn?: string | null; staffing?: string | null; features?: string[]; accessNotes?: string | null;
}
export interface HomeRoomInput { name: string; features?: string[]; weeklyRent?: number | null; available?: boolean; notes?: string | null }
export interface HomeOptions { managers: Array<{ id: string; name: string; detail?: string }>; participants: Array<{ id: string; name: string; livesAt?: string }> }
export interface ParticipantHome { id: string; homeId: string; homeName: string; roomId: string; roomName: string; weeklyRent?: number; movesInOn: string; movesOutOn?: string; when: "current" | "upcoming" | "past" }
const homePath = (id: string, rest = "") => `/v1/homes/${encodeURIComponent(id)}${rest}`;
const homeData = (url: string, method: string, body?: unknown) => request<{ data: Home }>(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then((result) => result.data);
/* ── Plan budgets ─────────────────────────────────────────────────────────── */
export type BudgetGroup = "core" | "capacity" | "capital";
export type BudgetCategory = "01" | "02" | "03" | "04" | "05" | "06" | "07" | "08" | "09" | "10" | "11" | "12" | "13" | "14" | "15";
export type BudgetKey = BudgetGroup | BudgetCategory;
export type BudgetStatus = "over" | "at_risk" | "underused" | "on_track" | "not_started" | "ended" | "no_budget";
/** Money against a budget. `spent` is invoiced, `unbilled` delivered but not invoiced, `committed` booked. */
export interface BudgetFigures { allocated: number; spent: number; unbilled: number; committed: number; used: number; remaining: number; available: number; projected: number; runOutOn?: string; usedPercent: number; status: BudgetStatus }
export interface BudgetLine extends BudgetFigures { key: BudgetKey; label: string; group: BudgetGroup; note?: string }
export interface PlanBudget {
  planId: string; participantId: string; participantName: string; planNumber?: string; management: string; startsOn: string; endsOn: string; totalBudget: number; today: string;
  linesSet: boolean; unpriced: number; lines: BudgetLine[]; total: BudgetFigures;
  outside: { spent: number; unbilled: number; committed: number; categories: string[] }; unallocated: number;
}
export interface BudgetLineInput { key: BudgetKey; allocated: number; note?: string }
export const budgetsApi = {
  list: () => request<{ data: PlanBudget[]; meta: { ready: boolean; manage: boolean } }>("/v1/budgets"),
  forParticipant: (participantId: string, planId?: string) => request<{ data: PlanBudget | null; meta: { ready: boolean; manage: boolean } }>(`/v1/participants/${encodeURIComponent(participantId)}/budget${planId ? `?planId=${encodeURIComponent(planId)}` : ""}`),
  saveLines: (participantId: string, planId: string, lines: BudgetLineInput[]) => request<{ data: PlanBudget }>(`/v1/participants/${encodeURIComponent(participantId)}/plans/${encodeURIComponent(planId)}/budget`, { method: "PUT", body: JSON.stringify({ lines }) }).then((result) => result.data),
};

// ── Policies and procedures (document control) ──
export type DocumentKind = "policy" | "procedure" | "form" | "guide" | "plan" | "other";
export type DocumentArea = "governance" | "rights" | "supports" | "environment" | "workforce" | "incidents" | "risk" | "clinical" | "privacy" | "other";
export type DocumentAudience = "everyone" | "roles" | "people" | "nobody";
export type DocumentStatus = "draft" | "active" | "archived";
export type DocumentReviewState = "not_set" | "overdue" | "due_soon" | "ok";
export type DocumentReadState = "acknowledged" | "overdue" | "to_read" | "not_needed";
export interface DocumentVersion { id: string; versionNo: number; status: "draft" | "published" | "superseded"; changeSummary?: string; needsAcknowledgement: boolean; fileName: string; contentType: string; sizeBytes: number; uploadedByName?: string; createdAt: string; publishedAt?: string; publishedByName?: string }
export interface ControlledDocument {
  id: string; reference: string; title: string; kind: DocumentKind; area: DocumentArea; summary?: string; status: DocumentStatus;
  ownerId?: string; ownerName?: string; reviewMonths: number; nextReviewOn?: string; lastReviewedOn?: string; reviewState: DocumentReviewState;
  audience: DocumentAudience; audienceRoles: Role[]; audienceUserIds: string[]; acknowledgeWithinDays: number;
  current?: { id: string; versionNo: number; fileName: string; sizeBytes: number; needsAcknowledgement: boolean; publishedAt: string };
  draft?: { id: string; versionNo: number; fileName: string; sizeBytes: number; needsAcknowledgement: boolean; changeSummary?: string };
  required?: { versionNo: number; publishedAt: string };
  readers: { required: number; acknowledged: number; opened: number; overdue: number; percent: number }; updatedAt: string;
}
export interface DocumentReader { userId: string; name: string; role: Role; state: DocumentReadState; openedAt?: string; acknowledgedAt?: string; acknowledgedVersionNo?: number; dueAt?: string }
export interface ControlledDocumentDetail extends ControlledDocument { versions: DocumentVersion[]; people: DocumentReader[]; createdByName?: string; createdAt: string; today: string }
export interface MyDocument extends Pick<ControlledDocument, "id" | "reference" | "title" | "kind" | "area" | "summary" | "ownerName" | "current" | "nextReviewOn"> { mine: boolean; state: DocumentReadState; openedAt?: string; acknowledgedAt?: string; dueAt?: string }
export interface DocumentInput {
  title: string; kind: DocumentKind; area: DocumentArea; reference?: string; summary?: string | null; ownerId?: string | null; reviewMonths: number;
  audience: DocumentAudience; audienceRoles: Role[]; audienceUserIds: string[]; acknowledgeWithinDays: number; nextReviewOn?: string | null;
}
const documentPath = (id: string, rest = "") => `/v1/documents/${encodeURIComponent(id)}${rest}`;
export const documentsApi = {
  access: () => request<{ data: { read: boolean; manage: boolean; ready: boolean; emailReady: boolean } }>("/v1/documents/access").then((result) => result.data),
  list: () => request<{ data: ControlledDocument[]; meta: { today: string; manage: boolean } }>("/v1/documents"),
  mine: () => request<{ data: MyDocument[]; meta: { today: string } }>("/v1/documents/mine"),
  get: (id: string) => request<{ data: ControlledDocumentDetail }>(documentPath(id)).then((result) => result.data),
  options: () => request<{ data: { people: Array<{ userId: string; name: string; role: Role }>; references: string[] } }>("/v1/documents/options").then((result) => result.data),
  create: (input: Omit<DocumentInput, "nextReviewOn">) => request<{ data: ControlledDocumentDetail }>("/v1/documents", { method: "POST", body: JSON.stringify(input) }).then((result) => result.data),
  update: (id: string, input: Partial<DocumentInput>) => request<{ data: ControlledDocumentDetail }>(documentPath(id), { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  remove: (id: string) => request<void>(documentPath(id), { method: "DELETE" }),
  uploadVersion: (id: string, file: File, fields: { changeSummary?: string; needsAcknowledgement: boolean }, onProgress?: (share: number) => void) =>
    uploadFile<ControlledDocumentDetail>(documentPath(id, "/versions"), file, { ...(fields.changeSummary ? { changeSummary: fields.changeSummary } : {}), needsAcknowledgement: String(fields.needsAcknowledgement) }, onProgress),
  discardDraft: (id: string) => request<{ data: ControlledDocumentDetail }>(documentPath(id, "/draft"), { method: "DELETE" }).then((result) => result.data),
  publish: (id: string, input: { nextReviewOn?: string; notify: boolean }) => request<{ data: ControlledDocumentDetail; meta: { emailed: number; emailFailed: number } }>(documentPath(id, "/publish"), { method: "POST", body: JSON.stringify(input) }),
  reviewed: (id: string, nextReviewOn?: string) => request<{ data: ControlledDocumentDetail }>(documentPath(id, "/reviewed"), { method: "POST", body: JSON.stringify(nextReviewOn ? { nextReviewOn } : {}) }).then((result) => result.data),
  archive: (id: string, archived: boolean) => request<{ data: ControlledDocumentDetail }>(documentPath(id, "/archive"), { method: "POST", body: JSON.stringify({ archived }) }).then((result) => result.data),
  remind: (id: string) => request<{ data: { sent: number; failed: number } }>(documentPath(id, "/remind"), { method: "POST" }).then((result) => result.data),
  acknowledge: (id: string) => request<{ data: { versionId: string; versionNo: number; acknowledgedAt: string } }>(documentPath(id, "/acknowledge"), { method: "POST" }).then((result) => result.data),
  download: (id: string, versionId: string) => downloadFile(documentPath(id, `/versions/${encodeURIComponent(versionId)}/download`)),
  evidence: (id: string) => downloadFile(documentPath(id, "/acknowledgements.csv")),
};

export const homesApi = {
  access: () => request<{ data: { read: boolean; manage: boolean; ready: boolean } }>("/v1/homes/access").then((result) => result.data),
  list: (status: "active" | "archived" | "all" = "active") => request<{ data: HomeSummary[]; meta: { today: string } }>(`/v1/homes?status=${status}`).then((result) => ({ items: result.data, today: result.meta.today })),
  get: (id: string) => request<{ data: Home }>(homePath(id)).then((result) => result.data),
  options: () => request<{ data: HomeOptions }>("/v1/homes/options").then((result) => result.data),
  forParticipant: (participantId: string) => request<{ data: ParticipantHome[] }>(`/v1/participants/${encodeURIComponent(participantId)}/homes`).then((result) => result.data),
  create: (input: HomeInput & { rooms?: HomeRoomInput[] }) => homeData("/v1/homes", "POST", input),
  change: (id: string, change: Partial<HomeInput> & { status?: "active" | "archived" }) => homeData(homePath(id), "PATCH", change),
  addRoom: (id: string, room: HomeRoomInput) => homeData(homePath(id, "/rooms"), "POST", room),
  changeRoom: (id: string, roomId: string, change: Partial<HomeRoomInput>) => homeData(homePath(id, `/rooms/${roomId}`), "PATCH", change),
  removeRoom: (id: string, roomId: string) => homeData(homePath(id, `/rooms/${roomId}`), "DELETE"),
  moveIn: (id: string, input: { roomId: string; participantId: string; movesInOn: string; movesOutOn?: string | null; notes?: string | null }) => homeData(homePath(id, "/residencies"), "POST", input),
  changeStay: (id: string, residencyId: string, change: { movesInOn?: string; movesOutOn?: string | null; moveOutReason?: string | null; notes?: string | null }) => homeData(homePath(id, `/residencies/${residencyId}`), "PATCH", change),
  removeStay: (id: string, residencyId: string) => homeData(homePath(id, `/residencies/${residencyId}`), "DELETE"),
  addNote: (id: string, note: { category: HomeNoteCategory; body: string }) => homeData(homePath(id, "/notes"), "POST", note),
  resolveNote: (id: string, noteId: string, resolved: boolean) => homeData(homePath(id, `/notes/${noteId}`), "PATCH", { resolved }),
  removeNote: (id: string, noteId: string) => homeData(homePath(id, `/notes/${noteId}`), "DELETE"),
  upload: (id: string, file: File, category: HomeDocumentCategory, onProgress?: (share: number) => void) => uploadFile<HomeDocument>(homePath(id, "/documents"), file, { category }, onProgress),
  download: (id: string, documentId: string) => downloadFile(homePath(id, `/documents/${documentId}/download`)),
  removeDocument: (id: string, documentId: string) => request<void>(homePath(id, `/documents/${documentId}`), { method: "DELETE" }),
};

// ── Leads ──
export type LeadStage = "new" | "contacted" | "qualified" | "intake" | "waitlist" | "won" | "lost";
export type LeadChannel = "email" | "web_form" | "meta" | "google_ads" | "phone" | "referral" | "walk_in" | "other";
export type LeadRelationship = "self" | "family" | "support_coordinator" | "plan_manager" | "health_professional" | "other" | "unknown";
export type LeadFunding = "ndia" | "plan" | "self" | "private" | "unknown";
export type LeadStart = "now" | "month" | "later" | "unknown";
export type LeadTemperature = "hot" | "warm" | "cold";
export type LeadSourceKind = "mailbox" | "web_form" | "meta" | "google_ads" | "webhook";
export interface LeadFacts {
  contactName: string; contactEmail?: string; contactPhone?: string; relationship: LeadRelationship; participantName: string; ndisNumber?: string; funding: LeadFunding; planManager?: string;
  services: string[]; suburb?: string; postcode?: string; state?: string; hoursPerWeek?: number; startTiming: LeadStart; needs: string;
}
export interface LeadScoreReason { label: string; points: number; max: number }
export interface LeadSummary extends LeadFacts {
  id: string; channel: LeadChannel; stage: LeadStage; sourceId?: string; sourceName?: string; summary: string; triagedBy: "ai" | "rules" | "person"; score: number; scoreReasons: LeadScoreReason[]; temperature: LeadTemperature;
  campaign?: string; ownerUserId?: string; ownerName?: string; nextAction?: string; nextActionOn?: string; lostReason?: string; participantId?: string; firstResponseAt?: string; lastInboundAt?: string; lastOutboundAt?: string;
  followUpsSent: number; receivedAt: string; updatedAt: string; drafts: number; unanswered: boolean; lastMessage?: string; respondBy?: string;
}
export interface LeadMessage {
  id: string; leadId: string; direction: "in" | "out" | "internal"; kind: "email" | "form" | "call" | "sms" | "note"; status: "received" | "draft" | "sent" | "failed" | "logged" | "discarded"; purpose: "reply" | "follow_up" | "other";
  subject: string; body: string; fromAddress?: string; toAddress?: string; aiDrafted: boolean; sentVia?: "mailbox" | "provider" | "demo"; error?: string; authorName?: string; approvedByName?: string; approvedAt?: string; sentAt?: string; createdAt: string;
}
export interface Lead extends LeadSummary { messages: LeadMessage[]; stages: Array<{ from?: LeadStage; to: LeadStage; byName?: string; at: string }>; canSendFromMailbox: boolean }
export interface LeadSettings { services: string[]; serviceArea: string[]; respondWithinHours: number; followUpAfterDays: number; maxFollowUps: number; signature: string; replyGuidance: string; aiMonthlyLimit: number }
export interface LeadSource {
  id: string; kind: LeadSourceKind; name: string; enabled: boolean; mailboxId?: string; mailboxAddress?: string; mailboxOwner?: string; mailboxStatus?: string; mailboxProvider?: string;
  settings: {
    pageId?: string; pageName?: string; intro?: string; hasPageToken?: boolean; demo?: boolean; connectionId?: string; forms?: Array<{ id: string; name: string; status: string; leads?: number }>;
    import?: { status: "running" | "done" | "failed"; added: number; days: number; at?: string; error?: string };
  }; lastCheckedAt?: string; lastLeadAt?: string; lastError?: string; leads: number; won: number; createdAt: string;
  urls?: { form?: string; submit?: string; webhook?: string; key?: string; verifyToken?: string };
}
export interface LeadSources { sources: LeadSource[]; mailboxes: Array<{ id: string; address: string; provider: string; status: string; used: boolean }>; meta: { configured: boolean; mode: MetaMode }; ai: boolean; emailReady: boolean }
export type MetaMode = "live" | "demo" | "off";
export type SpendPlatform = "meta" | "google_ads" | "other";
/** `chosen`: the business said it's its own, so its spend counts. */
export interface MetaAdAccount { id: string; name: string; currency?: string; chosen?: boolean }
export interface MetaStatus {
  mode: MetaMode; missing: string[];
  connection?: {
    mode: "live" | "demo"; accountName: string; status: "active" | "expired"; lastError?: string; tokenExpiresAt?: string; spendSyncedAt?: string; connectedAt: string;
    adAccounts: MetaAdAccount[]; pages: Array<{ id: string; name: string; category?: string; sourceId?: string; enabled: boolean; error?: string }>;
  };
}
export interface LeadHealth {
  broken: Array<{ id: string; name: string; kind: LeadSourceKind; reason: string }>;
  facebook?: { status: "active" | "expired"; reason?: string; expiresAt?: string; demo: boolean };
  ai?: { used: number; limit: number; overLimit: number };
}
export interface ManualSpend { id: string; platform: SpendPlatform; campaign?: string; month: string; cents: number }
export interface LeadReport {
  days: number; sources: Array<{ name: string; channel: LeadChannel; leads: number; won: number; lost: number; averageScore: number; medianMinutes?: number }>;
  stages: Partial<Record<LeadStage, number>>; reached: Partial<Record<LeadStage, number>>; lostReasons: Array<{ reason: string; count: number }>;
  speed: { medianMinutes?: number; answered: number; total: number; withinHour: number }; weekly: Array<{ week: string; leads: number; won: number }>;
  spend?: { platforms: Array<{ platform: SpendPlatform; cents: number; leads: number; won: number }>; campaigns: Array<{ platform: SpendPlatform; campaign: string; cents: number; clicks: number; leads: number; won: number }> };
}
export type LeadChange = Partial<LeadFacts> & { stage?: LeadStage; ownerUserId?: string | null; nextAction?: string | null; nextActionOn?: string | null; lostReason?: string | null; summary?: string };
const leadPath = (id: string, rest = "") => `/v1/leads/${encodeURIComponent(id)}${rest}`;
const leadCall = <T>(url: string, method: string, body?: unknown) => request<{ data: T }>(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }).then((result) => result.data);
export const leadsApi = {
  access: () => leadCall<{ read: boolean; manage: boolean; link: boolean; ready: boolean; ai: boolean; emailReady: boolean }>("/v1/leads/access", "GET"),
  list: (stage: LeadStage | "open" | "all" = "all") => leadCall<{ items: LeadSummary[]; settings: { respondWithinHours: number } }>(`/v1/leads?stage=${stage}`, "GET"),
  get: (id: string) => leadCall<Lead>(leadPath(id), "GET"),
  options: () => leadCall<{ owners: Array<{ id: string; name: string }>; services: Array<{ value: string; label: string }>; lostReasons: string[] }>("/v1/leads/options", "GET"),
  report: (days = 90) => leadCall<LeadReport>(`/v1/leads/report?days=${days}`, "GET"),
  settings: () => leadCall<LeadSettings>("/v1/leads/settings", "GET"),
  saveSettings: (input: LeadSettings) => leadCall<LeadSettings>("/v1/leads/settings", "PUT", input),
  create: (input: Partial<LeadFacts> & { channel: LeadChannel; notes: string }) => leadCall<Lead>("/v1/leads", "POST", input),
  change: (id: string, change: LeadChange) => leadCall<Lead>(leadPath(id), "PATCH", change),
  remove: (id: string) => request<void>(leadPath(id), { method: "DELETE" }),
  reread: (id: string) => leadCall<Lead>(leadPath(id, "/reread"), "POST"),
  convert: (id: string) => leadCall<{ participantId: string; lead: Lead }>(leadPath(id, "/convert"), "POST"),
  addMessage: (id: string, input: { kind: "note" | "call" | "sms" | "email"; direction?: "in" | "out"; subject?: string; body: string }) => leadCall<{ id: string; lead: Lead }>(leadPath(id, "/messages"), "POST", input),
  draft: (id: string, input: { purpose: "reply" | "follow_up"; instruction?: string }) => leadCall<{ id: string; lead: Lead }>(leadPath(id, "/draft"), "POST", input),
  editDraft: (id: string, messageId: string, input: { subject: string; body: string; toAddress?: string }) => leadCall<Lead>(leadPath(id, `/messages/${messageId}`), "PATCH", input),
  send: (id: string, messageId: string) => leadCall<{ via: "mailbox" | "provider" | "demo"; lead: Lead }>(leadPath(id, `/messages/${messageId}/send`), "POST"),
  discard: (id: string, messageId: string) => leadCall<Lead>(leadPath(id, `/messages/${messageId}`), "DELETE"),
  sources: () => leadCall<LeadSources>("/v1/leads/sources", "GET"),
  addSource: (input: { kind: LeadSourceKind; name: string; mailboxId?: string; pageId?: string; pageToken?: string; intro?: string }) => leadCall<LeadSource>("/v1/leads/sources", "POST", input),
  changeSource: (id: string, input: { name?: string; enabled?: boolean; rotateToken?: boolean; pageId?: string; pageToken?: string; intro?: string }) => leadCall<LeadSource>(`/v1/leads/sources/${encodeURIComponent(id)}`, "PATCH", input),
  removeSource: (id: string) => request<void>(`/v1/leads/sources/${encodeURIComponent(id)}`, { method: "DELETE" }),
  checkSource: (id: string) => leadCall<LeadSource>(`/v1/leads/sources/${encodeURIComponent(id)}/check`, "POST"),
  importSource: (id: string, days: 7 | 30 | 90) => leadCall<{ started: boolean }>(`/v1/leads/sources/${encodeURIComponent(id)}/import`, "POST", { days }),
  testSource: (id: string) => leadCall<{ leadId?: string; testWith?: string }>(`/v1/leads/sources/${encodeURIComponent(id)}/test`, "POST"),
  health: () => leadCall<LeadHealth>("/v1/leads/health", "GET"),
  meta: () => leadCall<MetaStatus>("/v1/leads/meta", "GET"),
  connectMeta: () => leadCall<{ authorizeUrl: string }>("/v1/leads/meta/connect", "POST"),
  completeMeta: (hold: string) => leadCall<{ pages: number }>("/v1/leads/meta/complete", "POST", { hold }),
  addPages: (pageIds: string[], importDays: 0 | 30 | 90) => leadCall<{ sources: LeadSource[]; problems: string[] }>("/v1/leads/meta/pages", "POST", { pageIds, importDays }),
  disconnectMeta: (removeSamples: boolean) => leadCall<{ sampleLeadsRemoved: number }>(`/v1/leads/meta?removeSamples=${removeSamples}`, "DELETE"),
  syncSpend: () => leadCall<{ rows: number }>("/v1/leads/meta/sync", "POST"),
  chooseAdAccounts: (ids: string[]) => leadCall<{ adAccounts: MetaAdAccount[] }>("/v1/leads/meta/ad-accounts", "PUT", { ids }),
  sampleExpiry: () => request<void>("/v1/leads/meta/sample-expiry", { method: "POST" }),
  spend: () => leadCall<ManualSpend[]>("/v1/leads/spend", "GET"),
  addSpend: (input: { platform: SpendPlatform; campaign?: string; month: string; amount: number }) => leadCall<ManualSpend[]>("/v1/leads/spend", "POST", input),
  removeSpend: (id: string) => leadCall<ManualSpend[]>(`/v1/leads/spend/${encodeURIComponent(id)}`, "DELETE"),
};

// ── AI credits ──
export type AiFeature = "sage" | "bots" | "news" | "notes" | "writing" | "leads" | "recruitment" | "imports";
export interface AiFeatureRule { on: boolean; limit: number | null }
export interface AiCreditPack { id: "small" | "medium" | "large"; credits: number; priceAud: number }
export interface AiCreditSettings { hardStop: boolean; monthlyCap: number | null; features: Record<AiFeature, AiFeatureRule>; sageDailyPerPerson: number | null; botLimits: Record<string, number>; autoTopUp: boolean; autoTopUpPack: AiCreditPack["id"]; alertEmails: boolean; cardSaved: boolean; updatedAt?: string }
export interface AiForecast { projected: number; perDay: number; botsPerMonth: number; runsOutOn?: string; withinPlan: boolean }
export interface AiCreditsBrief {
  plan: { key: string; name: string; credits: number }; used: number; planLeft: number; topUpsLeft: number; available: number; percent: number; status: "ok" | "low" | "used_up"; hardStop: boolean;
  month: { key: string; resetsAt: string; resetsOn: string; daysLeft: number }; forecast?: AiForecast;
}
export interface AiCreditsOverview extends Omit<AiCreditsBrief, "month" | "forecast"> {
  month: { key: string; startsAt: string; resetsAt: string; resetsOn: string; daysLeft: number }; over: number; monthlyCap: number | null; forecast: AiForecast;
  byFeature: Array<{ feature: AiFeature; label: string; detail: string; credits: number; uses: number; rule: AiFeatureRule }>;
  byBot: Array<{ id: string; name: string; kind: string; enabled: boolean; schedule: string; credits: number; runs: number; perRun: number; measured: boolean; perMonth: number; limit: number | null }>;
  byPerson: Array<{ userId: string; name: string; credits: number; uses: number; today: number }>;
  daily: Array<{ date: string; credits: number }>;
  recent: Array<{ id: string; at: string; feature: AiFeature; label: string; credits: number; who?: string }>;
  purchases: Array<{ id: string; pack: string; credits: number; used: number; left: number; priceAud: number; source: "stripe" | "test" | "auto" | "grant"; createdAt: string; expiresAt: string; expired: boolean; purchasedBy?: string }>;
  packs: AiCreditPack[]; buying: "stripe" | "test" | "off"; settings?: AiCreditSettings; canManage: boolean;
}
export interface AiBotEstimates { bots: Array<{ id: string; perRun: number; perMonth: number; measured: boolean; used: number }>; projected: number; botsPerMonth: number; allowance: number; available: number; used: number; remainingShare: number }
export type AiCreditSettingsInput = Partial<Omit<AiCreditSettings, "features" | "botLimits" | "cardSaved" | "updatedAt">> & { features?: Partial<Record<AiFeature, AiFeatureRule>>; botLimits?: Record<string, number | null> };
export const aiUsageApi = {
  overview: () => request<{ data: AiCreditsOverview }>("/v1/ai-usage").then((result) => result.data),
  summary: () => request<{ data: AiCreditsBrief }>("/v1/ai-usage/summary").then((result) => result.data),
  bots: () => request<{ data: AiBotEstimates }>("/v1/ai-usage/bots").then((result) => result.data),
  saveSettings: (input: AiCreditSettingsInput) => request<{ data: AiCreditsOverview }>("/v1/ai-usage/settings", { method: "PATCH", body: JSON.stringify(input) }).then((result) => result.data),
  purchase: (pack: AiCreditPack["id"]) => request<{ data: { mode: "stripe"; url: string } | { mode: "test"; credits: number } }>("/v1/ai-usage/purchase", { method: "POST", body: JSON.stringify({ pack }) }).then((result) => result.data),
};

export type BillingPlanKey = "starter" | "growth" | "scale";
export interface BillingOverview {
  state: "trial" | "active" | "past_due" | "lapsed"; mode: "stripe" | "test" | "off";
  trial: { endsAt: string; daysLeft: number; days: number };
  plan?: { key: BillingPlanKey; name: string; interval: "month" | "year" };
  seats: number; billedSeats: number; minimumStaff: number; total?: number; renewsAt?: string; cancelAtPeriodEnd: boolean; aiCredits: number;
  canManageCard: boolean; canManage: boolean; yearlyMonths: number;
  plans: Array<{ key: BillingPlanKey; name: string; monthly: number; yearly: number; creditsPerStaff: number }>;
}
/** The business's plan: where it stands, choosing or changing a plan (Stripe Checkout), and Stripe's card and invoice page. */
/** The "Get set up" checklist for new businesses (owners and administrators). */
export const onboardingApi = {
  get: () => request<{ data: Onboarding }>("/v1/onboarding").then((result) => result.data),
  act: (choice: OnboardingAction) => request<{ data: Onboarding }>("/v1/onboarding", { method: "POST", body: JSON.stringify(choice) }).then((result) => result.data),
};

export const billingApi = {
  overview: () => request<{ data: BillingOverview }>("/v1/billing").then((result) => result.data),
  choose: (plan: BillingPlanKey, interval: "month" | "year") => post<{ url?: string; changed?: boolean }>("/v1/billing/choose", { plan, interval }),
  portal: () => post<{ url: string }>("/v1/billing/portal"),
};
