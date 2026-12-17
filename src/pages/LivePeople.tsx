import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BriefcaseBusiness, CalendarDays, CalendarSearch, KeyRound, RotateCcw, UserRoundX, ChevronRight, Clock3, Mail, Phone, Search, Sparkles, UserRoundCheck, UserRoundPlus, UsersRound, X, type LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { api } from "../api";
import { CountUp } from "../components/CountUp";
import { PageHeader } from "../components/PageHeader";
import { ImportButton } from "../features/integrations/live/ImportButton";
import { Pagination, usePagination } from "../components/Pagination";
import { Select } from "../components/Select";
import { HeaderSkeleton, Skeleton, TableSkeleton } from "../components/Skeleton";
import { can, canAccessPage } from "../config/product";
import { RemoveWorker, useReturnWorker } from "../features/people/RemovePerson";
import { forgetLinkParam, readLinkParam } from "../features/onboarding/model";
import { AppAccessBadge, AppAccessCard } from "../features/people/AppAccess";
import { AddWorkerByCode } from "../features/people/AddWorkerByCode";
import { AvailabilityEditor } from "../features/availability/AvailabilityEditor";
import { CredentialsCard } from "../features/people/CredentialsCard";
import { openRosterFor } from "../features/roster/components/RosterFilter";
import { ApiError, appAccessApi, liveApi } from "../liveApi";
import type { Page, Shift, Worker } from "../types";

type Person = Worker & { employmentType?: string; phone?: string; createdAt?: string };
type Row = Person & { name: string; weekHours: number; weekShifts: number; next?: Shift; upcoming: Shift[]; recent: Shift[] };

