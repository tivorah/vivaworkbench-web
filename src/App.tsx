import { BillingBanner } from "./features/billing/Billing";
import { flushSync } from "react-dom";
import { AuthSkeleton, BootSkeleton, PageSkeleton, PublicSkeleton, SIGNED_IN_HINT, wasSignedIn } from "./components/Skeleton";
import { useHookstate } from "@hookstate/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { LogOut,
  Archive,
  BriefcaseBusiness,
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Inbox,
  FileText,
  LayoutDashboard,
  Menu,
  Plug,
  Rocket,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Users,
  X,
} from "lucide-react";
import { Dashboard } from "./pages/Dashboard";
import { AccentPicker, applyTheme, ThemeToggle } from "./components/ThemeToggle";
import { PublicShell } from "./components/PublicShell";
import { TopProgress } from "./components/TopProgress";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { ShiftOffers } from "./features/offers/ShiftOffers";
import { ReadUpSheet, SidebarBots } from "./features/bots/BotCrew";
import { CareersSkeleton } from "./features/jobs/JobCard";
import { WorkspaceSwitcher } from "./features/workspaces/WorkspaceSwitcher";
import { NotificationBell } from "./features/notifications/NotificationBell";
import { ProviderHome } from "./pages/ProviderHome";
import type { PublicPageId } from "./pages/PublicPage";
import { api, isMockMode } from "./api";
import { ApiError, liveApi } from "./liveApi";
import type { Page, Principal } from "./types";
import { primaryNavigation } from "./utils/content";
import { can, canAccessPage, defaultPage, displayRoleName, isFrontlineWorker } from "./config/product";
import { fetchNoteCount, noteCountKey } from "./features/shift-notes/counts";
import { poll, useLiveUpdates } from "./realtime/liveUpdates";

