import { useInfiniteQuery, useMutation, useQuery } from "@tanstack/react-query";
import { ChevronRight, Download, Fingerprint, History, Lock, Search, ShieldAlert, TriangleAlert, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Select } from "../../components/Select";
import { TableSkeleton } from "../../components/Skeleton";
import { ApiError, auditApi, type AuditEntry, type AuditFilters } from "../../liveApi";
import { actionArea, actionLabel, changeRows, detailRows, deviceLabel, entityLabel, isWarning, periods, periodStart, type PeriodId } from "./model";

const problem = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const notify = (text: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail: text }));
const when = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
const exact = new Intl.DateTimeFormat("en-AU", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit" });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join("") || "?";

/** Filters a link can open the page with, e.g. `#/audit?entityType=participant&entityId=…` from a record. */
function linkedFilters(): Pick<AuditFilters, "entityType" | "entityId" | "actor"> {
  const params = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
  return { entityType: params.get("entityType") ?? undefined, entityId: params.get("entityId") ?? undefined, actor: params.get("actor") ?? undefined };
}

export function AuditLogPage() {
  const linked = useMemo(linkedFilters, []);
  const [period, setPeriod] = useState<PeriodId>(linked.entityId ? "all" : "30d");
  const [actor, setActor] = useState(linked.actor ?? "");
  const [entityType, setEntityType] = useState(linked.entityType ?? "");
  const [entityId, setEntityId] = useState(linked.entityId ?? "");
  const [action, setAction] = useState("");
  const [find, setFind] = useState("");
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<AuditEntry | null>(null);
  // Search as you type, without a request for every key.
  useEffect(() => { const timer = window.setTimeout(() => setSearch(find.trim()), 300); return () => window.clearTimeout(timer); }, [find]);

  const filters: AuditFilters = useMemo(() => ({ from: periodStart(period), actor: actor || undefined, entityType: entityType || undefined, entityId: entityId || undefined, action: action || undefined, q: search || undefined }), [period, actor, entityType, entityId, action, search]);
  const options = useQuery({ queryKey: ["audit", "options"], queryFn: auditApi.options, staleTime: 60_000 });
  const log = useInfiniteQuery({
    queryKey: ["audit", "list", filters],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => auditApi.list(filters, pageParam),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    staleTime: 15_000,
  });
  const exportCsv = useMutation({ mutationFn: () => auditApi.exportCsv(filters), onSuccess: () => notify("Audit log exported. The export is recorded in the log too.") });

  const entries = useMemo(() => log.data?.pages.flatMap((page) => page.data) ?? [], [log.data]);
  const warnings = entries.filter((entry) => isWarning(entry.action)).length;
  const filtered = Boolean(actor || entityType || entityId || action || search || period !== "30d");
  const clear = () => { setPeriod("30d"); setActor(""); setEntityType(""); setEntityId(""); setAction(""); setFind(""); setSearch(""); };

  const actorOptions = [{ value: "", label: "Everyone" }, ...(options.data?.actors ?? []).map((person) => ({ value: person.id, label: person.name }))];
  const typeOptions = [{ value: "", label: "All records" }, ...(options.data?.entityTypes ?? []).map((type) => ({ value: type, label: entityLabel(type) })).sort((a, b) => a.label.localeCompare(b.label))];
  const actionOptions = [{ value: "", label: "All activity" }, ...(options.data?.actions ?? []).map((name) => ({ value: name, label: actionLabel(name), group: actionArea(name) })).sort((a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label))];

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Administration" title="Audit log" description="Who did what, and when, across the whole business. Entries are kept as they were written: nobody can change or delete them.">
        <button className="secondary-button" disabled={exportCsv.isPending || log.isLoading} onClick={() => exportCsv.mutate()}><Download className="size-4" />{exportCsv.isPending ? "Preparing…" : "Export CSV"}</button>
      </PageHeader>

      <div className="summary-grid">
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">Entries shown</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink">{log.isLoading ? "…" : <CountUp value={`${entries.length}${log.hasNextPage ? "+" : ""}`} />}</strong><p className="text-xs leading-5 text-muted">{periods.find((entry) => entry.id === period)?.label === "All time" ? "Since the business started" : `In the last ${periods.find((entry) => entry.id === period)?.label.toLowerCase()}`}</p></div>
        <div className="summary-card"><p className="text-[13px] font-medium text-muted">Sign-in problems</p><strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em]" style={{ color: warnings ? "var(--color-accent-600)" : undefined }}>{log.isLoading ? "…" : <CountUp value={String(warnings)} />}</strong><p className="text-xs leading-5 text-muted">Wrong passwords or codes in the entries shown</p></div>
        <div className="summary-card sm:col-span-2">
          <p className="text-[13px] font-medium text-muted">How it is kept</p>
          <p className="mb-0 mt-2.5 flex gap-2 text-[13px] leading-6 text-copy"><Lock className="mt-1 size-4 shrink-0 text-muted" /><span><strong className="font-semibold text-ink">Append-only.</strong> Sign-ins, changes, exports and deletions are recorded with the person, the time, the IP address and the device. Passwords, codes and case-note text are never copied in.</span></p>
        </div>
      </div>

      <div className="mb-4 grid gap-2">
        <div className="flex flex-wrap items-center gap-x-1 gap-y-2">
          {periods.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={period === entry.id} onClick={() => setPeriod(entry.id)}
              className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${period === entry.id ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>{entry.label}</button>
          ))}
          <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[280px]">
            <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Search the log…" aria-label="Search the audit log" />
            {find && <button type="button" className="border-0 bg-transparent p-0 text-muted hover:text-ink" aria-label="Clear search" onClick={() => setFind("")}><X className="size-3.5" /></button>}
          </label>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Select size="sm" ariaLabel="Who" options={actorOptions} value={actor} onChange={setActor} searchable searchPlaceholder="Find a person…" />
          <Select size="sm" ariaLabel="Record type" options={typeOptions} value={entityType} onChange={(value) => { setEntityType(value); setEntityId(""); }} />
          <Select size="sm" ariaLabel="Activity" options={actionOptions} value={action} onChange={setAction} searchable searchPlaceholder="Find an activity…" />
        </div>
        {(entityId || filtered) && (
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
            {entityId && <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-2.5 py-1 font-semibold text-copy">One {entityLabel(entityType || "record").toLowerCase()}: <code className="text-[11.5px]">{entityId.slice(0, 8)}</code><button type="button" className="border-0 bg-transparent p-0 text-muted hover:text-ink" aria-label="Show every record" onClick={() => setEntityId("")}><X className="size-3" /></button></span>}
            {filtered && <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink hover:underline" onClick={clear}>Clear filters</button>}
          </div>
        )}
      </div>

      {exportCsv.isError && <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg border border-[#f0c7cf] bg-[#fdf3f5] p-3 text-[13px] leading-5 text-[#a83c52]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{problem(exportCsv.error, "The export could not be prepared. Try again.")}</p>}

      {log.isLoading ? <TableSkeleton rows={8} columns={4} label="Loading the audit log" />
        : log.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">The audit log could not be loaded.</strong> {problem(log.error, "Check your connection.")} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => log.refetch()}>Try again</button></div>
        : !entries.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><History className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">{filtered ? "Nothing matches these filters" : "Nothing recorded yet"}</strong>
            <p className="m-0 max-w-[44ch] text-[13.5px] leading-6 text-muted">{filtered ? "Try a longer period or fewer filters." : "Sign-ins and changes made in this business appear here as they happen."}</p>
            {filtered && <button className="secondary-button" onClick={clear}>Clear filters</button>}
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-line bg-white">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11.5px] uppercase tracking-[.04em] text-muted">
                  <th className="px-4 py-3 font-semibold">When</th><th className="px-3 py-3 font-semibold">Who</th><th className="px-3 py-3 font-semibold">What happened</th><th className="px-3 py-3 font-semibold">Record</th><th className="w-10 px-4 py-3" aria-label="Open" />
                </tr></thead>
                <tbody className="stagger">
                  {entries.map((entry) => {
                    const warning = isWarning(entry.action);
                    const changed = changeRows(entry);
                    return (
                      <tr key={entry.id} tabIndex={0} onClick={() => setOpen(entry)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setOpen(entry); } }}
                        className="cursor-pointer border-b border-[#eef2f0] transition-colors last:border-0 hover:bg-[#fbfcfb] focus-visible:bg-[#f4f6f5] focus-visible:outline-none">
                        <td className="whitespace-nowrap px-4 py-3 text-copy" title={exact.format(new Date(entry.at))}>{when.format(new Date(entry.at))}</td>
                        <td className="px-3 py-3"><div className="flex items-center gap-2.5">
                          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#f1f5f3] text-[11px] font-semibold text-copy">{entry.actor ? initials(entry.actor.name) : <Fingerprint className="size-3.5" />}</span>
                          <span className="min-w-0 truncate font-medium text-ink">{entry.actor?.name ?? "VivaWorkbench"}</span>
                        </div></td>
                        <td className="max-w-[420px] px-3 py-3">
                          <span className="flex items-start gap-1.5">{warning && <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-[var(--color-accent-600)]" aria-label="Sign-in problem" />}<strong className={`block truncate font-semibold ${warning ? "text-[var(--color-accent-600)]" : "text-ink"}`}>{entry.summary}</strong></span>
                          {changed.length > 0 && <small className="block truncate text-[12px] text-muted">Changed: {changed.map((row) => row.field.toLowerCase()).join(", ")}</small>}
                        </td>
                        <td className="px-3 py-3 text-copy"><span className="block whitespace-nowrap">{entityLabel(entry.entityType)}</span>{entry.entityId && <small className="block font-mono text-[11px] text-muted">{entry.entityId.slice(0, 8)}</small>}</td>
                        <td className="px-4 py-3 text-right text-muted"><ChevronRight className="inline size-4" /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[12.5px] text-muted">
              <span>{entries.length} {entries.length === 1 ? "entry" : "entries"}{log.hasNextPage ? ", newest first" : ""}</span>
              {log.hasNextPage && <button className="secondary-button" disabled={log.isFetchingNextPage} onClick={() => log.fetchNextPage()}>{log.isFetchingNextPage ? "Loading…" : "Show older entries"}</button>}
            </div>
          </div>
        )}

      {open && <EntryDrawer entry={open} onClose={() => setOpen(null)} onFilter={(next) => { setOpen(null); if (next.actor !== undefined) setActor(next.actor); if (next.entityType !== undefined) { setEntityType(next.entityType); setEntityId(next.entityId ?? ""); } setPeriod("all"); }} />}
    </section>
  );
}

function EntryDrawer({ entry, onClose, onFilter }: { entry: AuditEntry; onClose: () => void; onFilter: (filters: { actor?: string; entityType?: string; entityId?: string }) => void }) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const changes = changeRows(entry);
  const details = detailRows(entry);
  const warning = isWarning(entry.action);
  const facts: Array<[string, string | undefined]> = [
    ["When", exact.format(new Date(entry.at))], ["Who", entry.actor?.name ?? "VivaWorkbench (automatic)"], ["Activity", entry.action],
    ["Record", `${entityLabel(entry.entityType)}${entry.entityId ? ` · ${entry.entityId}` : ""}`], ["IP address", entry.ipAddress], ["Device", deviceLabel(entry.userAgent)], ["Request", entry.requestId],
  ];

  return (
    <div className="app-backdrop fixed inset-0 z-[110] flex justify-end" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside role="dialog" aria-modal="true" aria-label={entry.summary} className="drawer-in flex h-full w-full max-w-[560px] flex-col bg-white shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-line px-5 pb-4 pt-5 sm:px-6">
          <div className="min-w-0">
            <p className="m-0 flex flex-wrap items-center gap-2 text-[12px] font-semibold text-muted">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 ${warning ? "bg-[var(--color-accent-200)]/40 text-[var(--color-accent-600)]" : "bg-[#f1f5f3] text-copy"}`}>{actionArea(entry.action)}</span>
              <span>{when.format(new Date(entry.at))}</span>
            </p>
            <h2 className="m-0 mt-1.5 text-[19px]! font-semibold! leading-7">{entry.summary}</h2>
          </div>
          <button type="button" className="icon-button shrink-0 max-sm:size-11!" aria-label="Close" onClick={onClose}><X className="size-4" /></button>
        </header>
        <div className="grid min-h-0 flex-1 content-start gap-5 overflow-y-auto p-5 sm:p-6">
          <section>
            <h3 className="m-0 mb-2 text-[13px]! font-semibold! text-ink">Details</h3>
            <dl className="m-0 grid gap-px overflow-hidden rounded-xl border border-line bg-line">
              {facts.filter(([, value]) => value).map(([label, value]) => (
                <div key={label} className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 bg-white px-3.5 py-2.5"><dt className="text-[12px] text-muted">{label}</dt><dd className={`m-0 break-words text-[13px] text-ink ${label === "Activity" || label === "Request" ? "font-mono text-[12px]" : ""}`}>{value}</dd></div>
              ))}
            </dl>
          </section>

          <section>
            <h3 className="m-0 mb-2 text-[13px]! font-semibold! text-ink">What changed</h3>
            {changes.length ? (
              <div className="overflow-hidden rounded-xl border border-line">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead><tr className="border-b border-line bg-[#fbfcfb] text-[11px] uppercase tracking-[.04em] text-muted"><th className="px-3.5 py-2 font-semibold">Field</th><th className="px-3 py-2 font-semibold">Before</th><th className="px-3 py-2 font-semibold">After</th></tr></thead>
                  <tbody>
                    {changes.map((row) => (
                      <tr key={row.field} className="border-b border-[#eef2f0] last:border-0">
                        <td className="px-3.5 py-2.5 font-medium text-ink">{row.field}</td>
                        <td className="px-3 py-2.5 text-muted">{row.before ?? <span className="text-[12px]">—</span>}</td>
                        <td className="px-3 py-2.5 text-ink">{row.after ?? <span className="text-[12px] text-muted">{row.before === undefined ? "Changed" : "—"}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="m-0 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">No field changes were recorded for this entry.</p>}
            {changes.some((row) => row.after === undefined && row.before === undefined) && <p className="m-0 mt-2 text-[12px] leading-5 text-muted">Personal details and free text are listed by name only, so the log never holds a second copy of a record.</p>}
          </section>

          {details.length > 0 && (
            <section>
              <h3 className="m-0 mb-2 text-[13px]! font-semibold! text-ink">Also recorded</h3>
              <dl className="m-0 grid gap-2 sm:grid-cols-2">
                {details.map((row) => <div key={row.label} className="rounded-xl bg-[#f4f7f5] px-3.5 py-2.5"><dt className="text-[11.5px] text-muted">{row.label}</dt><dd className="m-0 mt-0.5 break-words text-[13px] text-ink">{row.value}</dd></div>)}
              </dl>
            </section>
          )}

          <section className="flex flex-wrap gap-2">
            {entry.actor?.id && <button type="button" className="secondary-button" onClick={() => onFilter({ actor: entry.actor!.id })}>Everything by {entry.actor.name.split(" ")[0]}</button>}
            {entry.entityId && <button type="button" className="secondary-button" onClick={() => onFilter({ entityType: entry.entityType, entityId: entry.entityId })}>History of this {entityLabel(entry.entityType).toLowerCase()}</button>}
          </section>
          <p className="m-0 flex items-center gap-2 text-[12px] text-muted"><Lock className="size-3.5" />This entry can't be edited or deleted.</p>
        </div>
      </aside>
    </div>
  );
}