const STANDARD_WEEK = 38; // hours; the reference full-time week used for the load bar
const navigate = (detail: Page) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail }));
const askSage = (prompt: string) => window.dispatchEvent(new CustomEvent("provider-assistant", { detail: prompt }));
const dayTime = new Intl.DateTimeFormat("en-AU", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const dateOnly = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric" });
const hoursOf = (shift: Shift) => (new Date(shift.endsAt).getTime() - new Date(shift.startsAt).getTime()) / 3_600_000;
const trim = (value: number) => value.toFixed(1).replace(/\.0$/, "");
const initials = (person: Person) => `${person.firstName[0] ?? ""}${person.lastName[0] ?? ""}`.toUpperCase();
const label = (value: string) => value.replaceAll("_", " ").replace(/^\w/, (letter) => letter.toUpperCase());

const statusStyle: Record<string, { pill: string; dot: string }> = {
  active: { pill: "bg-[#e3f5ec] text-[#16815e]", dot: "bg-[#16815e]" },
  onboarding: { pill: "bg-[#fbf3d9] text-[#8a6a12]", dot: "bg-[#d4a72c]" },
  inactive: { pill: "bg-[#ebf0ed] text-muted", dot: "bg-[#a3a69d]" },
  terminated: { pill: "bg-[#fbe6ea] text-[#c44d63]", dot: "bg-[#c44d63]" },
};
const tabs = [["all", "All people"], ["active", "Active"], ["onboarding", "Onboarding"], ["inactive", "Inactive or left"]] as const;
const sorts = [["name", "Name"], ["most", "Most hours"], ["fewest", "Fewest hours"]] as const;

function StatusPill({ status }: { status: string }) {
  const style = statusStyle[status] ?? statusStyle.inactive;
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${style.pill}`}><i className={`size-1.5 rounded-full ${style.dot}`} />{label(status)}</span>;
}

function LoadBar({ hours }: { hours: number }) {
  const share = Math.min(100, (hours / STANDARD_WEEK) * 100);
  const tone = hours > STANDARD_WEEK ? "bg-[#c44d63]" : hours >= STANDARD_WEEK * 0.85 ? "bg-[#d4a72c]" : "bg-brand-500";
  return <span className="mt-1.5 block h-1.5 w-full max-w-[140px] overflow-hidden rounded-full bg-[#ebf0ed]" aria-hidden><i className={`bar-grow block h-full rounded-full ${tone}`} style={{ width: `${Math.max(hours ? 4 : 0, share)}%` }} /></span>;
}

export function LivePeople() {
  const session = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: 60_000 });
  const canRoster = canAccessPage(session.data, "roster");
  const canRecruit = canAccessPage(session.data, "recruitment");
  const canManageTeam = can(session.data, "workforce", "manage");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const bringBack = useReturnWorker();
  const people = useQuery({ queryKey: ["employees"], queryFn: liveApi.employees });
  const shifts = useQuery({ queryKey: ["shifts"], queryFn: () => liveApi.shifts(), enabled: canRoster });
  const [tab, setTab] = useState<(typeof tabs)[number][0]>("all");
  const [sort, setSort] = useState<(typeof sorts)[number][0]>("name");
  const [query, setQuery] = useState("");
  // Who can sign in to the shift app; a filter shows the people still without it.
  const access = useQuery({ queryKey: ["app-access-states"], queryFn: appAccessApi.states, enabled: can(session.data, "workforce", "read"), retry: false, staleTime: 30_000 });
  const accessStates = access.data?.states ?? {};
  const [noApp, setNoApp] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [byCode, setByCode] = useState(false);
  const canLink = canManageTeam || can(session.data, "access", "manage");
  const [addError, setAddError] = useState("");
  // `#/people?action=add-worker` (or `add-by-code`), from the set-up checklist, opens that form once access is known.
  useEffect(() => {
    if (!session.data) return;
    const action = readLinkParam("action", ["add-worker", "add-by-code"] as const);
    if (!action) return;
    forgetLinkParam("action");
    if (action === "add-worker" && canRecruit) setAdding(true);
    else if (canLink) setByCode(true);
  }, [session.data, canRecruit, canLink]);
  const queryClient = useQueryClient();
  const addPerson = useMutation({
    mutationFn: liveApi.createEmployee,
    onSuccess: (person) => {
      queryClient.invalidateQueries({ queryKey: ["employees"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      setAdding(false);
      window.dispatchEvent(new CustomEvent("provider-notice", { detail: `${person.firstName} ${person.lastName} added to your team.` }));
    },
    onError: (problem) => setAddError(problem instanceof ApiError ? problem.message : "We couldn’t add this person. Please try again."),
  });
  const submitPerson = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAddError("");
    const data = Object.fromEntries(new FormData(event.currentTarget).entries()) as Record<string, string>;
    addPerson.mutate({ firstName: data.firstName.trim(), lastName: data.lastName.trim(), email: data.email.trim(), phone: data.phone?.trim() || undefined, jobTitle: data.jobTitle.trim(), employmentType: data.employmentType, status: data.status === "active" ? "active" : "onboarding" });
  };

  // One pass over the two lists: per-person hours this week, next shift, upcoming and recent history.
  const rows = useMemo<Row[]>(() => {
    const now = Date.now();
    const weekStart = new Date(); weekStart.setHours(0, 0, 0, 0); weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7));
    const weekEnd = weekStart.getTime() + 7 * 86_400_000;
    const byPerson = new Map<string, Shift[]>();
    for (const shift of shifts.data ?? []) {
      if (!shift.employeeId || shift.status === "cancelled") continue;
      const list = byPerson.get(shift.employeeId); if (list) list.push(shift); else byPerson.set(shift.employeeId, [shift]);
    }
    return ((people.data ?? []) as Person[]).map((person) => {
      const mine = (byPerson.get(person.id) ?? []).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      const week = mine.filter((shift) => { const start = new Date(shift.startsAt).getTime(); return start >= weekStart.getTime() && start < weekEnd; });
      const upcoming = mine.filter((shift) => new Date(shift.endsAt).getTime() > now && shift.status !== "completed");
      return { ...person, name: `${person.firstName} ${person.lastName}`, weekHours: week.reduce((sum, shift) => sum + hoursOf(shift), 0), weekShifts: week.length, next: upcoming[0], upcoming: upcoming.slice(0, 5), recent: mine.filter((shift) => shift.status === "completed").slice(-5).reverse() };
    });
  }, [people.data, shifts.data]);

  const counts = useMemo(() => ({ all: rows.length, active: rows.filter((row) => row.status === "active").length, onboarding: rows.filter((row) => row.status === "onboarding").length, inactive: rows.filter((row) => row.status === "inactive" || row.status === "terminated").length }), [rows]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return rows
      .filter((row) => tab === "all" || (tab === "inactive" ? row.status === "inactive" || row.status === "terminated" : row.status === tab))
      .filter((row) => !term || `${row.name} ${row.email} ${row.jobTitle} ${row.employmentType ?? ""}`.toLowerCase().includes(term))
      .filter((row) => !noApp || (row.status !== "terminated" && (accessStates[row.id] ?? "none") !== "active"))
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : sort === "most" ? b.weekHours - a.weekHours || a.name.localeCompare(b.name) : a.weekHours - b.weekHours || a.name.localeCompare(b.name)));
  }, [rows, tab, query, sort, noApp, accessStates]);
  const { pageItems, pagination } = usePagination(visible);
  const selected = rows.find((row) => row.id === selectedId) ?? null;

  useEffect(() => {
    if (!selected) return;
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setSelectedId(null); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [selected]);

  if (people.isLoading) {
    return <section className="pinned-workspace-page" role="status" aria-label="Loading workforce"><HeaderSkeleton /><div className="mb-5 grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }, (_, index) => <div key={index} className="grid gap-3 p-5"><Skeleton className="h-4 w-28" /><Skeleton className="h-8 w-16" /><Skeleton className="h-3 w-36" /></div>)}</div><TableSkeleton rows={7} columns={5} label="Loading people" /></section>;
  }

  const rostered = rows.filter((row) => row.weekShifts > 0).length;
  const weekHours = rows.reduce((sum, row) => sum + row.weekHours, 0);
  const stats: Array<{ icon: LucideIcon; tone: string; title: string; value: string; detail: string }> = [
    { icon: UsersRound, tone: "bg-[#f4f6f5] text-ink", title: "Active team", value: String(counts.active), detail: `${counts.all} ${counts.all === 1 ? "person" : "people"} on file` },
    { icon: UserRoundPlus, tone: "bg-[#fbf3d9] text-[#8a6a12]", title: "Onboarding", value: String(counts.onboarding), detail: counts.onboarding ? "Not yet available to roster" : "Nobody waiting to start" },
    ...(canRoster ? [
      { icon: UserRoundCheck, tone: "bg-[#e3f0fb] text-[#1a6fb0]", title: "On the roster this week", value: String(rostered), detail: counts.active ? `${Math.max(0, counts.active - rostered)} active without a shift` : "No active staff yet" },
      { icon: Clock3, tone: "bg-[#f1eafa] text-[#7a4bb5]", title: "Hours rostered this week", value: `${trim(weekHours)}h`, detail: rostered ? `${trim(weekHours / rostered)}h average per rostered person` : "No shifts assigned this week" },
    ] : []),
  ];

  return (
    <section className="pinned-workspace-page">
      <PageHeader category="Your team" title="Workforce" description="Everyone on file, how loaded their week is and what they are doing next.">
        {canRoster && <button className="secondary-button" onClick={() => navigate("roster")}><CalendarDays size={15} />Open roster</button>}
        {canRecruit && <button className="secondary-button" onClick={() => navigate("recruitment")}><BriefcaseBusiness size={15} />Hire through recruitment</button>}
        <ImportButton kinds={["workers"]} />
        {canLink && <button className="secondary-button" onClick={() => setByCode(true)}><KeyRound size={15} />Add a worker by code</button>}
        {canRecruit && <button className="primary-button" onClick={() => { setAddError(""); setAdding(true); }}><UserRoundPlus size={15} />Add person</button>}
      </PageHeader>

      {people.isError ? (
        <div role="alert" className="rounded-2xl border border-danger/20 bg-danger/5 p-6 text-sm text-danger">We couldn’t load your team. <button className="font-semibold underline" onClick={() => people.refetch()}>Try again</button></div>
      ) : (
        <>
          <div className={`stagger mb-5 grid overflow-hidden rounded-2xl border border-line bg-white sm:grid-cols-2 ${stats.length === 4 ? "xl:grid-cols-4" : ""}`}>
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
              {access.data && <button type="button" aria-pressed={noApp} onClick={() => setNoApp((current) => !current)} title="People who can't sign in to the shift app yet"
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold transition-colors ${noApp ? "border-brand-600 bg-brand-600 text-[#fff]" : "border-line bg-white text-copy hover:border-[#dfe4e1]"}`}>
                Not on the app<span className={`rounded-full px-1.5 text-[11px] tabular-nums ${noApp ? "bg-white/20" : "bg-[#f4f6f5] text-ink"}`}>{rows.filter((row) => row.status !== "terminated" && (accessStates[row.id] ?? "none") !== "active").length}</span></button>}
              <label className="ml-auto flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 sm:max-w-[320px]">
                <Search className="size-4 text-muted" />
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, role or email…" aria-label="Search people" className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" />
                {query && <button className="border-0 bg-transparent text-muted" aria-label="Clear search" onClick={() => setQuery("")}><X className="size-3.5" /></button>}
              </label>
              {canRoster && <Select size="sm" className="w-[190px]" ariaLabel="Sort people" value={sort} onChange={(next) => setSort(next as typeof sort)} options={sorts.map(([id, name]) => ({ value: id, label: `Sort: ${name}` }))} />}
            </div>

            {visible.length === 0 ? (
              <div className="grid place-items-center gap-2 px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-[#f4f7f5] text-muted"><UsersRound className="size-5" /></span>
                <strong className="text-sm font-semibold text-ink">{rows.length ? "No one matches that filter" : "No one on file yet"}</strong>
                <p className="m-0 max-w-[40ch] text-[13px] text-muted">{rows.length ? "Try a different status or clear the search." : "Add someone directly, or hire a candidate through Recruitment."}</p>
                {rows.length > 0 && <button className="secondary-button mt-2" onClick={() => { setQuery(""); setTab("all"); setNoApp(false); }}>Clear filters</button>}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <div className="min-w-[760px]">
                  <div className={`grid items-center gap-4 bg-[#fbfcfb] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[.04em] text-muted ${canRoster ? "grid-cols-[1.6fr_1.1fr_.8fr_1fr_1.3fr_20px]" : "grid-cols-[1.6fr_1.1fr_.8fr_20px]"}`}>
                    <span>Person</span><span>Role</span><span>Status</span>{canRoster && <><span>This week</span><span>Next shift</span></>}<span />
                  </div>
                  {pageItems.map((row) => (
                    <button key={row.id} onClick={() => setSelectedId(row.id)} className={`data-row grid w-full items-center gap-4 border-0 border-t border-[#ecf0ed] bg-white px-5 py-3 text-left transition-colors hover:bg-[#faf9f8] ${canRoster ? "grid-cols-[1.6fr_1.1fr_.8fr_1fr_1.3fr_20px]" : "grid-cols-[1.6fr_1.1fr_.8fr_20px]"}`}>
                      <span className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#f4f6f5] text-[12px] font-semibold text-ink">{initials(row)}</span><span className="min-w-0"><strong className="flex min-w-0 items-center gap-2 text-[13.5px] font-semibold text-ink"><span className="truncate">{row.name}</span><AppAccessBadge state={accessStates[row.id]} /></strong><span className="block truncate text-[12px] text-muted">{row.email}</span></span></span>
                      <span className="min-w-0"><span className="block truncate text-[13px] text-ink">{row.jobTitle}</span>{row.employmentType && <span className="block truncate text-[12px] text-muted">{label(row.employmentType)}</span>}</span>
                      <span><StatusPill status={row.status} /></span>
                      {canRoster && <>
                        <span><span className="text-[13px] font-medium text-ink tabular-nums">{trim(row.weekHours)}h</span><span className="text-[12px] text-muted"> · {row.weekShifts} {row.weekShifts === 1 ? "shift" : "shifts"}</span><LoadBar hours={row.weekHours} /></span>
                        <span className="min-w-0">{row.next ? <><span className="block truncate text-[13px] text-ink">{dayTime.format(new Date(row.next.startsAt))}</span><span className="block truncate text-[12px] text-muted">with {row.next.participantName}</span></> : <span className="text-[12.5px] text-muted">Nothing scheduled</span>}</span>
                      </>}
                      <ChevronRight className="size-4 text-[#b4bdb8]" />
                    </button>
                  ))}
                </div>
              </div>
            )}
            <Pagination {...pagination} label="people" />
          </article>
          {canRoster && <p className="m-0 mt-3 text-xs text-muted">The load bar compares this week’s rostered hours with a {STANDARD_WEEK}-hour week. Cancelled shifts are not counted.</p>}
        </>
      )}

      {adding && (
        <div className="app-backdrop fixed inset-0 z-[130] grid place-items-center overflow-y-auto p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !addPerson.isPending) setAdding(false); }}>
          <form onSubmit={submitPerson} role="dialog" aria-label="Add person" className="modal-card w-full max-w-[560px]! p-0!">
            <header className="flex items-start justify-between gap-4 border-b border-line px-6 py-5">
              <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><UserRoundPlus size={18} /></span><div><h2 className="m-0 text-[18px]! font-semibold!">Add person</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">Add a team member directly to your workforce.</p></div></div>
              <button type="button" className="icon-button" aria-label="Close" onClick={() => setAdding(false)}><X className="size-4" /></button>
            </header>
            <div className="grid gap-4 px-6 py-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">First name<input className="workspace-field" name="firstName" required maxLength={80} autoComplete="off" autoFocus /></label>
                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Last name<input className="workspace-field" name="lastName" required maxLength={80} autoComplete="off" /></label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Work email<input className="workspace-field" name="email" type="email" required maxLength={254} placeholder="name@yourprovider.com.au" autoComplete="off" /></label>
                <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Phone <input className="workspace-field" name="phone" type="tel" maxLength={40} placeholder="Optional" autoComplete="off" /></label>
              </div>
              <label className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Job title<input className="workspace-field" name="jobTitle" required maxLength={120} placeholder="e.g. Disability Support Worker" list="job-titles" /><datalist id="job-titles">{["Disability Support Worker", "Senior Support Worker", "Community Access Worker", "Support Coordinator", "Team Leader", "Roster Coordinator"].map((title) => <option key={title} value={title} />)}</datalist></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Employment type<Select name="employmentType" defaultValue="Casual" ariaLabel="Employment type" options={["Full-time", "Permanent part-time", "Casual", "Contractor"].map((type) => ({ value: type, label: type }))} /></div>
                <div className="grid gap-1.5 text-[12.5px] font-semibold text-ink">Status<Select name="status" defaultValue="onboarding" ariaLabel="Status" options={[{ value: "onboarding", label: "Onboarding", detail: "Not yet available to roster" }, { value: "active", label: "Active", detail: "Can be assigned to shifts now" }]} /></div>
              </div>
              {addError && <p role="alert" className="m-0 rounded-lg border border-danger/20 bg-danger/5 p-3 text-[13px] text-danger">{addError}</p>}
            </div>
            <footer className="flex justify-end gap-2 border-t border-line bg-[#fbfcfb] px-6 py-4">
              <button type="button" className="secondary-button" onClick={() => setAdding(false)} disabled={addPerson.isPending}>Cancel</button>
              <button className="primary-button" disabled={addPerson.isPending}>{addPerson.isPending ? "Adding…" : "Add person"}</button>
            </footer>
          </form>
        </div>
      )}

      {selected && (
        <div className="app-backdrop fixed inset-0 z-[130] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null); }}>
          <aside role="dialog" aria-label={`${selected.name} profile`} className="flex h-full w-full max-w-[620px] flex-col overflow-y-auto bg-white shadow-2xl">
            <header className="sage-card relative border-b border-line p-6">
              <button className="icon-button absolute right-4 top-4" aria-label="Close profile" onClick={() => setSelectedId(null)}><X className="size-4" /></button>
              <span className="grid size-16 place-items-center rounded-full bg-white text-lg font-semibold text-ink shadow-[0_1px_2px_rgba(20,22,26,.1)]">{initials(selected)}</span>
              <h2 className="mb-0 mt-4 text-[20px]! font-semibold! tracking-[-.02em]!">{selected.name}</h2>
              <p className="m-0 mt-1 text-[13px] text-copy">{selected.jobTitle}{selected.employmentType ? ` · ${label(selected.employmentType)}` : ""}</p>
              <div className="mt-3"><StatusPill status={selected.status} /></div>
            </header>
            <div className="grid gap-5 p-6">
              <dl className="m-0 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-xl bg-[#f4f7f5] px-4 py-3 sm:col-span-2"><dt className="flex items-center gap-1.5 text-[11.5px] text-muted"><Mail size={12} />Email</dt><dd className="m-0 mt-1 truncate text-[13.5px] font-medium text-ink"><a className="text-ink no-underline hover:underline" href={`mailto:${selected.email}`}>{selected.email}</a></dd></div>
                <div className="rounded-xl bg-[#f4f7f5] px-4 py-3"><dt className="flex items-center gap-1.5 text-[11.5px] text-muted"><Phone size={12} />Phone</dt><dd className="m-0 mt-1 truncate text-[13.5px] font-medium text-ink">{selected.phone || "Not recorded"}</dd></div>
                <div className="rounded-xl bg-[#f4f7f5] px-4 py-3"><dt className="text-[11.5px] text-muted">On file since</dt><dd className="m-0 mt-1 text-[13.5px] font-medium text-ink">{selected.createdAt ? dateOnly.format(new Date(selected.createdAt)) : "Not recorded"}</dd></div>
              </dl>

              <AppAccessCard key={selected.id} employeeId={selected.id} />
              <CredentialsCard key={`credentials-${selected.id}`} employeeId={selected.id} canEdit={canManageTeam} />

              {(canRoster || canManageTeam) && selected.status !== "terminated" && <AvailabilityEditor key={`availability-${selected.id}`} employeeId={selected.id} canEdit={canManageTeam || can(session.data, "roster", "manage")} title="When they can work" />}

              {canRoster && <>
                <section className="rounded-2xl border border-line p-4">
                  <div className="flex items-center justify-between"><h3 className="m-0 text-[14px] font-semibold text-ink">This week</h3><span className="text-[12px] text-muted">{selected.weekShifts} {selected.weekShifts === 1 ? "shift" : "shifts"}</span></div>
                  <div className="mt-2 flex items-end gap-2"><strong className="text-[28px] font-semibold leading-none tracking-[-.03em] text-ink tabular-nums">{trim(selected.weekHours)}h</strong><span className="pb-0.5 text-[12.5px] text-muted">of a {STANDARD_WEEK}h week</span></div>
                  <span className="mt-3 block h-2 overflow-hidden rounded-full bg-[#ebf0ed]" aria-hidden><i className={`bar-grow block h-full rounded-full ${selected.weekHours > STANDARD_WEEK ? "bg-[#c44d63]" : "bg-brand-500"}`} style={{ width: `${Math.min(100, (selected.weekHours / STANDARD_WEEK) * 100)}%` }} /></span>
                </section>

                {[["Coming up", selected.upcoming, "Nothing scheduled yet."], ["Recently completed", selected.recent, "No completed shifts yet."]].map(([title, list, empty]) => (
                  <section key={title as string}>
                    <h3 className="m-0 mb-2 text-[14px] font-semibold text-ink">{title as string}</h3>
                    {(list as Shift[]).length ? (
                      <ul className="m-0 grid list-none gap-1.5 p-0">
                        {(list as Shift[]).map((shift) => (
                          <li key={shift.id} className="flex items-center gap-3 rounded-xl border border-line px-3.5 py-2.5">
                            <span className={`size-2 shrink-0 rounded-full ${shift.status === "completed" ? "bg-[#16815e]" : shift.status === "in_progress" ? "live-dot bg-accent-500" : shift.status === "draft" ? "bg-[#a3a69d]" : "bg-brand-500"}`} />
                            <span className="min-w-0 flex-1"><strong className="block truncate text-[13px] font-medium text-ink">{shift.participantName}</strong><span className="block truncate text-[12px] text-muted">{dayTime.format(new Date(shift.startsAt))} · {trim(hoursOf(shift))}h{shift.location ? ` · ${shift.location}` : ""}</span></span>
                            <span className="shrink-0 text-[11.5px] text-muted">{label(shift.status)}</span>
                          </li>
                        ))}
                      </ul>
                    ) : <p className="m-0 rounded-xl bg-[#f4f7f5] px-4 py-3 text-[13px] text-muted">{empty as string}</p>}
                  </section>
                ))}
              </>}
            </div>
            <footer className="mt-auto flex flex-wrap gap-2 border-t border-line bg-[#fbfcfb] p-4">
              {canRoster && <button className="secondary-button" onClick={() => { setSelectedId(null); openRosterFor({ workers: [{ id: selected.id, name: selected.name }] }); }}><CalendarSearch size={15} />See their roster<ArrowUpRight size={14} /></button>}
              {canRoster && selected.status === "active" && <button className="secondary-button" onClick={() => { setSelectedId(null); askSage(`Which open shifts in the next 7 days could ${selected.name} take without a clash?`); }}><Sparkles size={15} />Ask Sage for shifts they could take</button>}
              {canManageTeam && (selected.status === "terminated" || selected.status === "inactive")
                ? <button className="secondary-button ml-auto" disabled={bringBack.isPending} onClick={() => bringBack.mutate({ id: selected.id, name: selected.name })}><RotateCcw size={15} />{bringBack.isPending ? "Bringing back…" : "Bring back"}</button>
                : canManageTeam && <button className="secondary-button ml-auto text-danger" onClick={() => setRemovingId(selected.id)}><UserRoundX size={15} />Remove</button>}
            </footer>
          </aside>
        </div>
      )}
      {byCode && <AddWorkerByCode people={((people.data ?? []) as Person[]).filter((person) => !["active", "off"].includes(accessStates[person.id] ?? "none"))} onClose={() => setByCode(false)} onAdded={(id) => setSelectedId(id)} />}
      {removingId && <RemoveWorker id={removingId} onClose={() => setRemovingId(null)} onDone={() => setSelectedId(null)} />}
    </section>
  );
}
