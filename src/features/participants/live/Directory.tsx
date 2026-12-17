import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CalendarDays, ChevronRight, ClipboardList, FileWarning, Search, TriangleAlert, UserRoundCheck, UserRoundPlus, UsersRound, X, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { forgetLinkParam, readLinkParam } from "../../onboarding/model";
import { CountUp } from "../../../components/CountUp";
import { PageHeader } from "../../../components/PageHeader";
import { Pagination, usePagination } from "../../../components/Pagination";
import { Select } from "../../../components/Select";
import { HeaderSkeleton, Skeleton, TableSkeleton } from "../../../components/Skeleton";
import { canAccessPage } from "../../../config/product";
import { api } from "../../../api";
import { liveApi } from "../../../liveApi";
import type { Participant } from "../../../types";
import { ImportButton } from "../../integrations/live/ImportButton";
import { AddParticipantModal } from "./AddParticipantModal";
import { canManageParticipants, endsIn, formatDate, formatDayTime, formatMoney, formatNdis, fullName, initialsOf, managementLabel, navigate, planState, plural, StatusPill } from "./shared";

type Row = Participant & { name: string; plan?: ReturnType<typeof planState>; nextShift?: number };
const tabs = [["all", "All participants"], ["active", "Active"], ["intake", "Intake"], ["inactive", "Inactive"]] as const;
const WEEK_MS = 7 * 86_400_000;