// Each screen is its own chunk: the first paint only downloads the shell and the page being opened.
// `chunks` is also used to fetch a screen's code ahead of the click (hover, focus, idle after sign-in).
const chunks = {
  Auth: () => import("./pages/Auth"),
  Recruitment: () => import("./pages/Recruitment"),
  AnalyticsPage: () => import("./pages/Analytics"),
  CompliancePage: () => import("./pages/Compliance"),
  FinancePage: () => import("./pages/Finance"),
  IntegrationsPage: () => import("./pages/Integrations"),
  PeoplePage: () => import("./pages/People"),
  RosterPage: () => import("./pages/Roster"),
  ParticipantDirectory: () => import("./pages/ParticipantDirectory"),
  AccessManagement: () => import("./pages/AccessManagement"),
  InboxPage: () => import("./pages/UnifiedInbox"),
  ContextAssistant: () => import("./features/operations/ContextAssistant"),
  AssistantPanel: () => import("./features/assistant/AssistantPanel"),
  Careers: () => import("./pages/Careers"),
  JobBoard: () => import("./pages/JobBoard"),
  PerformanceGoals: () => import("./pages/PerformanceGoals"),
  Reports: () => import("./pages/Reports"),
  Settings: () => import("./pages/Settings"),
  LiveParticipants: () => import("./pages/LiveParticipants"),
  LiveRoster: () => import("./pages/LiveRoster"),
  LivePeople: () => import("./pages/LivePeople"),
  LiveFinance: () => import("./pages/LiveFinance"),
  LiveSettings: () => import("./pages/LiveSettings"),
  PublicPage: () => import("./pages/PublicPage"),
  SagePage: () => import("./pages/SagePage"),
  StoryPage: () => import("./pages/StoryPage"),
  NotificationsPage: () => import("./features/notifications/NotificationsPage"),
  BotsPage: () => import("./features/bots/BotsPage"),
  TrashPage: () => import("./features/trash/TrashPage"),
  AuditLogPage: () => import("./features/audit/AuditLogPage"),
  IncidentsPage: () => import("./features/incidents/IncidentsPage"),
  HomesPage: () => import("./features/homes/HomesPage"),
  BudgetsPage: () => import("./features/budgets/BudgetsPage"),
  DocumentsPage: () => import("./features/documents/DocumentsPage"),
  LeadsPage: () => import("./features/leads/LeadsPage"),
  NdisPage: () => import("./pages/NdisPage"),
  ProductPage: () => import("./pages/ProductPage"),
  SecurityPage: () => import("./pages/SecurityPage"),
  LiveAccess: () => import("./pages/LiveAccess"),
  MyShifts: () => import("./pages/MyShifts"),
  ShiftNotesReview: () => import("./pages/ShiftNotesReview"),
  AcceptInvitation: () => import("./pages/AcceptInvitation"),
  JoinWithCode: () => import("./pages/JoinWithCode"),
  ResetPassword: () => import("./pages/ResetPassword"),
  LegalPage: () => import("./pages/legal/LegalPage"),
};
const Auth = lazy(() => chunks.Auth().then((module) => ({ default: module.Auth })));
const Recruitment = lazy(() => chunks.Recruitment().then((module) => ({ default: module.Recruitment })));
const AnalyticsPage = lazy(() => chunks.AnalyticsPage().then((module) => ({ default: module.AnalyticsPage })));
const CompliancePage = lazy(() => chunks.CompliancePage().then((module) => ({ default: module.CompliancePage })));
const FinancePage = lazy(() => chunks.FinancePage().then((module) => ({ default: module.FinancePage })));
const IntegrationsPage = lazy(() => chunks.IntegrationsPage().then((module) => ({ default: module.IntegrationsPage })));
const PeoplePage = lazy(() => chunks.PeoplePage().then((module) => ({ default: module.PeoplePage })));
const RosterPage = lazy(() => chunks.RosterPage().then((module) => ({ default: module.RosterPage })));
const ParticipantDirectory = lazy(() => chunks.ParticipantDirectory().then((module) => ({ default: module.ParticipantDirectory })));
const AccessManagement = lazy(() => chunks.AccessManagement().then((module) => ({ default: module.AccessManagement })));
const InboxPage = lazy(() => chunks.InboxPage().then((module) => ({ default: module.InboxPage })));
const ContextAssistant = lazy(() => chunks.ContextAssistant().then((module) => ({ default: module.ContextAssistant })));
const AssistantPanel = lazy(() => chunks.AssistantPanel().then((module) => ({ default: module.AssistantPanel })));
const Careers = lazy(() => chunks.Careers().then((module) => ({ default: module.Careers })));
const JobBoard = lazy(() => chunks.JobBoard().then((module) => ({ default: module.JobBoard })));
const PerformanceGoals = lazy(() => chunks.PerformanceGoals().then((module) => ({ default: module.PerformanceGoals })));
const Reports = lazy(() => chunks.Reports().then((module) => ({ default: module.Reports })));
const Settings = lazy(() => chunks.Settings().then((module) => ({ default: module.Settings })));
const LiveParticipants = lazy(() => chunks.LiveParticipants().then((module) => ({ default: module.LiveParticipants })));
const LiveRoster = lazy(() => chunks.LiveRoster().then((module) => ({ default: module.LiveRoster })));
const LivePeople = lazy(() => chunks.LivePeople().then((module) => ({ default: module.LivePeople })));
const LiveFinance = lazy(() => chunks.LiveFinance().then((module) => ({ default: module.LiveFinance })));
const LiveSettings = lazy(() => chunks.LiveSettings().then((module) => ({ default: module.LiveSettings })));
const SecurityPage = lazy(() => chunks.SecurityPage().then((module) => ({ default: module.SecurityPage })));
const ProductPage = lazy(() => chunks.ProductPage().then((module) => ({ default: module.ProductPage })));
const NdisPage = lazy(() => chunks.NdisPage().then((module) => ({ default: module.NdisPage })));
const BotsPage = lazy(() => chunks.BotsPage().then((module) => ({ default: module.BotsPage })));
const TrashPage = lazy(() => chunks.TrashPage().then((module) => ({ default: module.TrashPage })));
const AuditLogPage = lazy(() => chunks.AuditLogPage().then((module) => ({ default: module.AuditLogPage })));
const IncidentsPage = lazy(() => chunks.IncidentsPage().then((module) => ({ default: module.IncidentsPage })));
const HomesPage = lazy(() => chunks.HomesPage().then((module) => ({ default: module.HomesPage })));
const BudgetsPage = lazy(() => chunks.BudgetsPage().then((module) => ({ default: module.BudgetsPage })));
const DocumentsPage = lazy(() => chunks.DocumentsPage().then((module) => ({ default: module.DocumentsPage })));
const LeadsPage = lazy(() => chunks.LeadsPage().then((module) => ({ default: module.LeadsPage })));
const NotificationsPage = lazy(() => chunks.NotificationsPage().then((module) => ({ default: module.NotificationsPage })));
const StoryPage = lazy(() => chunks.StoryPage().then((module) => ({ default: module.StoryPage })));
const SagePage = lazy(() => chunks.SagePage().then((module) => ({ default: module.SagePage })));
const PublicPage = lazy(() => chunks.PublicPage().then((module) => ({ default: module.PublicPage })));
const LiveAccess = lazy(() => chunks.LiveAccess().then((module) => ({ default: module.LiveAccess })));
const MyShifts = lazy(() => chunks.MyShifts().then((module) => ({ default: module.MyShifts })));
const ShiftNotesReview = lazy(() => chunks.ShiftNotesReview().then((module) => ({ default: module.ShiftNotesReview })));
const AcceptInvitation = lazy(() => chunks.AcceptInvitation().then((module) => ({ default: module.AcceptInvitation })));
const JoinWithCode = lazy(() => chunks.JoinWithCode().then((module) => ({ default: module.JoinWithCode })));
const LegalPage = lazy(() => chunks.LegalPage().then((module) => ({ default: module.LegalPage })));
const ResetPassword = lazy(() => chunks.ResetPassword().then((module) => ({ default: module.ResetPassword })));
const pageChunks: Partial<Record<Page, (keyof typeof chunks)[]>> = isMockMode
  ? { participants: ["ParticipantDirectory"], roster: ["RosterPage"], people: ["PeoplePage"], recruitment: ["Recruitment"], goals: ["PerformanceGoals"], compliance: ["CompliancePage"], finance: ["FinancePage"], analytics: ["AnalyticsPage"], reports: ["Reports"], inbox: ["InboxPage"], integrations: ["IntegrationsPage"], access: ["AccessManagement"], settings: ["Settings"] }
  : { bots: ["BotsPage"], trash: ["TrashPage"], audit: ["AuditLogPage"], participants: ["LiveParticipants"], roster: ["LiveRoster"], people: ["LivePeople"], recruitment: ["Recruitment"], goals: ["PerformanceGoals"], compliance: ["CompliancePage"], finance: ["LiveFinance"], analytics: ["AnalyticsPage"], reports: ["Reports"], inbox: ["InboxPage"], integrations: ["IntegrationsPage"], access: ["LiveAccess"], settings: ["LiveSettings"], shifts: ["MyShifts"], notes: ["ShiftNotesReview"], incidents: ["IncidentsPage"], homes: ["HomesPage"], budgets: ["BudgetsPage"], documents: ["DocumentsPage"], leads: ["LeadsPage"] };
const preloadChunks = (page: Page) => { for (const name of pageChunks[page] ?? []) void chunks[name]().catch(() => {}); };

