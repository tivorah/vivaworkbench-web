export type Page =
  | "dashboard"
  | "notifications"
  | "bots"
  | "trash"
  // Who did what, and when, across the business (owners, administrators, compliance and auditors).
  | "audit"
  | "participants"
  | "roster"
  | "people"
  | "recruitment"
  | "compliance"
  | "finance"
  | "reports"
  | "settings"
  // Prototype-only destinations remain typed while their code is retired. They
  // are deliberately absent from production navigation and command search.
  | "goals"
  | "analytics"
  | "inbox"
  | "integrations"
  | "access"
  // Worker's own shifts (clock in/out, notes) and the reviewers' shift-note queue.
  | "shifts"
  | "notes"
  // Incident reports: anyone who works shifts can report; compliance reviews them.
  | "incidents"
  // SIL and SDA homes: rooms, who lives where, leases, notes and documents.
  | "homes"
  // NDIS plan budgets: each plan's money by support category, how fast it is going and when it runs out.
  | "budgets"
  // Policies and procedures: the register, versions, reviews, and who has read and acknowledged what.
  | "documents"
  // Enquiries from people who may become participants, and the conversation with each.
  | "leads";
export type CandidateStage = "applied" | "screening" | "interview" | "offer" | "hired" | "rejected" | "withdrawn";

export type Role = "owner" | "administrator" | "hr_manager" | "roster_coordinator" | "compliance_manager" | "finance_officer" | "support_worker" | "auditor";
export type PermissionResource = "organisation" | "access" | "workforce" | "recruitment" | "participants" | "leads" | "roster" | "shift_notes" | "finance" | "integrations" | "compliance" | "reports" | "audit" | "ai_usage";
/** Effective permissions: resource → allowed actions. Navigation is decided from this, never from role names. */
export type PermissionMap = Partial<Record<PermissionResource, string[]>>;
/**
 * The signed-in person. `role` is the built-in role that scopes records (a custom role reports its base role);
 * `roleName` is what people see. The demo (mock) principal has no `permissions`, so access falls back to the role.
 */
export interface Principal { id: string; email: string; firstName: string; lastName: string; role: string; roleName?: string; customRoleId?: string | null; permissions?: PermissionMap; organisation: { id: string; name: string; slug: string }; }

export interface AccessCatalogue {
  resources: Array<{ key: PermissionResource; label: string; description: string; actions: Array<{ key: string; label: string }> }>;
  builtInRoles: Array<{ role: Role; name: string; description: string; permissions: PermissionMap }>;
  customBaseRoles: Array<{ role: Role; name: string; scope: string }>;
}
export interface AccessMember { userId: string; email: string; firstName: string; lastName: string; role: Role; customRole?: { id: string; name: string }; status: "active" | "suspended"; joinedAt: string; lastLoginAt?: string; }
export interface CustomRole { id: string; name: string; description: string; baseRole: Role; permissions: PermissionMap; memberCount: number; createdAt: string; updatedAt: string; }
export interface PendingInvitation { id: string; email: string; role: Role; customRole?: { id: string; name: string }; invitedBy?: string; expiresAt: string; createdAt: string; }
export interface CreatedInvitation { id: string; email: string; role: Role; expiresAt: string; roleName: string; acceptUrl: string; }
export interface InvitationPreview { organisationName: string; email: string; roleName: string; expiresAt: string; }

export type Wellbeing = "great" | "good" | "okay" | "low" | "distressed";
export type ShiftNoteStatus = "submitted" | "approved" | "returned";
export type ShiftNoteSource = "manual" | "ai_assisted" | "voice";
export interface ShiftNote {
  id: string; shiftId: string; participantId: string; participantName: string; authorUserId?: string; authorName?: string;
  kind: "progress" | "completion"; body: string; wellbeing?: Wellbeing; goals?: string;
  incidentOccurred: boolean; source: ShiftNoteSource; transcript?: string;
  hasAudio: boolean; audioContentType?: string; audioSizeBytes?: number; audioDurationSeconds?: number;
  status: ShiftNoteStatus; reviewedByName?: string; reviewedAt?: string; reviewComment?: string;
  shiftStartsAt: string; shiftEndsAt: string; createdAt: string; updatedAt: string;
  /** The incident report this note is linked to, by number. */
  incident?: { id: string; number: string } | null;
}
export interface Paged<T> { data: T[]; meta: { total: number; limit: number; offset: number } }
export type ApplyLevel = "required" | "optional" | "off";
/** What applicants are asked for on a job: each of resume and cover letter is required, optional or not asked. */
export interface ApplySettings { resume: ApplyLevel; coverLetter: ApplyLevel }
export interface CandidateDocument { id: string; candidateId: string; kind: "resume" | "cover_letter"; fileName: string; contentType: string; sizeBytes: number; createdAt: string; text?: string }
export interface Job { id: string; title: string; location: string; employmentType: string; description: string; status: "draft" | "open" | "paused" | "closed"; createdAt: string; channels?: string[]; apply?: ApplySettings; }