export function Directory({ role, onOpen }: { role: string; onOpen: (id: string) => void }) {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  const canManage = canManageParticipants(session.data ?? { role });
  const canRoster = canAccessPage(session.data ?? { role }, "roster");
  const directory = useQuery({ queryKey: ["participants", "directory"], queryFn: liveApi.participantDirectory });
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("all");
  const [sort, setSort] = useState("name");
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  // `#/participants?action=add-participant` (from the set-up checklist) opens the form once access is known.
  useEffect(() => {
    if (!session.data || readLinkParam("action", ["add-participant"] as const) === undefined) return;
    forgetLinkParam("action");
    if (canManage) setAdding(true);
  }, [session.data, canManage]);

  const rows = useMemo<Row[]>(() => (directory.data ?? []).map((person) => ({ ...person, name: fullName(person), plan: person.currentPlan ? planState(person.currentPlan) : undefined, nextShift: person.nextShiftAt ? new Date(person.nextShiftAt).getTime() : undefined })), [directory.data]);
  const counts = useMemo(() => ({ all: rows.length, active: rows.filter((row) => row.status === "active").length, intake: rows.filter((row) => row.status === "intake").length, inactive: rows.filter((row) => row.status === "inactive" || row.status === "exited").length }), [rows]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    const digits = term.replace(/\s+/g, "");
    const last = Number.MAX_SAFE_INTEGER;
    return rows
      .filter((row) => tab === "all" || (tab === "inactive" ? row.status === "inactive" || row.status === "exited" : row.status === tab))
      .filter((row) => !term || `${row.name} ${row.preferredName ?? ""}`.toLowerCase().includes(term) || (digits.length > 0 && (row.ndisNumber ?? "").includes(digits)))
      .sort((a, b) => (sort === "plan" ? (a.plan?.remaining ?? last) - (b.plan?.remaining ?? last) : sort === "shift" ? (a.nextShift ?? last) - (b.nextShift ?? last) : 0) || a.name.localeCompare(b.name));
  }, [rows, tab, query, sort]);
  const { pageItems, pagination } = usePagination(visible);

  if (directory.isLoading) {
    return <section className="pinned-workspace-page" role="status" aria-label="Loading participants"><HeaderSkeleton /><div className="mb-5 grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="grid gap-3 p-5"><Skeleton className="h-4 w-28" /><Skeleton className="h-8 w-16" /><Skeleton className="h-3 w-36" /></div>)}</div><TableSkeleton rows={7} columns={5} label="Loading participants" /></section>;
  }

  const now = Date.now();
  const active = rows.filter((row) => row.status === "active");
  const withShift = active.filter((row) => row.nextShift !== undefined && row.nextShift - now <= WEEK_MS).length;
  const ending = active.filter((row) => row.plan?.state === "ending").length;
  const lapsed = active.filter((row) => !row.plan || row.plan.state === "ended").length;
  const stats: Array<{ icon: LucideIcon; tone: string; title: string; value: string; detail: string }> = [
    { icon: UsersRound, tone: "bg-[#f4f6f5] text-ink", title: "Active participants", value: String(counts.active), detail: `${plural(counts.all, "record")} on file` },
    { icon: ClipboardList, tone: "bg-[#fbf3d9] text-[#8a6a12]", title: "In intake", value: String(counts.intake), detail: counts.intake ? "Records still being set up" : "Nobody waiting to start" },
    canRoster
      ? { icon: UserRoundCheck, tone: "bg-[#e3f5ec] text-[#16815e]", title: "With a shift in the next 7 days", value: String(withShift), detail: counts.active ? `${Math.max(0, counts.active - withShift)} active with nothing booked` : "No active participants yet" }
      : { icon: FileWarning, tone: "bg-[#fbe6ea] text-[#c44d63]", title: "Without a current plan", value: String(lapsed), detail: lapsed ? "Active, with no plan covering today" : "Every active participant has a plan" },
    { icon: CalendarClock, tone: "bg-[#ebf0ed] text-pine-700", title: "Plans ending within 60 days", value: String(ending), detail: canRoster && lapsed ? `${lapsed} active without a current plan` : ending ? "Book plan reviews before they lapse" : "No reviews due soon" },
  ];
  const columns = canRoster ? "grid-cols-[1.6fr_.8fr_1.15fr_1.1fr_1.25fr_20px]" : "grid-cols-[1.6fr_.8fr_1.15fr_1.1fr_20px]";
  const sorts = [{ value: "name", label: "Sort: Name" }, { value: "plan", label: "Sort: Plan end date" }, ...(canRoster ? [{ value: "shift", label: "Sort: Next shift" }] : [])];

  return (
    <section className="pinned-workspace-page">
      <PageHeader category="Care delivery" title="Participants" description="Everyone you support, where their plan stands and what is booked next.">
        {canRoster && <button className="secondary-button" onClick={() => navigate("roster")}><CalendarDays size={15} />Open roster</button>}
        <ImportButton kinds={["participants"]} />
        {canManage && <button className="primary-button" onClick={() => setAdding(true)}><UserRoundPlus size={15} />Add participant</button>}
      </PageHeader>

      {directory.isError ? (
        <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load your participants. <button className="font-semibold underline" onClick={() => directory.refetch()}>Try again</button></div>
      ) : (
        <>
          <div className="stagger mb-5 grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-2 xl:grid-cols-4">
            {stats.map((stat, index) => (
              <div key={stat.title} className={`p-5 ${index > 0 ? "border-t border-line sm:border-t-0 sm:border-l" : ""} ${index === 2 ? "sm:border-l-0 sm:border-t xl:border-l xl:border-t-0" : ""} ${index === 3 ? "sm:border-t xl:border-t-0" : ""}`}>
                <div className="flex items-center gap-2.5"><span className={`grid size-8 place-items-center rounded-lg ${stat.tone}`}><stat.icon size={16} strokeWidth={1.9} /></span><span className="text-[13px] font-medium text-muted">{stat.title}</span></div>
                <strong className="mt-4 block text-[30px] font-semibold leading-none tracking-[-.035em] text-ink tabular-nums"><CountUp value={stat.value} /></strong>
                <span className="mt-2 block text-xs leading-5 text-muted">{stat.detail}</span>
              </div>
            ))}
          </div>

          <article className="overflow-hidden rounded-2xl border border-line bg-white">
            <div className="flex flex-wrap items-center gap-3 border-b border-line p-3">
              <div role="tablist" aria-label="Filter by status" className="workspace-tabs mb-0!">
                {tabs.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "active" : ""} onClick={() => setTab(id)}>{name}<span className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === id ? "bg-[#f4f6f5] text-ink" : "bg-white/70 text-muted"}`}>{counts[id]}</span></button>)}
              </div>
              <label className="ml-auto flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 sm:max-w-[320px]">
                <Search className="size-4 text-muted" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or NDIS number…" aria-label="Search participants" className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" />
                {query && <button className="border-0 bg-transparent text-muted" aria-label="Clear search" onClick={() => setQuery("")}><X className="size-3.5" /></button>}
              </label>
              <Select size="sm" className="w-[190px]" ariaLabel="Sort participants" value={sort} onChange={setSort} options={sorts} />
            </div>

            {visible.length === 0 ? (
              <div className="grid place-items-center gap-2 px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><UsersRound className="size-5" /></span>
                <strong className="text-sm font-semibold text-ink">{rows.length ? "No one matches that filter" : "No participants yet"}</strong>
                <p className="m-0 max-w-[40ch] text-[13px] text-muted">{rows.length ? "Try a different status or clear the search." : canManage ? "Add your first participant to start planning their supports." : "Participants appear here once a coordinator adds them."}</p>
                {rows.length > 0 ? <button className="secondary-button mt-2" onClick={() => { setQuery(""); setTab("all"); }}>Clear filters</button> : canManage && <button className="primary-button mt-2" onClick={() => setAdding(true)}><UserRoundPlus size={15} />Add participant</button>}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className={canRoster ? "min-w-[900px]" : "min-w-[720px]"}>
                  <div className={`grid items-center gap-4 bg-[#fbfcfb] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[.04em] text-muted ${columns}`}>
                    <span>Participant</span><span>Status</span><span>Plan</span><span>Plan ends</span>{canRoster && <span>Next shift</span>}<span />
                  </div>
                  {pageItems.map((row) => (
                    <button key={row.id} onClick={() => onOpen(row.id)} aria-label={`Open ${row.name}`} className={`data-row grid w-full items-center gap-4 border-0 border-t border-[#ecf0ed] bg-white px-5 py-3 text-left transition-colors hover:bg-[#faf9f8] ${columns}`}>
                      <span className="flex min-w-0 items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f4f6f5] text-[12px] font-semibold text-ink">{initialsOf(row.name)}</span>
                        <span className="min-w-0">
                          <strong className="flex items-center gap-1.5 text-[13.5px] font-semibold text-ink"><span className="truncate">{row.name}</span>{row.criticalAlerts.length > 0 && <TriangleAlert className="size-3.5 shrink-0 text-[#c44d63]" aria-label={`${plural(row.criticalAlerts.length, "critical alert")}`} />}</strong>
                          <span className="block truncate text-[12px] text-muted">NDIS {formatNdis(row.ndisNumber)}</span>
                        </span>
                      </span>
                      <span><StatusPill status={row.status} /></span>
                      <span className="min-w-0">{row.currentPlan ? <><span className="block truncate text-[13px] text-ink">{managementLabel[row.currentPlan.management]}</span><span className="block truncate text-[12px] text-muted tabular-nums">{formatMoney(row.currentPlan.totalBudget)} budget</span></> : <span className="text-[12.5px] text-muted">No plan on file</span>}</span>
                      <span className="min-w-0">{row.currentPlan && row.plan ? <>
                        <span className="block truncate text-[13px] text-ink">{formatDate(row.currentPlan.endsOn)}</span>
                        {row.plan.state === "ending" && <span className="mt-0.5 inline-flex rounded-full bg-[#fbf3d9] px-2 py-0.5 text-[11.5px] font-semibold text-[#8a6a12]">{sentenceCase(endsIn(row.plan.remaining))}</span>}
                        {row.plan.state === "ended" && <span className="mt-0.5 inline-flex rounded-full bg-[#fbe6ea] px-2 py-0.5 text-[11.5px] font-semibold text-[#c44d63]">Plan ended</span>}
                        {row.plan.state === "upcoming" && <span className="block truncate text-[12px] text-muted">Starts {formatDate(row.currentPlan.startsOn)}</span>}
                        {row.plan.state === "current" && <span className="block truncate text-[12px] text-muted">{plural(row.plan.remaining, "day")} left</span>}
                      </> : <span className="text-[12.5px] text-muted">—</span>}</span>
                      {canRoster && <span className="min-w-0">{row.nextShiftAt ? <span className="block truncate text-[13px] text-ink">{formatDayTime(row.nextShiftAt)}</span> : <span className="text-[12.5px] text-muted">Nothing scheduled</span>}</span>}
                      <ChevronRight className="size-4 text-[#b4bdb8]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Pagination {...pagination} label="participants" />
          </article>
          <p className="m-0 mt-3 text-xs text-muted">Plan shows the plan covering today, or the most recent one on file. A plan is flagged when it ends within 60 days.</p>
        </>
      )}

      {adding && <AddParticipantModal onClose={() => setAdding(false)} onCreated={(person) => { setAdding(false); onOpen(person.id); }} />}
    </section>
  );
}

const sentenceCase = (value: string) => value.replace(/^\w/, (letter) => letter.toUpperCase());