const workspacePages: Page[] = ["dashboard", "notifications", "bots", "inbox", "trash", "audit", "analytics", "participants", "roster", "people", "recruitment", "compliance", "finance", "reports", "settings", "integrations", "access", "shifts", "notes", "incidents", "homes", "budgets", "documents", "leads"];
/** `#/invite?token=…` — the public invitation acceptance page. Undefined when the address is anything else. */
/** `#/join` — enter an access code from an employer. Public, like the invitation page. */
const readJoin = () => window.location.hash.replace(/^#\/?/, "").split("?")[0] === "join";
/** `#/reset-password?token=…` — the link in a forgot-password email. Public. */
const readResetToken = () => (window.location.hash.replace(/^#\/?/, "").split("?")[0] === "reset-password" ? new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("token") ?? "" : undefined);
const readInviteToken = () => (window.location.hash.replace(/^#\/?/, "").split("?")[0] === "invite" ? new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("token") ?? "" : undefined);

export function App() {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ["me"],
    queryFn: api.me,
    // Not signed in (401/403) shows the sign-in screen at once. A server or database hiccup is not a sign-out: try again.
    retry: (failures, error) => !(error instanceof ApiError && (error.status === 401 || error.status === 403)) && failures < 3,
    staleTime: 60_000,
  });
  // Reviewers see how many shift notes await them on the navigation item (one row fetched; `meta.total` read).
  const reviewer = Boolean(session.data) && !isMockMode && canAccessPage(session.data, "notes") && can(session.data, "shift_notes", "review");
  const awaitingQuery = useQuery({ queryKey: noteCountKey("submitted"), queryFn: () => fetchNoteCount("submitted"), enabled: reviewer, refetchInterval: poll(60_000), staleTime: 30_000 });
  // Screens refresh the moment something changes in this business (see realtime/liveUpdates).
  useLiveUpdates(isMockMode ? undefined : session.data?.organisation.id);
  const awaitingReview = reviewer ? awaitingQuery.data ?? 0 : 0;
  // Returning from an integration sign-in (e.g. Xero) lands on #/integrations?...
  // The address carries the current workspace page (#/roster, #/people …) so a reload stays where you were.
  const page = useHookstate<Page>(() => {
    const fromHash = window.location.hash.replace(/^#\/?/, "").split("?")[0] as Page;
    return workspacePages.includes(fromHash) ? fromHash : "dashboard";
  });
  // Whether the address named a workspace page when the session started. If not, the person lands on their home page
  // (My shifts for frontline workers, Home for everyone else) instead of the generic dashboard.
  const landing = useRef<"explicit" | "pending" | "done">(workspacePages.includes(window.location.hash.replace(/^#\/?/, "").split("?")[0] as Page) ? "explicit" : "pending");
  const [inviteToken, setInviteToken] = useState(readInviteToken);
  const [joining, setJoining] = useState(readJoin);
  const [resetToken, setResetToken] = useState(readResetToken);
  // Cross-fade between workspaces where the browser supports view transitions.
  const changePage = (next: Page) => {
    const doc = document as Document & { startViewTransition?: (update: () => void) => unknown };
    // Dark mode inverts the page with a root filter. Transition snapshots are painted outside that filter, so a
    // cross-fade would flash the bright, un-inverted page for a frame. Switch instantly there instead.
    const darkTheme = document.documentElement.dataset.theme === "dark";
    if (next === page.value || darkTheme || !doc.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { page.set(next); return; }
    doc.startViewTransition(() => flushSync(() => page.set(next)));
  };
  const pushPage = (next: Page) => { if (next !== page.value) history.pushState(null, "", `${window.location.pathname}${window.location.search}#/${next}`); };
  const [mobileOpen, setMobileOpen] = useState(false);
  // Sign-in and sign-up open in their own tab: #/auth?mode=login | register.
  const readAuthMode = (): "register" | "login" => (new URLSearchParams(window.location.hash.split("?")[1] ?? "").get("mode") === "login" ? "login" : "register");
  const [authMode, setAuthMode] = useState(readAuthMode);
  const openAuth = (mode: "register" | "login") => window.open(`${window.location.pathname}#/auth?mode=${mode}`, "_blank", "noopener");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem("provider-ai-sidebar-collapsed") === "true",
  );
  const [commandOpen, setCommandOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(() => new URLSearchParams(window.location.search).get("assistant") === "full");
  const [rosterCreateRequest, setRosterCreateRequest] = useState(0);
  const [assistantPrompt, setAssistantPrompt] = useState<string>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [inboxNavOpen, setInboxNavOpen] = useState(false);
  const [inboxFolder, setInboxFolder] = useState("Inbox");
  const [fontSize, setFontSize] = useState(
    () => localStorage.getItem("provider-ai-font-size-v2") || "comfortable",
  );
  const publicPages = [
    "home",
    "auth",
    "about",
    "ndis",
    "ai",
    "sage",
    "security",
    "contact",
    "privacy",
    "terms",
  ] as const;
  type PublicView = (typeof publicPages)[number];
  const readPublicView = (): PublicView => {
    const hash = window.location.hash.replace(/^#\/?/, "").split("?")[0] as PublicView;
    return publicPages.includes(hash) ? hash : "home";
  };
  const [publicView, setPublicView] = useState<PublicView>(readPublicView);
  const readCareersSlug = () => /^#\/careers\/([a-z0-9][a-z0-9-]{1,62})/.exec(window.location.hash)?.[1];
  const [careersSlug, setCareersSlug] = useState(readCareersSlug);
  const readBoard = () => window.location.hash.replace(/^#\/?/, "").split("?")[0] === "jobs";
  const [onJobBoard, setOnJobBoard] = useState(readBoard);
  const navigatePublic = (next: PublicView) => {
    window.location.hash = next === "home" ? "/" : `/${next}`;
    setPublicView(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // Sign out is instant: the screen changes straight away and the server is told in the background.
  const logout = useMutation({
    mutationFn: api.logout,
    retry: 2,
    onMutate: () => {
      try { localStorage.removeItem(SIGNED_IN_HINT); } catch { /* storage unavailable */ }
      queryClient.cancelQueries();
      queryClient.setQueryData(["me"], null);
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== "me" });
      page.set("dashboard");
      landing.current = "pending";
      setAssistantOpen(false);
      setMobileOpen(false);
      history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`);
      setPublicView("home");
      window.scrollTo({ top: 0 });
    },
  });
  // Warm the data a page needs before it is opened (on hover, and for the main pages right after sign-in),
  // so navigation shows content immediately instead of a loading state.
  const signedIn = Boolean(session.data);
  useEffect(() => {
    if (!signedIn) return;
    const timer = window.setTimeout(() => { for (const target of workspacePages) preloadChunks(target); void chunks[isMockMode ? "ContextAssistant" : "AssistantPanel"]().catch(() => {}); }, 1500);
    return () => window.clearTimeout(timer);
  }, [signedIn]);
  const prefetchPage = (target: Page) => {
    preloadChunks(target);
    if (isMockMode || !session.data || !canAccessPage(session.data, target)) return;
    const warm = (queryKey: unknown[], queryFn: () => Promise<unknown>) => { void queryClient.prefetchQuery({ queryKey, queryFn, staleTime: 30_000 }); };
    if (target === "dashboard") warm(["dashboard"], liveApi.dashboard);
    else if (target === "roster") { warm(["shifts"], () => liveApi.shifts()); if (can(session.data, "roster", "manage")) { warm(["participants"], liveApi.participants); warm(["workers"], liveApi.workers); } }
    else if (target === "people") { warm(["employees"], liveApi.employees); if (canAccessPage(session.data, "roster")) warm(["shifts"], () => liveApi.shifts()); }
    else if (target === "participants") warm(["participants", "directory"], liveApi.participantDirectory);
    else if (target === "finance") warm(["finance"], liveApi.finance);
    else if (target === "recruitment") { warm(["jobs"], api.jobs); warm(["candidates"], api.candidates); }
    else if (target === "shifts") warm(["shifts"], () => liveApi.shifts());
  };
  useEffect(() => {
    if (!session.data) return;
    const idle = window.setTimeout(() => (["roster", "participants", "people", "finance", "recruitment"] as Page[]).forEach(prefetchPage), 600);
    return () => window.clearTimeout(idle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.data?.id]);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen(true);
      }
      if (event.key === "Escape") setCommandOpen(false);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  useEffect(() => {
    if (!session.data) return;
    const current = window.location.hash.replace(/^#\/?/, "").split("?")[0];
    if (current.startsWith("careers/") || current === "jobs" || current === "invite" || current === "join" || current === "reset-password") return;
    // A signed-in person never stays on #/auth or a public route; an inaccessible page falls back to their home page.
    const home = defaultPage(session.data);
    const firstLanding = landing.current === "pending";
    landing.current = "done";
    const target = firstLanding && page.value === "dashboard" ? home : canAccessPage(session.data, page.value) ? page.value : home;
    if (target !== page.value) page.set(target);
    if (current !== target) history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/${target}`);
  }, [session.data, page.value]);
  // Dark theme belongs to the signed-in workspace only; public pages (home, sign-in, careers, job board) stay light.
  // While the session is still being checked on a device that was signed in, the loading outline is already the workspace:
  // it keeps the saved theme (as the first paint in index.html does) instead of flashing light before going dark.
  const resuming = session.isLoading && wasSignedIn() && window.location.hash.replace(/^#\/?/, "").split("?")[0] !== "auth";
  const inWorkspace = (Boolean(session.data) || resuming) && !careersSlug && !onJobBoard && !joining && inviteToken === undefined && resetToken === undefined;
  useEffect(() => {
    const apply = () => applyTheme(inWorkspace);
    apply();
    window.addEventListener("provider-theme", apply);
    window.addEventListener("storage", apply);
    return () => { window.removeEventListener("provider-theme", apply); window.removeEventListener("storage", apply); };
  }, [inWorkspace]);
  // Remember whether this device was signed in, so the next first paint shows the right outline.
  useEffect(() => {
    if (session.isLoading) return;
    try { if (session.data) localStorage.setItem(SIGNED_IN_HINT, "1"); else localStorage.removeItem(SIGNED_IN_HINT); } catch { /* storage unavailable */ }
  }, [session.isLoading, session.data]);
  useEffect(() => {
    document.documentElement.dataset.fontSize = fontSize;
    localStorage.setItem("provider-ai-font-size-v2", fontSize);
  }, [fontSize]);
  useEffect(() => {
    // The Settings page dispatches this when the text size is changed there.
    const applyFontSize = (event: Event) => setFontSize((event as CustomEvent<string>).detail);
    window.addEventListener("provider-font-size", applyFontSize);
    return () => window.removeEventListener("provider-font-size", applyFontSize);
  }, []);
  useEffect(() => {
    localStorage.setItem(
      "provider-ai-sidebar-collapsed",
      String(sidebarCollapsed),
    );
  }, [sidebarCollapsed]);
  useEffect(() => {
    const navigate = (event: Event) => {
      const detail = (event as CustomEvent<Page | { page: Page; action?: string }>).detail;
      const next = typeof detail === "string" ? detail : detail.page;
      // Screens in the sidebar, plus Notifications, which is reached from the bell and not listed there.
      const known = next === "notifications" || primaryNavigation.flatMap((group) => group.items).some((item) => item.id === next);
      if (!known || !canAccessPage(session.data, next)) return;
      pushPage(next); changePage(next);
      if (typeof detail !== "string" && detail.action === "create-shift") setRosterCreateRequest((value) => value + 1);
      setMobileOpen(false);
    };
    const announce = (event: Event) =>
      setNotice((event as CustomEvent<string>).detail);
    const assistant = (event: Event) => { setAssistantPrompt(typeof (event as CustomEvent).detail === "string" ? (event as CustomEvent<string>).detail : undefined); setAssistantOpen(true); };
    window.addEventListener("provider-navigate", navigate);
    window.addEventListener("provider-notice", announce);
    window.addEventListener("provider-assistant", assistant);
    return () => {
      window.removeEventListener("provider-navigate", navigate);
      window.removeEventListener("provider-notice", announce);
      window.removeEventListener("provider-assistant", assistant);
    };
  }, [page, session.data]);
  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(""), 3200);
    return () => window.clearTimeout(timeout);
  }, [notice]);
  useEffect(() => {
    const syncPublicRoute = () => {
      setPublicView(readPublicView());
      if (window.location.hash.startsWith("#/auth")) setAuthMode(readAuthMode());
      setCareersSlug(readCareersSlug());
      setInviteToken(readInviteToken());
      setJoining(readJoin());
      setResetToken(readResetToken());
      setOnJobBoard(readBoard());
      // Browser back / forward between workspace pages.
      const fromHash = window.location.hash.replace(/^#\/?/, "").split("?")[0] as Page;
      if (session.data && workspacePages.includes(fromHash) && fromHash !== page.value) {
        if (canAccessPage(session.data, fromHash)) page.set(fromHash);
        else history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/${page.value}`);
      }
    };
    window.addEventListener("hashchange", syncPublicRoute);
    return () => window.removeEventListener("hashchange", syncPublicRoute);
  });

  // Public careers pages (#/careers/<organisation>) are open to everyone, signed in or not.
  if (careersSlug) return <Suspense fallback={<CareersSkeleton embedded={window.location.hash.includes("embed=1")} />}><Careers slug={careersSlug} embedded={window.location.hash.includes("embed=1")} /></Suspense>;
  // Invitation links (#/invite?token=…) are public; a signed-in visitor is told accepting switches account.
  // Access codes (#/join) are public too; a signed-in visitor can add the business to the sign-in they are using.
  // Forgot-password links (#/reset-password?token=…) are public.
  if (resetToken !== undefined) return <Suspense fallback={<AuthSkeleton />}><ResetPassword token={resetToken} onHome={() => { history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`); setResetToken(undefined); setPublicView("home"); }} /></Suspense>;
  if (joining) return <Suspense fallback={<AuthSkeleton />}><JoinWithCode signedInAs={session.data} onHome={() => { history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`); setJoining(false); setPublicView("home"); }} /></Suspense>;
  if (inviteToken !== undefined) return <Suspense fallback={<AuthSkeleton />}><AcceptInvitation token={inviteToken} signedInAs={session.data} onHome={() => { history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`); setInviteToken(undefined); setPublicView("home"); }} /></Suspense>;
  // The shared job board (#/jobs) is public too.
  if (onJobBoard) return <PublicShell onNavigate={(next) => navigatePublic(next)} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")}><Suspense fallback={<div className="min-h-[70dvh]" />}><JobBoard /></Suspense></PublicShell>;
  // Only someone who was signed in last time waits for the session check. Everyone else sees the public
  // site straight away, so a refresh never shows a placeholder first.
  if (session.isLoading && wasSignedIn()) return <BootSkeleton />;
  if (!session.data) {
    return publicView === "home" ? (
      <ProviderHome
        onGetStarted={() => openAuth("register")}
        onSignIn={() => openAuth("login")}
        onNavigate={navigatePublic}
      />
    ) : publicView === "auth" ? (
      <Suspense fallback={<AuthSkeleton />}><Auth key={authMode} initialMode={authMode} onBack={() => navigatePublic("home")} /></Suspense>
    ) : publicView === "about" ? (
      <Suspense fallback={<PublicSkeleton />}><StoryPage onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : publicView === "privacy" || publicView === "terms" ? (
      <Suspense fallback={<PublicSkeleton />}><LegalPage page={publicView} onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : publicView === "security" ? (
      <Suspense fallback={<PublicSkeleton />}><SecurityPage onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : publicView === "ai" ? (
      <Suspense fallback={<PublicSkeleton />}><ProductPage onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : publicView === "ndis" ? (
      <Suspense fallback={<PublicSkeleton />}><NdisPage onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : publicView === "sage" ? (
      <Suspense fallback={<PublicSkeleton />}><SagePage onNavigate={navigatePublic} onGetStarted={() => openAuth("register")} onSignIn={() => openAuth("login")} /></Suspense>
    ) : (
      <Suspense fallback={<PublicSkeleton />}>
      <PublicPage
        page={publicView as PublicPageId}
        onNavigate={navigatePublic}
        onGetStarted={() => openAuth("register")}
        onSignIn={() => openAuth("login")}
      />
      </Suspense>
    );
  }
  const principal = session.data;
  const visibleNavigation = primaryNavigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canAccessPage(principal, item.id)),
    }))
    .filter((group) => group.items.length > 0);
  const initials = `${principal.firstName[0] ?? ""}${principal.lastName[0] ?? ""}`;

  const selectPage = (next: Page) => {
    if (!canAccessPage(principal, next)) {
      setNotice("You do not have access to that workspace.");
      return;
    }
    pushPage(next); changePage(next);
    if (next === "inbox" && isMockMode) {
      setInboxNavOpen(true);
      setSidebarCollapsed(false);
    }
    setMobileOpen(false);
  };
  return (
    <div
      className={`app-shell grid min-h-dvh bg-canvas text-[14px] transition-[grid-template-columns] duration-200 max-[820px]:block ${sidebarCollapsed ? "app-shell--collapsed min-[821px]:grid-cols-[82px_minmax(0,1fr)]" : "min-[821px]:grid-cols-[272px_minmax(0,1fr)]"}`}
    >
      <aside
        data-provider-shell
        className={`sidebar min-[821px]:[position:fixed] min-[821px]:[left:0] min-[821px]:[top:0] min-[821px]:[bottom:0] min-[821px]:[height:auto] min-[821px]:[min-height:0] min-[821px]:[padding-bottom:0] min-[821px]:[&_.profile-row]:[margin-bottom:0] min-[821px]:[&_.profile-row]:[padding-bottom:14px] [&_nav]:[min-height:0] [&_nav]:[overflow:auto] [&_nav]:[margin-right:-5px] [&_nav]:[padding-right:5px] max-[820px]:[position:fixed] max-[820px]:[left:0] max-[820px]:[transform:translateX(-105%)] max-[820px]:[transition:transform_.22s_ease] max-[820px]:[width:270px] max-[820px]:[box-shadow:10px_0_30px_rgba(22,20,42,.13)] fixed inset-y-0 left-0 z-30 flex h-dvh flex-col overflow-hidden border-r border-white/10 bg-[#fafaf8] py-[22px] shadow-none transition-all duration-200 min-[821px]:[translate:0] ${sidebarCollapsed ? "sidebar--collapsed w-[82px] px-3" : "w-[272px] px-[15px]"} ${mobileOpen ? "sidebar--open max-[820px]:[transform:translateX(0)]" : ""}`}
      >
        <div
          className={`brand flex min-h-10 items-center px-1 pb-4 font-display text-[17px] font-bold tracking-[-.04em] ${sidebarCollapsed ? "justify-between gap-1" : "gap-2.5"}`}
        >
          <span className={`grid shrink-0 place-items-center ${sidebarCollapsed ? "size-7" : "size-9"}`}>
            <img
              className={`${sidebarCollapsed ? "size-7" : "size-8"} object-contain`}
              src="/brand/vivaworkbench-mark-black-256.png"
              alt=""
            />
          </span>
          <span className={`brand-name ${sidebarCollapsed ? "hidden" : ""}`}>
            Viva<span className="text-brand-600">Workbench</span>
          </span>
          <button
            className={`desktop-sidebar-toggle hidden place-items-center rounded-lg border-0 bg-canvas text-muted transition-colors hover:bg-[#eceeed] hover:text-ink lg:grid ${sidebarCollapsed ? "size-7" : "ml-auto size-8"}`}
            onClick={() => setSidebarCollapsed((value) => !value)}
            aria-label={
              sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
            }
            title={
              sidebarCollapsed ? "Expand navigation" : "Collapse navigation"
            }
          >
            {sidebarCollapsed ? <ChevronRight /> : <ChevronLeft />}
          </button>
        </div>
        <button
          className="mobile-close [display:none] max-[820px]:[display:grid] max-[820px]:[position:absolute] max-[820px]:[right:13px] max-[820px]:[top:15px] max-[820px]:[border:0] max-[820px]:[background:transparent] max-[820px]:[place-items:center] absolute right-3 top-4 grid size-9 place-items-center border-0 bg-transparent lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        >
          <X />
        </button>
        <WorkspaceSwitcher principal={principal} collapsed={sidebarCollapsed} />
        {!isMockMode && <SidebarBots collapsed={sidebarCollapsed} />}
        {page.value === "inbox" && inboxNavOpen ? (
          <nav
            className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1"
            aria-label="Shared inbox navigation"
          >
            <div className="mb-5 flex items-center gap-2 border-b border-line px-1 pb-4">
              <button
                className="sidebar-back grid size-8 place-items-center rounded-[7px] border"
                onClick={() => setInboxNavOpen(false)}
                aria-label="Back to main navigation"
              >
                <ArrowLeft className="size-4" />
              </button>
              <strong className="min-w-0 flex-1 text-[14px] font-semibold">
                Shared inbox
              </strong>
            </div>
            <p className="mb-1.5 px-2 text-[9px] font-medium tracking-[.08em] text-[#888a84] uppercase">
              Folders
            </p>
            <div className="grid gap-1">
              {[
                { label: "Inbox", icon: Inbox, count: "3" },
                { label: "Starred", icon: Star },
                { label: "Follow up", icon: Clock3, count: "2" },
                { label: "Drafts", icon: FileText, count: "1" },
                { label: "Sent", icon: Send },
                { label: "Archive", icon: Archive },
              ].map((item) => (
                <button
                  onClick={() => {
                    setInboxFolder(item.label);
                    window.dispatchEvent(
                      new CustomEvent("provider-inbox-folder", {
                        detail: item.label,
                      }),
                    );
                  }}
                  className={`flex min-h-10 w-full items-center gap-2.5 rounded-[7px] border-0 px-2.5 text-left text-xs ${item.label === inboxFolder ? "active" : ""}`}
                  key={item.label}
                >
                  <item.icon className="size-[17px]" />
                  <span>{item.label}</span>
                  {item.count && (
                    <em className="ml-auto grid min-h-5 min-w-5 place-items-center rounded-full bg-[#eceeed] px-1 text-[9px] text-ink not-italic">
                      {item.count}
                    </em>
                  )}
                </button>
              ))}
            </div>
            <div className="inbox-info-card mt-7 rounded-[9px] border p-3">
              <strong className="block text-xs font-medium">
                Connected mailboxes
              </strong>
              <small className="mt-1 block text-[10px] leading-relaxed text-[#6b7483]">
                Three accounts are secure and up to date.
              </small>
            </div>
          </nav>
        ) : (
          <nav
            className="mt-4 min-h-0 flex-1 overflow-y-auto pr-1"
            aria-label="Primary navigation"
          >
            {visibleNavigation.map((group) => (
              <div
                className="nav-group [&+.nav-group]:[margin-top:18px] [&_.nav-label]:[margin-top:0] mt-4 first:mt-0"
                key={group.label}
              >
                <p
                  className={`nav-label mb-1.5 px-2 text-[9px] font-bold uppercase tracking-[.09em] text-[#959692] ${sidebarCollapsed ? "hidden" : ""}`}
                >
                  {group.label}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.id}
                    title={sidebarCollapsed ? item.label : undefined}
                    className={`my-0.5 flex min-h-10 w-full items-center gap-2.5 rounded-lg border-0 px-2.5 text-left text-xs font-medium transition-colors ${page.value === item.id ? "active" : ""}`}
                    onClick={() => selectPage(item.id)}
                    onMouseEnter={() => prefetchPage(item.id)}
                    onFocus={() => prefetchPage(item.id)}
                  >
                    <item.icon size={18} />
                    <span className={sidebarCollapsed ? "hidden" : ""}>
                      {item.label}
                    </span>
                    {(item.id === "notes" && awaitingReview ? String(awaitingReview > 99 ? "99+" : awaitingReview) : item.badge) && (
                      <em
                        key={item.id === "notes" ? awaitingReview : undefined}
                        className={`ml-auto grid min-h-[18px] min-w-[18px] place-items-center rounded-full px-1.5 text-[10px] font-bold not-italic ${item.id === "notes" ? "badge-pop bg-brand-600 text-white" : "bg-[#eceeed] text-ink"} ${sidebarCollapsed ? "hidden" : ""}`}
                        aria-label={item.id === "notes" ? `${awaitingReview} awaiting review` : undefined}
                      >
                        {item.id === "notes" && awaitingReview ? (awaitingReview > 99 ? "99+" : awaitingReview) : item.badge}
                      </em>
                    )}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        )}
        <div
          className="hidden!"
        >
          <span className="float-left mr-1.5 text-ink">
            <Sparkles size={17} />
          </span>
          <strong className="font-display text-[11px] font-bold">
            Provider intelligence
          </strong>
          <p className="clear-both my-2.5 text-[10px] leading-relaxed text-[#83847f]">
            Ask about participants, rosters, compliance or business performance.
          </p>
          <button
            className="w-full rounded-lg border-0 bg-white p-2 text-[10px] font-bold text-ink shadow-sm"
            onClick={() => setAssistantOpen(true)}
          >
            Open assistant
          </button>
        </div>
        <div className={`profile-row mt-3 grid w-full shrink-0 items-start gap-2.5 border-0 border-t border-line bg-transparent px-2 pb-3 pt-3 text-left ${sidebarCollapsed ? "grid-cols-1 justify-items-center" : "grid-cols-[34px_1fr]"}`}>
          <span className="profile-avatar grid size-8 place-items-center rounded-full bg-pine-800 text-[10px] font-bold text-white">
            {initials}
          </span>
          <span className="grid min-w-0 justify-items-start">
            <strong className={`block max-w-full truncate text-[12px] font-semibold ${sidebarCollapsed ? "hidden" : ""}`}>
              {principal.firstName} {principal.lastName}
            </strong>
            <small className={`mt-0.5 block max-w-full truncate text-[10.5px] text-[#9b9c98] ${sidebarCollapsed ? "hidden" : ""}`} title={`Your role: ${displayRoleName(principal)}`}>
              {displayRoleName(principal)}
            </small>
            {/* Sign out sits under the name, as part of the account block. */}
            <button
              type="button"
              onClick={() => logout.mutate()}
              disabled={logout.isPending}
              title="Sign out"
              aria-label="Sign out"
              className={`-ml-1.5 flex items-center gap-1.5 rounded-md border-0 bg-transparent px-1.5 py-1 text-[12px] font-medium text-muted transition-colors hover:bg-danger/5 hover:text-danger disabled:opacity-60 ${sidebarCollapsed ? "ml-0" : "mt-1.5"}`}
            >
              <LogOut size={13} />
              <span className={sidebarCollapsed ? "hidden" : ""}>{logout.isPending ? "Signing out…" : "Sign out"}</span>
            </button>
          </span>
        </div>
      </aside>
      {mobileOpen && (
        <button
          className="scrim [display:none] max-[820px]:[display:block] max-[820px]:[position:fixed] max-[820px]:[inset:0] max-[820px]:[z-index:15] max-[820px]:[border:0] max-[820px]:[background:rgba(25,23,40,.32)] max-[820px]:[backdrop-filter:blur(2px)] fixed inset-0 z-20 border-0 bg-[#20211e]/35 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <TopProgress />
      <main className="min-w-0 min-[821px]:col-start-2">
        {isMockMode && <div role="status" className="border-b border-line bg-[#fafaf8] px-5 py-1 text-center text-[11.5px] leading-5 text-muted">Demo workspace · Fictional people and activity. Changes stay in this browser.</div>}
        {!isMockMode && <BillingBanner />}
        <header className="topbar max-[820px]:[padding:0_18px] max-[570px]:[&_.search]:[width:auto] max-[570px]:[&_.search]:[flex:1] sticky top-0 z-10 flex h-[60px] items-center justify-between border-b border-line bg-white/85 px-5 backdrop-blur-xl lg:px-8">
          <button
            className="mobile-menu [display:none] max-[820px]:[display:grid] grid size-10 place-items-center rounded-lg border border-line bg-white lg:hidden"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
          >
            <Menu />
          </button>
          <button
            className="search max-[820px]:[margin-left:10px] max-[820px]:[&_kbd]:[display:none] [&_input]:[font-size:14px] global-search [border:0] [background:transparent] [text-align:left] [cursor:pointer] [&_span]:[flex:1] [&_span]:[color:#9b9c98] [&_span]:[font-size:12.5px] flex h-10 w-full max-w-[430px] items-center gap-2 border-0 bg-transparent text-left text-[#9b9c98]"
            onClick={() => setCommandOpen(true)}
          >
            <Search size={18} />
            <span className="flex-1 text-sm">
              Search participants, people, shifts or actions…
            </span>
            <kbd className="rounded-md border border-line bg-[#fefbf9] px-1.5 py-1 text-[10px]">
              ⌘ K
            </kbd>
          </button>
          <div className="topbar-actions max-[570px]:[&_.icon-button]:[display:none] flex items-center gap-2.5">
            <ThemeToggle />
            {principal.role !== "support_worker" && !isFrontlineWorker(principal) && (
              <button className="ask-ai inline-flex h-9 items-center gap-2 rounded-lg border border-[#dfe4e1] bg-[#f4f6f5] px-3 text-[13px] font-semibold text-ink transition-colors hover:bg-[#eceeed]" onClick={() => { setAssistantPrompt(undefined); setAssistantOpen(true); }}>
                <Sparkles size={15} className="text-brand-600" /><span className="max-[570px]:hidden">Ask Sage</span>
              </button>
            )}
            <button
              className="icon-button grid size-10 place-items-center rounded-lg border border-line bg-white"
              onClick={() => setSettingsOpen(true)}
              aria-label="Display settings"
            >
              <Settings2 size={19} />
            </button>
            <NotificationBell principal={principal} />
          </div>
        </header>
        {!isMockMode && <ShiftOffers />}
        {!isMockMode && <ReadUpSheet />}
        <ErrorBoundary resetKey={page.value}><Suspense fallback={<PageSkeleton />}><PageContent page={page.value} principal={principal} onNavigate={selectPage} rosterCreateRequest={rosterCreateRequest} /></Suspense></ErrorBoundary>
      </main>
      {commandOpen && (
        <CommandPalette
          navigation={visibleNavigation}
          onClose={() => setCommandOpen(false)}
          onSelect={(next) => {
            selectPage(next);
            setCommandOpen(false);
          }}
        />
      )}
      {assistantOpen && (
        <Suspense fallback={null}>{isMockMode ? <ContextAssistant section={page.value} onClose={() => setAssistantOpen(false)} /> : <AssistantPanel key={assistantPrompt ?? "chat"} section={page.value} initialPrompt={assistantPrompt} onClose={() => { setAssistantOpen(false); setAssistantPrompt(undefined); }} />}</Suspense>
      )}
      {notice && (
        <div className="action-toast" role="status">
          <Check className="size-4 text-[#70dfb1]" />
          {notice}
        </div>
      )}
      {settingsOpen && (
        <div
          className="modal-backdrop app-backdrop [position:fixed] [inset:0] [z-index:50] [padding:24px] [display:grid] [place-items:center]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setSettingsOpen(false);
          }}
        >
          <section className="modal-card [width:min(100%,560px)] [max-height:calc(100vh_-_48px)] [overflow:auto] [position:relative] [padding:27px] [border-radius:17px] [background:white] [box-shadow:0_24px_70px_rgba(24,22,39,.24)] [&_h2]:[margin:0] [&_h2]:[font:700_20px_var(--font-sans)] [&_>_p]:[margin:6px_0_23px] [&_>_p]:[color:#959693] [&_>_p]:[font-size:10.5px] w-[min(560px,calc(100%_-_30px))]">
            <button
              className="modal-close [position:absolute] [right:18px] [top:18px] [width:34px] [height:34px] [display:grid] [place-items:center] [border:1px_solid_var(--border)] [border-radius:9px] [background:white] [cursor:pointer]"
              onClick={() => setSettingsOpen(false)}
            >
              <X />
            </button>
            <span className="grid size-11 place-items-center rounded-xl bg-[#eceeed] text-ink">
              <Settings2 />
            </span>
            <h2 className="mt-[15px] font-display text-[22px] font-bold">
              Display and accessibility
            </h2>
            <p className="text-sm leading-relaxed">
              Choose the colour of your workspace and the interface size that
              is most comfortable for you. Both are saved on this device.
            </p>
            <p className="mb-2 mt-5 text-[13px] font-semibold text-ink">Colour</p>
            <AccentPicker />
            <p className="mb-0 mt-5 text-[13px] font-semibold text-ink">Text size</p>
            <div className="my-5 grid gap-2">
              {[
                {
                  id: "compact",
                  title: "Small",
                  sample: "Aa",
                  detail: "Smaller interface with more content visible",
                },
                {
                  id: "comfortable",
                  title: "Comfortable",
                  sample: "Aa",
                  detail: "Recommended readable size",
                },
                {
                  id: "large",
                  title: "Large",
                  sample: "Aa",
                  detail: "10% larger interface",
                },
                {
                  id: "extra-large",
                  title: "Extra large",
                  sample: "Aa",
                  detail: "20% larger interface",
                },
              ].map((option) => (
                <button
                  className={`grid grid-cols-[48px_1fr_22px] items-center gap-3 rounded-xl border p-3 text-left ${fontSize === option.id ? "border-[#aab3ae] bg-[#f4f6f5]" : "border-line bg-white"}`}
                  onClick={() => setFontSize(option.id)}
                  key={option.id}
                >
                  <span
                    className={`grid size-12 place-items-center rounded-[10px] bg-[#eceeed] font-display font-bold text-ink ${option.id === "compact" ? "text-base" : option.id === "comfortable" ? "text-lg" : option.id === "large" ? "text-[21px]" : "text-2xl"}`}
                  >
                    {option.sample}
                  </span>
                  <div>
                    <strong className="block text-[15px]">
                      {option.title}
                    </strong>
                    <small className="mt-1 block text-xs text-[#8d8e8b]">
                      {option.detail}
                    </small>
                  </div>
                  {fontSize === option.id && (
                    <Check className="text-brand-600" />
                  )}
                </button>
              ))}
            </div>
            <button
              className="primary-button [display:flex] [align-items:center] [gap:8px] [&:disabled]:[opacity:.65] [&:disabled]:[cursor:wait] ml-auto"
              onClick={() => setSettingsOpen(false)}
            >
              Save display preference
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

function PageContent({ page, principal, onNavigate, rosterCreateRequest }: { page: Page; principal: Principal; onNavigate: (page: Page) => void; rosterCreateRequest: number }) {
  const role = principal.role;
  switch (page) {
    case "dashboard":
      return <Dashboard />;
    case "notifications":
      return <NotificationsPage principal={principal} />;
    case "bots":
      return <BotsPage />;
    case "trash":
      return <TrashPage />;
    case "audit":
      return isMockMode ? <DemoUnavailable title="Audit log" /> : <AuditLogPage />;
    case "incidents":
      return <IncidentsPage />;
    case "homes":
      return <HomesPage />;
    case "budgets":
      return <BudgetsPage />;
    case "documents":
      return <DocumentsPage />;
    case "leads":
      return <LeadsPage />;
    case "participants":
      return isMockMode ? <ParticipantDirectory /> : <LiveParticipants role={role} />;
    case "roster":
      return isMockMode ? <RosterPage createRequest={rosterCreateRequest} /> : <LiveRoster role={role} canManage={can(principal, "roster", "manage")} createRequest={rosterCreateRequest} />;
    case "people":
      return isMockMode ? <PeoplePage /> : <LivePeople />;
    case "recruitment":
      return <Recruitment />;
    case "goals":
      return <PerformanceGoals />;
    case "compliance":
      return <CompliancePage />;
    case "finance":
      return isMockMode ? <FinancePage /> : <LiveFinance />;
    case "analytics":
      return <AnalyticsPage />;
    case "reports":
      return <Reports />;
    case "inbox":
      return <InboxPage />;
    case "integrations":
      return <IntegrationsPage />;
    case "access":
      return isMockMode ? <AccessManagement /> : <LiveAccess principal={principal} />;
    case "shifts":
      return isMockMode ? <DemoUnavailable title="My shifts" /> : <MyShifts principal={principal} />;
    case "notes":
      return isMockMode ? <DemoUnavailable title="Shift notes" /> : <ShiftNotesReview principal={principal} />;
    case "settings":
      return isMockMode ? <Settings role={role} onOpenRoles={() => onNavigate("access")} /> : <LiveSettings principal={principal} />;
  }
}
/** Live-only screens in the demo workspace: say so rather than show invented data. */
function DemoUnavailable({ title }: { title: string }) {
  return <section className="pinned-workspace-page"><div className="grid min-h-[320px] place-content-center justify-items-center rounded-2xl border border-line bg-white p-8 text-center"><h1 className="text-[24px]! font-semibold!">{title}</h1><p className="mt-3 max-w-[48ch] text-sm text-muted">This screen works with your real workspace data and isn’t available in the demo workspace.</p></div></section>;
}

function CommandPalette({
  onClose,
  onSelect,
  navigation,
}: {
  onClose: () => void;
  onSelect: (page: Page) => void;
  navigation: typeof primaryNavigation;
}) {
  const [query, setQuery] = useState("");
  const actions = navigation
    .flatMap((group) => group.items)
    .filter((item) => item.label.toLowerCase().includes(query.toLowerCase()));
  return (
    <div
      className="fixed inset-0 z-[100] flex justify-center app-backdrop pt-[12vh]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="h-max w-[min(590px,calc(100%_-_32px))] overflow-hidden rounded-2xl border border-white/30 bg-white shadow-[0_30px_90px_rgba(20,18,36,.3)]">
        <label className="flex h-[57px] items-center gap-2.5 border-b border-line px-[17px] text-[#91928f]">
          <Search size={19} />
          <input
            className="flex-1 border-0 text-xs outline-none"
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search VivaWorkbench…"
          />
          <kbd className="rounded-md border border-line bg-[#fefbf9] px-1.5 py-1 text-[10px]">
            ESC
          </kbd>
        </label>
        <p className="mx-[17px] mb-1.5 mt-3 text-[7px] font-extrabold uppercase tracking-[.8px] text-[#b1b1af]">
          Navigate
        </p>
        {actions.map((item) => (
          <button
            className="mx-2 my-0.5 grid w-[calc(100%_-_16px)] grid-cols-[31px_1fr_auto_20px] items-center gap-2 rounded-lg border-0 bg-white p-2 text-left hover:bg-[#f4f6f5]"
            key={item.id}
            onClick={() => onSelect(item.id)}
          >
            <span className="grid size-[31px] place-items-center rounded-lg bg-[#eceeed] text-ink">
              <item.icon size={17} />
            </span>
            <strong className="text-[9px]">{item.label}</strong>
            <small className="text-[7.5px] text-[#a1a29e]">
              Open workspace
            </small>
            <em className="text-[8px] not-italic text-[#b1b1af]">↵</em>
          </button>
        ))}
        <div className="mt-2.5 flex items-center gap-2 border-t border-line bg-[#fffcf9] px-[17px] py-3 text-[8px] text-[#82837e]">
          <Sparkles className="text-ink" size={15} />
          Try “show open shifts” or “which credentials expire soon?”
        </div>
      </div>
    </div>
  );
}
