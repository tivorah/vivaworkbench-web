import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle, ArrowRight, ArrowUpRight, CalendarCheck2, CalendarDays, CalendarPlus, Check, CircleDollarSign, Clock3,
  Cake, CalendarClock, ClipboardCheck, FileText, FileWarning, Gauge, LayoutGrid, ListChecks, Megaphone, NotebookPen, RefreshCw, ShieldCheck, Sparkles, UserPlus, UsersRound, WalletCards, FileCheck2, type LucideIcon,
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import { api, isMockMode } from "../api";
import { CountUp } from "../components/CountUp";
import { can, canAccessPage, isFrontlineWorker } from "../config/product";
import { fetchNoteCount, noteCountKey } from "../features/shift-notes/counts";
import { BotsAtWork } from "../features/bots/BotCrew";
import { DashboardSkeleton } from "../features/dashboard";
import { AiCreditsWidget } from "../features/ai-usage/AiCredits";
import { BudgetsWidget } from "../features/budgets/BudgetsWidget";
import { DocumentsWidget } from "../features/documents/DocumentsWidget";
import { Announcements, Celebrations, ExpiringDocuments, Onboarding, ParticipantCompliance, PlansEnding, Reviews, TeamSnapshot, tileColumns, WorkerCompliance } from "../features/dashboard/InsightWidgets";
import { WidgetBoard, type BoardWidget } from "../features/dashboard/WidgetBoard";
import { AppointmentsWidget, TasksWidget } from "../features/dashboard/PlannerWidgets";
import { SetupChecklist, useOnboarding } from "../features/onboarding/SetupChecklist";
import type { DashboardData, Page } from "../types";

// Times are shown in the viewer's own time zone, matching the roster board.
const localTime = new Intl.DateTimeFormat("en-AU", { hour: "numeric", minute: "2-digit" });
const localDay = new Intl.DateTimeFormat("en-AU", { weekday: "short", hour: "numeric", minute: "2-digit" });
const longDate = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long" });
const weekday = new Intl.DateTimeFormat("en-AU", { weekday: "short" });
const fullDay = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "short" });

const navigate = (detail: Page) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail }));
const askAssistant = (prompt?: string) => window.dispatchEvent(new CustomEvent("provider-assistant", { detail: prompt }));
const createShift = () => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: { page: "roster", action: "create-shift" } }));

const metrics: Record<string, { page: Page; icon: LucideIcon; tone: string; bar: string }> = {
  "today-shifts": { page: "roster", icon: CalendarDays, tone: "bg-[#eceeed] text-ink", bar: "from-brand-400 to-brand-600" },
  "team-ready": { page: "people", icon: UsersRound, tone: "bg-[#e3f5ec] text-[#16815e]", bar: "from-[#4cc79a] to-[#16815e]" },
  claims: { page: "finance", icon: CircleDollarSign, tone: "bg-[#e3f0fb] text-[#1a6fb0]", bar: "from-[#5aaae6] to-[#1a80c4]" },
  incidents: { page: "compliance", icon: ShieldCheck, tone: "bg-[#fbe6ea] text-[#c44d63]", bar: "from-[#ef8a9c] to-[#c44d63]" },
  "open-shifts": { page: "roster", icon: AlertCircle, tone: "bg-[#fbe6ea] text-[#c44d63]", bar: "from-[#ef8a9c] to-[#c44d63]" },
};