export interface Candidate {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  jobId?: string;
  phone?: string;
  location: string;
  stage: CandidateStage;
  score: number;
  source: string;
  notes?: string;
  createdAt: string;
}

export interface DashboardData {
  greeting: string;
  summary: string;
  widgets: Array<{ id: string; title: string; value: string; detail: string; trend?: string; tone: string }>;
  roster: Array<{ id: string; time: string; startsAt?: string; participant: string; worker: string; status: string; colour: string }>;
  attention: Array<{ id: string; title: string; detail: string; kind: string; participant?: string; startsAt?: string }>;
  /** Next-7-days roster health; absent when the role cannot read the roster. */
  pulse?: { confirmed: number; needsAction: number; coverage: number; total: number };
  /** Next seven days, today first: shifts per calendar day (`date` is YYYY-MM-DD) and how many still need a worker. */
  week?: Array<{ date: string; total: number; open: number }>;
  /** Extra widget data; each part is present only when the role can see the records behind it. */
  insights?: DashboardInsights;
  /** Tasks and appointments for the Tasks and Appointments widgets (absent until the database has them). */
  planner?: DashboardPlanner;
  /** This person's saved widget layout, when they have arranged one. */
  layout?: DashboardLayoutItem[];
  canAnnounce?: boolean;
}
export type WidgetSize = "small" | "medium" | "large";
export interface PlannerTask {
  id: string; title: string; notes?: string; dueOn?: string; assigneeId?: string; assigneeName?: string; participantId?: string; participantName?: string;
  createdById?: string; createdByName: string; doneAt?: string; doneByName?: string; createdAt: string;
}
export type AppointmentKind = "meeting" | "plan_review" | "medical" | "home_visit" | "interview" | "training" | "other";
export interface PlannerAppointment {
  id: string; title: string; kind: AppointmentKind; startsAt: string; endsAt?: string; location?: string; participantId?: string; participantName?: string;
  attendeeId?: string; attendeeName?: string; notes?: string; status: "scheduled" | "done" | "cancelled"; createdById?: string; createdByName: string; createdAt: string;
}
export interface DashboardPlanner {
  tasks: PlannerTask[]; appointments: PlannerAppointment[];
  /** Managers give out tasks, see the team's and book appointments. */
  canPlan: boolean; me: string;
  /** Who tasks and appointments can be given to (managers only), and participants to link (when the role can read them). */
  people: Array<{ id: string; name: string }>; participants: Array<{ id: string; name: string }>;
}
export interface TaskInput { title?: string; notes?: string | null; dueOn?: string | null; assigneeId?: string | null; participantId?: string | null; done?: boolean }
export interface AppointmentInput { title?: string; kind?: AppointmentKind; startsAt?: string; endsAt?: string | null; location?: string | null; participantId?: string | null; attendeeId?: string | null; notes?: string | null; status?: PlannerAppointment["status"] }
export interface DashboardLayoutItem { id: string; size?: WidgetSize }
export interface ComplianceRow { name: string; percent: number; missing: string[]; status: string; employeeId?: string; participantId?: string }
export interface DashboardInsights {
  counts?: { activeStaff?: number; onboardingStaff?: number; activeParticipants?: number; intakeParticipants?: number; incidentsThisWeek?: number; openIncidents?: number; reportablePending?: number; expiredDocuments?: number };
  workerCompliance?: { average: number; people: ComplianceRow[] };
  participantCompliance?: { average: number; people: ComplianceRow[] };
  expiring?: Array<{ id: string; employeeId: string; name: string; document: string; expiresOn: string; daysLeft: number; expired: boolean }>;
  celebrations?: Array<{ kind: "birthday" | "anniversary"; who: "worker" | "participant"; id: string; name: string; on: string; inDays: number; years?: number }>;
  plansEnding?: Array<{ participantId: string; name: string; what: string; endsOn: string; daysLeft: number }>;
  reviews?: Array<{ employeeId: string; name: string; dueOn: string; overdue: boolean; daysLeft: number }>;
  onboarding?: ComplianceRow[];
  announcements?: Array<{ id: string; title: string; body: string; pinned: boolean; authorName: string; createdAt: string }>;
}
export type CredentialKind = "ndis_worker_screening" | "ndis_orientation" | "police_check" | "wwcc" | "first_aid" | "cpr" | "drivers_licence" | "car_insurance" | "manual_handling" | "medication" | "infection_control" | "other";
export interface WorkerCredential { id: string; employeeId: string; kind: CredentialKind; label: string; reference?: string; issuedOn?: string; expiresOn?: string; createdAt: string }
export interface XeroConnection { status: "connected" | "disconnected" | "error"; organisationName?: string; lastSyncAt?: string; lastSyncStatus?: string; lastError?: string; settings: Record<string, boolean>; }
export type PlanManagement = "agency" | "plan" | "self";
export interface ParticipantPlanSummary { management: PlanManagement; startsOn: string; endsOn: string; totalBudget: number; }
export interface Participant {
  id: string; firstName: string; lastName: string; preferredName?: string; ndisNumber?: string; email?: string; phone?: string; status: "intake" | "active" | "inactive" | "exited"; criticalAlerts: string[];
  dateOfBirth?: string; communicationPreferences?: Record<string, unknown>; createdAt?: string;
  /** Only on the directory read (`include=summary`): the plan covering today (or the most recent) and the next shift that has not started. */
  currentPlan?: ParticipantPlanSummary; nextShiftAt?: string;
}
export interface ParticipantPlan extends ParticipantPlanSummary { id: string; participantId: string; planNumber?: string; createdAt: string; updatedAt: string; }
export interface ParticipantContact { id: string; participantId: string; name: string; relationship: string; email?: string; phone?: string; isPrimary: boolean; createdAt: string; }
export interface ParticipantConsent { id: string; participantId: string; purpose: string; granted: boolean; effectiveAt: string; revokedAt?: string; }
export type AgreementStatus = "draft" | "sent" | "active" | "superseded" | "ended";
export interface ServiceAgreement { id: string; participantId: string; planId?: string; version: string; status: AgreementStatus; startsOn: string; endsOn: string; signedAt?: string; signedByName?: string; createdAt: string; updatedAt: string; }
export type NoteCategory = "general" | "support" | "health" | "incident" | "family";
export interface ParticipantNote { id: string; participantId: string; authorUserId?: string; authorName?: string; category: NoteCategory; body: string; createdAt: string; }
export type DocumentCategory = "plan" | "agreement" | "assessment" | "consent" | "identity" | "report" | "other";
/** Metadata only. The file itself is fetched through the download endpoint. */
export interface ParticipantDocument { id: string; participantId: string; name: string; category: DocumentCategory; contentType: string; sizeBytes: number; uploadedBy?: string; uploadedByName?: string; createdAt: string; }
export type TimelineKind = "note" | "shift_completed" | "shift_cancelled" | "shift_upcoming" | "document" | "agreement" | "plan" | "contact" | "record";
export interface TimelineItem { id: string; kind: TimelineKind; title: string; detail: string; at: string; actor?: string; }
/** One participant's whole record. `available` is false for a section this workspace cannot serve yet or this role may not see. */
export interface ParticipantRecord {
  participant: Participant; plans: ParticipantPlan[]; contacts: ParticipantContact[]; consents: ParticipantConsent[]; agreements: ServiceAgreement[];
  documents: ParticipantDocument[]; notes: ParticipantNote[]; shifts: Shift[]; timeline: TimelineItem[];
  available: { notes: boolean; documents: boolean; shifts: boolean };
}
export interface Worker { id: string; firstName: string; lastName: string; email: string; jobTitle: string; status: string; }
export interface Shift { id: string; participantId: string; participantName: string; employeeId?: string; workerName?: string; startsAt: string; endsAt: string; status: "draft" | "published" | "in_progress" | "completed" | "cancelled"; location: string; notes: string; completionNote?: string; clockedInAt?: string; clockedOutAt?: string; updatedAt?: string; /** The repeating schedule it was made from, and the date it stands for. */ scheduleId?: string; occursOn?: string; }
export interface FinanceSnapshot { invoices: Array<{ id: string; participant: string; payer: string; period: string; amount: number; status: string; items: number }>; payroll: Array<{ id: string; employee: string; classification: string; ordinaryHours: number; overtimeHours: number; penaltyHours: number; allowances: number; grossPay: number; tax: number; superannuation: number; deductions: number; netPay: number; leaveHours: number; status: string }>; payPeriod?: { id: string; periodStart: string; periodEnd: string; paymentDate: string; status: string }; }
/** A notification derived by the API from workspace data the signed-in role may see. `id` changes when the underlying facts change. */
export interface AppNotification { id: string; kind: "roster" | "finance" | "workforce" | "bots" | "incidents" | "homes" | "leads" | "tasks" | "budgets" | "documents"; severity: "info" | "warning" | "urgent"; title: string; detail: string; page: "dashboard" | "roster" | "finance" | "people" | "notes" | "shifts" | "bots" | "incidents" | "homes" | "leads" | "settings" | "budgets" | "documents"; at: string; read: boolean; }
export interface NotificationFeed { items: AppNotification[]; unread: number; }