/** Tinted headline tiles: surface, soft glow, icon and sparkline colour per metric. */
const tiles: Record<string, { surface: string; glow: string; icon: string; bar: string }> = {
  "today-shifts": { surface: "border-[#ffe0c7] bg-[#f4f6f5]", glow: "bg-[#e3e6e4]", icon: "text-ink", bar: "bg-brand-500" },
  "team-ready": { surface: "border-[#e1e5eb] bg-[#f4f6f8]", glow: "bg-[#d3d8e0]", icon: "text-[#3a4251]", bar: "bg-[#626c7c]" },
  claims: { surface: "border-[#f3e4b8] bg-[#fdf8e7]", glow: "bg-[#fde68a]", icon: "text-[#8a6a12]", bar: "bg-[#d4a72c]" },
  incidents: { surface: "border-[#f6d9df] bg-[#fef3f5]", glow: "bg-[#fecdd3]", icon: "text-[#c44d63]", bar: "bg-[#c44d63]" },
  "open-shifts": { surface: "border-[#f6d9df] bg-[#fef3f5]", glow: "bg-[#fecdd3]", icon: "text-[#c44d63]", bar: "bg-[#c44d63]" },
};
const avatarTones = ["bg-[#fee1c9] text-[#9a3712]", "bg-[#dbeafe] text-[#1a5f9c]", "bg-[#ede9fe] text-[#6d3fb0]", "bg-[#fce7f3] text-[#a8326b]", "bg-[#fef3c7] text-[#8a6a12]"];
const avatarTone = (name: string) => avatarTones[[...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % avatarTones.length];

const attentionKinds: Record<string, { page: Page; icon: LucideIcon; tone: string }> = {
  roster: { page: "roster", icon: CalendarDays, tone: "bg-[#fbf3d9] text-[#8a6a12]" },
  credential: { page: "compliance", icon: ShieldCheck, tone: "bg-[#fbe6ea] text-[#c44d63]" },
  incident: { page: "compliance", icon: ShieldCheck, tone: "bg-[#fbe6ea] text-[#c44d63]" },
  claim: { page: "finance", icon: CircleDollarSign, tone: "bg-[#e3f0fb] text-[#1a6fb0]" },
  invoice: { page: "finance", icon: FileText, tone: "bg-[#e3f0fb] text-[#1a6fb0]" },
};

const shiftStatus: Record<string, { pill: string; dot: string; icon: LucideIcon }> = {
  "In progress": { pill: "bg-[#eceeed] text-ink", dot: "bg-brand-500", icon: Clock3 },
  Completed: { pill: "bg-[#e3f5ec] text-[#16815e]", dot: "bg-[#16815e]", icon: Check },
  Confirmed: { pill: "bg-[#ebf0ed] text-copy", dot: "bg-[#1a80c4]", icon: Check },
  "Needs worker": { pill: "bg-[#fbf3d9] text-[#8a6a12]", dot: "bg-[#d4a72c]", icon: AlertCircle },
  Draft: { pill: "bg-[#ebf0ed] text-muted", dot: "bg-[#a3a69d]", icon: FileText },
};

const initials = (name: string) => name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
const greeting = () => { const hour = new Date().getHours(); return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"; };

export function Dashboard() {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const [showAllAttention, setShowAllAttention] = useState(false);
  const [customising, setCustomising] = useState(false);
  const role = session.data?.role;
  const allowed = (page: Page) => canAccessPage(session.data, page);
  // New businesses: the "Get set up" checklist, for owners and administrators.
  const setUp = useOnboarding(!isMockMode && Boolean(session.data?.permissions) && can(session.data, "organisation", "admin"));

  if (isLoading) return <DashboardSkeleton />;
  // A failed background refresh keeps the overview already on screen; only a first load with nothing to show stops here.
  if (!data) {
    const reason = error instanceof Error && error.message ? error.message : "We couldn’t load your workspace. Please try again.";
    return (
      <section className="pinned-workspace-page">
        <div role="alert" className="grid min-h-[360px] place-content-center justify-items-center rounded-2xl border border-line bg-white p-8 text-center">
          <AlertCircle className="size-8 text-danger" />
          <h1 className="mt-5">Your overview is unavailable</h1>
          <p className="mt-3 max-w-md text-sm text-muted">{reason}</p>
          <button className="primary-button mt-6" disabled={isFetching} onClick={() => refetch()}>{isFetching ? "Trying again…" : "Try again"}</button>
        </div>
      </section>
    );
  }

  const cards = data.widgets.filter((widget) => metrics[widget.id] && allowed(metrics[widget.id].page)).slice(0, 4);
  const attention = data.attention.filter((item) => attentionKinds[item.kind] && allowed(attentionKinds[item.kind].page));
  const canRoster = allowed("roster");
  const canCreateShift = session.data?.permissions ? can(session.data, "roster", "manage") : ["owner", "administrator", "roster_coordinator"].includes(role ?? "");
  const canAsk = role !== "support_worker" && !isFrontlineWorker(session.data);
  const canMyShifts = allowed("shifts");
  const openThisWeek = data.week?.reduce((sum, day) => sum + day.open, 0) ?? 0;
  const shortcuts = [
    { page: "participants" as Page, icon: UserPlus, title: "Participants", copy: "Plans, agreements & support needs", tone: "bg-[#eceeed] text-ink" },
    { page: "people" as Page, icon: UsersRound, title: "Workforce", copy: "People, credentials & availability", tone: "bg-[#e3f5ec] text-[#16815e]" },
    { page: "finance" as Page, icon: CircleDollarSign, title: "Accounting & payroll", copy: "Invoices, claims & pay runs", tone: "bg-[#e3f0fb] text-[#1a6fb0]" },
    { page: "reports" as Page, icon: FileText, title: "Reports", copy: "Exports & audit history", tone: "bg-[#f1eafa] text-[#7a4bb5]" },
  ].filter((item) => allowed(item.page));

  const insights = data.insights;
  const boardWidgets: BoardWidget[] = [
    { id: "metrics", title: "Headline numbers", description: "Today’s shifts, your team, claims and open shifts", icon: CircleDollarSign, size: "large", content: cards.length > 0 || !isMockMode ? (
      cards.length > 0 ? (
        <div className={`stagger grid gap-3 ${tileColumns(cards.length)}`}>
          {cards.map((widget) => {
            const { page, icon: Icon } = metrics[widget.id];
            const tile = tiles[widget.id] ?? tiles["today-shifts"];
            const spark = widget.id === "today-shifts" || widget.id === "open-shifts" ? data.week?.map((day) => (widget.id === "open-shifts" ? day.open : day.total)) : undefined;
            const peak = Math.max(1, ...(spark ?? [1]));
            return (
              <button key={widget.id} onClick={() => navigate(page)} className={`group relative overflow-hidden rounded-2xl border p-5 text-left transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_34px_-22px_rgba(20,22,26,.45)] ${tile.surface}`}>
                <div className="relative flex items-center gap-2.5">
                  <span className={`grid size-9 place-items-center rounded-xl bg-white shadow-[0_1px_2px_rgba(20,22,26,.08)] ${tile.icon}`}><Icon size={17} strokeWidth={1.9} /></span>
                  <span className="text-[13px] font-medium text-copy">{widget.title}</span>
                  <ArrowUpRight className={`ml-auto size-4 transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 ${tile.icon}`} />
                </div>
                <div className="relative mt-5 flex items-end justify-between gap-3">
                  <strong className="block text-[34px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={widget.value} /></strong>
                  {spark && <span aria-hidden className="flex h-9 items-end gap-[3px]">{spark.map((count, day) => <i key={day} className={`bar-rise w-[5px] rounded-full ${tile.bar} ${day === 0 ? "" : "opacity-50"}`} style={{ height: `${Math.max(12, (count / peak) * 100)}%`, animationDelay: `${day * 40}ms` }} />)}</span>}
                </div>
                <span className="relative mt-2 block text-[12.5px] leading-5 text-copy">{widget.detail}</span>
              </button>
            );
          })}
        </div>
      ) : !isMockMode && (
        <div role="status" className="flex items-start gap-3 rounded-2xl border border-line bg-white p-5">
          <AlertCircle size={19} className="shrink-0 text-muted" />
          <div><h2 className="text-sm font-medium">Your operational overview is not connected yet</h2><p className="mt-2 text-sm leading-6 text-muted">Rosters, workforce readiness and claim summaries will appear here once their operational data is available. You can still use the workspaces below.</p></div>
        </div>
      )
    ) : null },
    { id: "week", title: "Week ahead & coverage", description: "Shifts per day and how many have a worker", icon: CalendarDays, size: "large", content: canRoster && (data.week || data.pulse) ? (
      <div className={`grid gap-4 ${data.week && data.pulse ? "xl:grid-cols-[minmax(0,1.65fr)_minmax(320px,1fr)]" : ""}`}>
          {data.week && <WeekAhead week={data.week} />}
          {data.pulse && <CoverageCard pulse={data.pulse} />}
        </div>
    ) : null },
    { id: "today", title: "Today’s roster", description: "Today’s shifts as a timeline", icon: Clock3, size: "medium", content: canRoster ? <TodayTimeline roster={data.roster} /> : null },
    { id: "attention", title: "Needs attention", description: "Things your role can act on", icon: AlertCircle, size: canRoster ? "medium" : "large", content: (
      <article className="overflow-hidden rounded-2xl border border-line bg-white">
          <header className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
            <div><h2 className="text-base font-semibold tracking-[-.02em]">Needs attention</h2><p className="mt-1 text-xs text-muted">Review the detail before taking action.</p></div>
            <span className={`grid h-7 min-w-7 place-items-center rounded-full px-2 text-xs font-semibold ${attention.length ? "bg-brand-600 text-[#fff]" : "bg-canvas text-muted"}`}>{attention.length}</span>
          </header>
          {attention.length ? (
            <>
              <ul className="stagger m-0 grid list-none gap-1.5 p-3 pt-1">
                {(showAllAttention ? attention : attention.slice(0, 4)).map((item) => {
                  const kind = attentionKinds[item.kind];
                  return (
                    <li key={item.id} className="group grid grid-cols-[36px_1fr_auto] items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-[#faf9f8]">
                      <span className={`grid size-9 place-items-center rounded-xl ${kind.tone}`}><kind.icon size={17} /></span>
                      <span className="min-w-0">
                        <strong className="block truncate text-sm font-medium text-ink">{item.title}</strong>
                        <span className="block truncate text-xs leading-5 text-muted">{item.participant && item.startsAt ? `${item.participant} · ${localDay.format(new Date(item.startsAt))}` : item.detail}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        {item.kind === "roster" && canAsk && !isMockMode && <button onClick={() => askAssistant("Fill the open shifts for the next 7 days")} title="Ask Sage to suggest a worker" className="grid size-8 place-items-center rounded-lg border border-[#dfe4e1] bg-[#f4f6f5] text-ink transition-colors hover:bg-[#eceeed]" aria-label={`Ask Sage about: ${item.title}`}><Sparkles size={15} /></button>}
                        <button onClick={() => navigate(kind.page)} className="secondary-button min-h-8! px-2.5! py-1! text-xs!">Review</button>
                      </span>
                    </li>
                  );
                })}
              </ul>
              {attention.length > 4 && <button onClick={() => setShowAllAttention((value) => !value)} className="w-full border-0 border-t border-line bg-[#fbfcfb] py-3 text-[13px] font-medium text-ink transition-colors hover:bg-[#f4f6f5]">{showAllAttention ? "Show fewer" : `Show all ${attention.length}`}</button>}
            </>
          ) : (
            <div className="px-6 pb-8 pt-4 text-center">
              <span className="mx-auto grid size-11 place-items-center rounded-full bg-[#e3f5ec] text-[#16815e]"><Check className="size-5" /></span>
              <p className="mt-3 text-sm font-medium text-ink">You’re all caught up</p>
              <p className="mt-1 text-xs leading-5 text-muted">Items your role can act on will appear here.</p>
            </div>
          )}
        </article>
    ) },
    ...(data.planner ? [
      { id: "tasks", title: "Tasks", description: "Your to-do list, and tasks for the team", icon: ListChecks, size: "medium" as const, content: <TasksWidget planner={data.planner} /> },
      { id: "appointments", title: "Appointments", description: "Meetings, plan reviews and visits in the next two weeks", icon: CalendarCheck2, size: "medium" as const, content: <AppointmentsWidget planner={data.planner} /> },
    ] : []),
    ...(insights?.counts && Object.values(insights.counts).some((value) => value !== undefined) ? [{ id: "team-snapshot", title: "Team snapshot", description: "Active staff, participants, incidents and expired documents", icon: UsersRound, size: "large" as const, content: <TeamSnapshot counts={insights.counts} /> }] : []),
    ...(insights?.announcements ? [{ id: "announcements", title: "Announcements", description: "Updates from the business to the team", icon: Megaphone, size: "medium" as const, content: <Announcements items={insights.announcements} canPost={Boolean(data.canAnnounce)} /> }] : []),
    ...(insights?.expiring ? [{ id: "expiring", title: "Expiring documents", description: "Worker checks and certificates running out", icon: FileWarning, size: "medium" as const, content: <ExpiringDocuments items={insights.expiring} /> }] : []),
    ...(insights?.workerCompliance ? [{ id: "worker-compliance", title: "Worker compliance", description: "Each worker’s required checks", icon: ShieldCheck, size: "medium" as const, content: <WorkerCompliance data={insights.workerCompliance} /> }] : []),
    ...(insights?.participantCompliance ? [{ id: "participant-compliance", title: "Participant compliance", description: "Each participant’s required records", icon: ClipboardCheck, size: "medium" as const, content: <ParticipantCompliance data={insights.participantCompliance} /> }] : []),
    ...(insights?.celebrations ? [{ id: "celebrations", title: "Celebrations", description: "Birthdays and work anniversaries", icon: Cake, size: "medium" as const, content: <Celebrations items={insights.celebrations} /> }] : []),
    ...(insights?.plansEnding ? [{ id: "plans-ending", title: "Plans & agreements ending", description: "NDIS plans and service agreements due for renewal", icon: CalendarClock, size: "medium" as const, content: <PlansEnding items={insights.plansEnding} /> }] : []),
    ...(!isMockMode && session.data?.permissions && (can(session.data, "participants", "read") || can(session.data, "finance", "read")) ? [{ id: "plan-budgets", title: "Plan budgets", description: "Plans booked past their budget, running out early or hardly used", icon: WalletCards, size: "medium" as const, content: <BudgetsWidget /> }] : []),
    ...(!isMockMode && session.data?.permissions ? [{ id: "policies", title: "Policies", description: can(session.data, "compliance", "read") ? "Reviews due and people behind on reading" : "Policies you still need to read", icon: FileCheck2, size: "medium" as const, content: <DocumentsWidget register={can(session.data, "compliance", "read")} /> }] : []),
    ...(insights?.reviews ? [{ id: "reviews", title: "Performance reviews", description: "Reviews due or overdue", icon: ClipboardCheck, size: "medium" as const, content: <Reviews items={insights.reviews} /> }] : []),
    ...(insights?.onboarding ? [{ id: "onboarding", title: "Onboarding", description: "New starters and what they still need", icon: UserPlus, size: "medium" as const, content: <Onboarding items={insights.onboarding} /> }] : []),
    ...(!isMockMode && session.data?.permissions && can(session.data, "ai_usage", "read") ? [{ id: "ai-credits", title: "AI credits", description: "This month's AI use, the forecast and days to the reset", icon: Gauge, size: "medium" as const, content: <AiCreditsWidget /> }] : []),
    { id: "shortcuts", title: "Jump back in", description: "Shortcuts to your workspaces", icon: ArrowUpRight, size: "large", content: shortcuts.length > 0 ? (
      <section aria-label="Jump back in">
          <h2 className="mb-3 text-base font-semibold tracking-[-.02em]">Jump back in</h2>
          <div className={`stagger grid gap-3 ${tileColumns(shortcuts.length)}`}>
            {shortcuts.map((item) => (
              <button key={item.page} onClick={() => navigate(item.page)} className="group flex items-center gap-3 rounded-2xl border border-line bg-white p-4 text-left transition-all duration-300 hover:-translate-y-1 hover:border-[#dfe4e1] hover:shadow-[0_18px_34px_-22px_rgba(20,22,26,.45)]">
                <span className={`grid size-11 shrink-0 place-items-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${item.tone}`}><item.icon size={19} strokeWidth={1.8} /></span>
                <span className="min-w-0 flex-1"><strong className="block truncate text-sm font-semibold text-ink">{item.title}</strong><span className="block truncate text-xs text-muted">{item.copy}</span></span>
                <ArrowUpRight size={16} className="shrink-0 text-[#b4bdb8] transition-all group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-brand-600" />
              </button>
            ))}
          </div>
        </section>
    ) : null },
  ];

  return (
    <section className="pinned-workspace-page grid gap-4">
      {/* Greeting banner */}
      <header className="soft-mesh relative isolate overflow-hidden rounded-[22px] border border-[#f0e6dd] p-6 sm:p-7">
        <svg aria-hidden viewBox="0 0 400 400" className="pointer-events-none absolute -right-16 -top-24 -z-10 size-[420px] text-brand-500/20"><g fill="none" stroke="currentColor" strokeWidth="1.5">{[60, 100, 140, 180].map((radius) => <circle key={radius} cx="200" cy="200" r={radius} />)}</g></svg>
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="min-w-0">
            <p className="m-0 inline-flex items-center gap-2 rounded-full border border-white bg-white/70 px-3 py-1 text-xs font-medium text-pine-800 backdrop-blur"><span className="live-dot size-1.5 bg-accent-500" />{longDate.format(new Date())}</p>
            <h1 className="mt-3 text-[clamp(26px,2.8vw,36px)]! font-semibold! leading-[1.12]! tracking-[-.035em]!">{greeting()}, <span className="text-brand-600">{session.data?.firstName ?? "there"}</span> <span aria-hidden>👋</span></h1>
            <p className="m-0 mt-2 max-w-[60ch] text-[15px] leading-6 text-copy">Your day, at a glance. {data.summary}</p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => setCustomising((value) => !value)} aria-pressed={customising} aria-label="Customise dashboard" title="Customise dashboard" className={`icon-button rounded-full! ${customising ? "border-[#cfd6d2]! bg-[#f4f6f5]! text-ink!" : ""}`}><LayoutGrid className="size-4" /></button>
            <button onClick={() => refetch()} disabled={isFetching} aria-label="Refresh overview" title="Refresh" className="icon-button rounded-full! disabled:opacity-50"><RefreshCw className={`size-4 ${isFetching ? "animate-spin" : ""}`} /></button>
            {canAsk && <button onClick={() => askAssistant()} className="secondary-button min-h-10! px-4!"><Sparkles size={16} className="text-brand-600" />Ask Sage</button>}
            {canCreateShift ? <button onClick={createShift} className="primary-button min-h-10! px-4!"><CalendarPlus size={16} />Create shift</button>
              : canMyShifts ? <button onClick={() => navigate("shifts")} className="primary-button min-h-10! px-4!">My shifts<ArrowRight size={16} /></button>
              : canRoster ? <button onClick={() => navigate("roster")} className="primary-button min-h-10! px-4!">View roster<ArrowRight size={16} /></button> : null}
          </div>
        </div>
        {canAsk && (
          <div className="mt-5 flex flex-wrap gap-2">
            {[...(canRoster && openThisWeek > 0 ? [`Fill the ${openThisWeek} open shift${openThisWeek === 1 ? "" : "s"} this week`] : []), "What needs my attention today?", "Who has the fewest hours this week?"].map((prompt) => (
              <button key={prompt} onClick={() => askAssistant(prompt.startsWith("Fill") ? "Fill the open shifts for the next 7 days" : prompt)} className="inline-flex items-center gap-1.5 rounded-full border border-white bg-white/75 px-3 py-1.5 text-xs font-medium text-copy shadow-[0_1px_2px_rgba(20,22,26,.05)] backdrop-blur transition-all hover:-translate-y-px hover:bg-white hover:text-ink"><Sparkles size={12} className="text-brand-600" />{prompt}</button>
            ))}
          </div>
        )}
      </header>

      {setUp.query.data?.visible && <SetupChecklist data={setUp.query.data} onChoose={setUp.choose} />}

      {!isMockMode && <BotsAtWork />}

      <AwaitingReview enabled={!isMockMode && allowed("notes") && can(session.data, "shift_notes", "review")} />

      <WidgetBoard
        widgets={boardWidgets}
        defaults={boardWidgets.map((widget) => widget.id)}
        saved={data.layout}
        scope={session.data?.organisation.id ?? "workspace"}
        customising={customising}
        onDone={() => setCustomising(false)}
        extras={setUp.query.data && !setUp.query.data.visible ? [{ id: "get-set-up", title: "Get set up", description: "The checklist for setting up your business", icon: ListChecks, onAdd: () => setUp.choose({ action: "show" }) }] : []}
      />

      <p className="m-0 text-xs text-muted">{isMockMode ? "Sample overview · Fictional people and activity" : "Workspace overview"} · Last retrieved {localTime.format(dataUpdatedAt)}</p>
    </section>
  );
}

/** Roster coverage for the next seven days: one headline figure as a ring, with its two counts. */
function CoverageCard({ pulse }: { pulse: NonNullable<DashboardData["pulse"]> }) {
  const radius = 54;
  const length = 2 * Math.PI * radius;
  // No shifts in the next week is not "100% covered": say there is nothing to cover yet.
  const empty = pulse.total === 0;
  const tone = empty ? { stroke: "#cfd6d2", label: "No shifts yet", pill: "bg-[#ebf0ed] text-muted" } : pulse.coverage >= 90 ? { stroke: "#16815e", label: "Strong", pill: "bg-[#e3f5ec] text-[#16815e]" } : pulse.coverage >= 70 ? { stroke: "#b8901f", label: "Fair", pill: "bg-[#fbf3d9] text-[#8a6a12]" } : { stroke: "#c44d63", label: "Needs attention", pill: "bg-[#fbe6ea] text-[#c44d63]" };
  return (
    <article className="flex flex-col rounded-2xl border border-line bg-white p-6">
      <div className="flex items-start justify-between gap-3">
        <div><h2 className="text-base font-semibold tracking-[-.02em]">Roster coverage</h2><p className="mt-1 text-xs text-muted">Shifts with a worker · next 7 days</p></div>
        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone.pill}`}><ShieldCheck size={13} />{tone.label}</span>
      </div>
      <div className="my-5 flex flex-1 items-center gap-6">
        <div className="relative size-[132px] shrink-0" role="img" aria-label={empty ? "No shifts are booked in the next 7 days" : `${pulse.coverage}% of shifts in the next 7 days have a worker`}>
          <svg viewBox="0 0 132 132" className="size-full -rotate-90">
            <circle cx="66" cy="66" r={radius} fill="none" stroke="#ebf0ed" strokeWidth="11" />
            <circle className="ring-draw" cx="66" cy="66" r={radius} fill="none" stroke={tone.stroke} strokeWidth="11" strokeLinecap="round" strokeDasharray={length} strokeDashoffset={empty ? length : length * (1 - pulse.coverage / 100)} style={{ "--ring-length": length } as CSSProperties} />
          </svg>
          <div className="absolute inset-0 grid place-content-center text-center">
            <strong className="text-[30px] font-semibold leading-none tracking-[-.04em] text-ink tabular-nums"><CountUp value={empty ? "–" : `${pulse.coverage}%`} /></strong>
            <span className="mt-1 text-[11px] text-muted">{empty ? "nothing booked" : "covered"}</span>
          </div>
        </div>
        <dl className="m-0 grid flex-1 gap-3">
          <div className="rounded-xl bg-[#f4f7f5] px-4 py-4"><dt className="text-xs text-muted">Confirmed</dt><dd className="m-0 mt-0.5 text-xl font-semibold tracking-[-.03em] text-ink tabular-nums"><CountUp value={String(pulse.confirmed)} /></dd></div>
          <div className={`rounded-xl px-4 py-3 ${pulse.needsAction ? "bg-[#fbf3d9]" : "bg-[#f4f7f5]"}`}><dt className="text-xs text-muted">Need action</dt><dd className={`m-0 mt-0.5 text-xl font-semibold tracking-[-.03em] tabular-nums ${pulse.needsAction ? "text-[#8a6a12]" : "text-ink"}`}><CountUp value={String(pulse.needsAction)} /></dd></div>
        </dl>
      </div>
      <button onClick={() => navigate("roster")} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink">{pulse.total ? `Review ${pulse.total} scheduled shifts` : "Open the roster"}<ArrowRight size={15} /></button>
    </article>
  );
}

// The first series takes the workspace colour; the second is whichever partner colour stays clearly different from it.
// Every theme's pair is checked for colour-vision separation and contrast (see the chart colours in tailwind.css).
const ASSIGNED = "var(--chart-main)";
const OPEN = "var(--chart-second)";

/** Shifts per day for the next seven days, stacked: assigned + still open. */
function WeekAhead({ week }: { week: NonNullable<DashboardData["week"]> }) {
  const top = Math.max(4, ...week.map((day) => day.total));
  const total = week.reduce((sum, day) => sum + day.total, 0);
  const open = week.reduce((sum, day) => sum + day.open, 0);
  const plot = 132;
  return (
    <article className="rounded-2xl border border-line bg-white p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="text-base font-semibold tracking-[-.02em]">Week ahead</h2><p className="mt-1 text-xs text-muted">Shifts per day for the next 7 days</p></div>
        <ul className="m-0 flex list-none items-center gap-4 p-0 text-xs text-copy">
          <li className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: ASSIGNED }} />Assigned <strong className="font-semibold text-ink tabular-nums">{total - open}</strong></li>
          <li className="flex items-center gap-1.5"><i className="size-2.5 rounded-[3px]" style={{ background: OPEN }} />Open <strong className="font-semibold text-ink tabular-nums">{open}</strong></li>
        </ul>
      </header>
      {total === 0 ? (
        <p className="mb-0 mt-6 rounded-xl bg-[#f4f7f5] p-6 text-center text-sm text-muted">No shifts are scheduled in the next 7 days.</p>
      ) : (
        <div className="relative mt-6" aria-hidden>
          <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: plot }}>{[0, 0.5, 1].map((line) => <span key={line} className="absolute inset-x-0 border-t border-dashed border-[#e9eeeb]" style={{ top: `${line * 100}%` }} />)}</div>
          <div className="relative grid grid-cols-7 gap-2">
            {week.map((day, index) => {
              const date = new Date(`${day.date}T12:00:00`);
              const isToday = day.date === new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD in the viewer's zone
              const assigned = day.total - day.open;
              const scale = (count: number) => (count / top) * (plot - 18);
              return (
                <button key={day.date} onClick={() => navigate("roster")} className="group relative flex flex-col items-center rounded-lg outline-offset-4 focus-visible:outline-2" tabIndex={-1}>
                  <span className="flex w-full flex-col items-center justify-end" style={{ height: plot }}>
                    <span className="mb-1 text-[11px] font-medium text-muted tabular-nums">{day.total || ""}</span>
                    {day.open > 0 && <span className="bar-rise w-full max-w-[44px] rounded-t-[4px]" style={{ height: Math.max(4, scale(day.open)), background: OPEN, marginBottom: assigned ? 2 : 0, animationDelay: `${index * 50 + 120}ms` }} />}
                    {assigned > 0 && <span className={`bar-rise w-full max-w-[44px] ${day.open ? "" : "rounded-t-[4px]"}`} style={{ height: Math.max(4, scale(assigned)), background: ASSIGNED, animationDelay: `${index * 50}ms` }} />}
                    {day.total === 0 && <span className="h-[3px] w-full max-w-[44px] rounded-full bg-[#e1e7e3]" />}
                  </span>
                  <span className={`mt-2 grid justify-items-center rounded-lg px-2 py-1 text-[11px] leading-4 ${isToday ? "bg-pine-800 text-[#fff]" : "text-muted group-hover:bg-[#f1f5f3]"}`}>
                    <span className="font-medium">{isToday ? "Today" : weekday.format(date)}</span><span className="tabular-nums opacity-80">{date.getDate()}</span>
                  </span>
                  <span role="tooltip" className="pointer-events-none absolute bottom-[calc(100%-18px)] left-1/2 z-10 w-max -translate-x-1/2 translate-y-1 rounded-lg bg-ink px-3 py-2 text-left text-[11px] leading-5 text-white opacity-0 shadow-lg transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100">
                    <strong className="block font-semibold">{fullDay.format(date)}</strong>
                    <span className="flex items-center gap-1.5"><i className="size-2 rounded-[2px]" style={{ background: ASSIGNED }} />{assigned} assigned</span>
                    <span className="flex items-center gap-1.5"><i className="size-2 rounded-[2px]" style={{ background: OPEN }} />{day.open} open</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
      <table className="sr-only">
        <caption>Shifts per day for the next 7 days</caption>
        <thead><tr><th scope="col">Day</th><th scope="col">Assigned</th><th scope="col">Open</th><th scope="col">Total</th></tr></thead>
        <tbody>{week.map((day) => <tr key={day.date}><th scope="row">{fullDay.format(new Date(`${day.date}T12:00:00`))}</th><td>{day.total - day.open}</td><td>{day.open}</td><td>{day.total}</td></tr>)}</tbody>
      </table>
    </article>
  );
}

function TodayTimeline({ roster }: { roster: DashboardData["roster"] }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 px-6 pb-2 pt-5">
        <div><h2 className="text-base font-semibold tracking-[-.02em]">Today’s roster</h2><p className="mt-1 text-xs text-muted">{roster.length ? `${roster.length} shift${roster.length === 1 ? "" : "s"} · people and support, in one place` : "People and support, in one place."}</p></div>
        <button onClick={() => navigate("roster")} className="secondary-button">Open roster<ArrowUpRight size={15} /></button>
      </header>
      {roster.length ? (
        <ol className="stagger relative m-0 list-none px-6 pb-5 pt-2">
          <span aria-hidden className="absolute bottom-8 left-[calc(1.5rem+73px)] top-6 w-px bg-[#e5eae7]" />
          {roster.map((shift) => {
            const status = shiftStatus[shift.status] ?? shiftStatus.Confirmed;
            const open = shift.status === "Needs worker";
            return (
              <li key={shift.id}>
                <button onClick={() => navigate("roster")} className="group relative grid w-full grid-cols-[62px_22px_1fr] items-center gap-0 py-2 text-left">
                  <time className="text-xs font-medium text-muted tabular-nums">{shift.startsAt ? localTime.format(new Date(shift.startsAt)) : shift.time}</time>
                  <span className={`relative z-[1] mx-auto size-2.5 rounded-full ring-4 ring-white ${status.dot} ${shift.status === "In progress" ? "live-dot" : ""}`} />
                  <span className="ml-3 flex min-w-0 items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors group-hover:border-line group-hover:bg-[#fbfcfb]">
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${open ? "border border-dashed border-[#cfd6d2] bg-[#fbf3d9] text-[#8a6a12]" : "bg-[#f4f6f5] text-ink"}`}>{open ? "?" : initials(shift.worker)}</span>
                    <span className="min-w-0 flex-1"><strong className="block truncate text-sm font-medium text-ink">{shift.participant}</strong><span className={`block truncate text-xs ${open ? "text-[#8a6a12]" : "text-muted"}`}>{open ? "No worker assigned yet" : `with ${shift.worker}`}</span></span>
                    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${status.pill}`}><status.icon size={12} />{shift.status}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="px-6 pb-8 pt-4 text-center">
          <span className="mx-auto grid size-11 place-items-center rounded-full bg-[#f4f7f5] text-muted"><CalendarDays className="size-5" /></span>
          <p className="mt-3 text-sm font-medium text-ink">No shifts today</p>
          <p className="mt-1 text-xs leading-5 text-muted">Shifts scheduled for today will appear here as a timeline.</p>
        </div>
      )}
    </article>
  );
}

/** Reviewers: a one-line prompt when shift notes are waiting (shares the navigation badge's count query). */
function AwaitingReview({ enabled }: { enabled: boolean }) {
  const count = useQuery({ queryKey: noteCountKey("submitted"), queryFn: () => fetchNoteCount("submitted"), enabled, staleTime: 30_000 });
  if (!enabled || !count.data) return null;
  return (
    <button onClick={() => navigate("notes")} className="group flex w-full items-center gap-3 rounded-2xl border border-[#dfe4e1] bg-[#f4f6f5] px-5 py-3.5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[#cfd6d2] hover:shadow-[0_14px_28px_-16px_rgba(124,47,18,.3)]">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white"><NotebookPen size={18} /></span>
      <span className="min-w-0 flex-1"><strong className="block text-[14px] font-semibold text-ink"><CountUp value={String(count.data)} /> shift {count.data === 1 ? "note" : "notes"} awaiting review</strong><span className="text-[12.5px] text-copy">Approve them for the participant record, or return them with a comment.</span></span>
      <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink">Review<ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" /></span>
    </button>
  );
}
