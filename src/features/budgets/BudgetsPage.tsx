/** Plan budgets: every active participant's current NDIS plan, worst first, with what is left and when it runs out. */
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, ChevronDown, Search, TriangleAlert, WalletCards, X } from "lucide-react";
import { useMemo, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { PageHeader } from "../../components/PageHeader";
import { Skeleton } from "../../components/Skeleton";
import { ApiError, budgetsApi, type BudgetStatus, type PlanBudget } from "../../liveApi";
import { BarKey, BudgetBar, labelled, money, showDay, statusMeta, statusOrder, StatusPill, timeShareOf, verdict } from "./model";
import { BudgetLinesModal, PlanBudgetView } from "./PlanBudgetCard";

type Filter = "all" | "attention" | BudgetStatus | "unsplit";
const rank = (status: BudgetStatus) => statusOrder.indexOf(status);
/** The line (or the whole plan) that most needs a look. */
function worstOf(budget: PlanBudget) {
  return [...budget.lines, { ...budget.total, label: "Whole plan" }].sort((a, b) => rank(a.status) - rank(b.status))[0]!;
}
const openParticipant = (participantId: string) => { window.location.hash = `#/participants?id=${encodeURIComponent(participantId)}&tab=plan`; };

function PlanRow({ budget, open, manage, onToggle, onEdit }: { budget: PlanBudget; open: boolean; manage: boolean; onToggle: () => void; onEdit: () => void }) {
  const worst = worstOf(budget);
  const timeShare = timeShareOf(budget);
  return (
    <li className="overflow-hidden rounded-xl border border-line bg-white">
      <button type="button" aria-expanded={open} onClick={onToggle} className="grid w-full cursor-pointer grid-cols-[minmax(0,1.2fr)_minmax(0,1.6fr)_24px] items-center gap-5 border-0 bg-transparent px-4 py-3.5 text-left hover:bg-[#fbfcfb] max-md:grid-cols-[minmax(0,1fr)_24px]">
        <span className="min-w-0">
          <span className="flex items-center gap-2"><strong className="truncate text-[14px] font-semibold text-ink">{budget.participantName}</strong><StatusPill status={worst.status} /></span>
          <span className="mt-0.5 block truncate text-[12px] text-muted">{budget.planNumber ? `Plan ${budget.planNumber} · ` : ""}ends {showDay(budget.endsOn, budget.today)} · {money.format(budget.totalBudget)}{!budget.linesSet ? " · not split" : ""}</span>
        </span>
        <span className="grid gap-1.5 max-md:col-span-2 max-md:row-start-2">
          <BudgetBar figures={budget.total} timeShare={timeShare} />
          <span className="flex justify-between gap-3 text-[12px]">
            <span className={worst.status === "over" ? "font-semibold text-[#b23a52]" : worst.status === "at_risk" ? "font-semibold text-[#b4480c]" : "text-copy"}>{labelled(worst.label, verdict(worst, budget.today))}</span>
            <span className="shrink-0 text-muted tabular-nums">{money.format(budget.total.used)} of {money.format(budget.totalBudget)}</span>
          </span>
        </span>
        <ChevronDown className={`size-4 text-muted transition-transform max-md:col-start-2 max-md:row-start-1 ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-line">
          <PlanBudgetView budget={budget} manage={manage} onEdit={onEdit} />
          <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-[#fbfcfb] px-5 py-3">
            {manage && budget.linesSet && <button type="button" className="secondary-button" onClick={onEdit}>Change amounts</button>}
            <button type="button" className="secondary-button" onClick={() => openParticipant(budget.participantId)}>Open record</button>
          </div>
        </div>
      )}
    </li>
  );
}

export function BudgetsPage() {
  const query = useQuery({ queryKey: ["budgets", "all"], queryFn: budgetsApi.list, staleTime: 30_000, retry: false });
  const [filter, setFilter] = useState<Filter>("all");
  const [find, setFind] = useState("");
  const [openId, setOpenId] = useState<string>();
  const [editing, setEditing] = useState<PlanBudget>();
  const budgets = useMemo(() => [...(query.data?.data ?? [])].sort((a, b) => rank(worstOf(a).status) - rank(worstOf(b).status) || (worstOf(a).runOutOn ?? "9999").localeCompare(worstOf(b).runOutOn ?? "9999") || a.participantName.localeCompare(b.participantName)), [query.data]);
  const manage = Boolean(query.data?.meta.manage);
  const count = (status: BudgetStatus) => budgets.filter((budget) => worstOf(budget).status === status).length;
  const visible = budgets.filter((budget) => {
    const status = worstOf(budget).status;
    if (filter === "attention" && !["over", "at_risk", "underused"].includes(status)) return false;
    if (filter === "unsplit" && budget.linesSet) return false;
    if (filter !== "all" && filter !== "attention" && filter !== "unsplit" && status !== filter) return false;
    return !find.trim() || `${budget.participantName} ${budget.planNumber ?? ""}`.toLowerCase().includes(find.trim().toLowerCase());
  });
  const totals = budgets.reduce((sum, budget) => ({ budget: sum.budget + budget.totalBudget, used: sum.used + budget.total.used, booked: sum.booked + budget.total.committed, unbilled: sum.unbilled + budget.total.unbilled }), { budget: 0, used: 0, booked: 0, unbilled: 0 });
  const tiles = [
    { label: "Plans tracked", value: String(budgets.length), note: `${money.format(totals.budget)} of funding in all` },
    { label: "Over budget", value: String(count("over")), note: "More spent or booked than is left", colour: count("over") ? "#b23a52" : undefined },
    { label: "Running out early", value: String(count("at_risk")), note: "At the pace so far", colour: count("at_risk") ? "#b4480c" : undefined },
    { label: "Delivered, not invoiced", value: money.format(totals.unbilled), note: `${money.format(totals.booked)} more booked` },
  ];
  const chips: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "All plans", count: budgets.length },
    { id: "attention", label: "Needs a look", count: count("over") + count("at_risk") + count("underused") },
    { id: "over", label: statusMeta.over.label, count: count("over") },
    { id: "at_risk", label: statusMeta.at_risk.label, count: count("at_risk") },
    { id: "underused", label: statusMeta.underused.label, count: count("underused") },
    { id: "unsplit", label: "Not split yet", count: budgets.filter((budget) => !budget.linesSet).length },
  ];

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8 text-[13px]">
      <PageHeader category="Service delivery" title="Plan budgets" description="Every active participant's current NDIS plan: what has been invoiced, delivered and booked against each category, and whose money will run out before their plan ends." />

      {query.data && !query.data.meta.ready && (
        <div role="alert" className="mb-5 flex gap-3 rounded-xl border border-[#ecdcae] bg-[#fdf8e7] p-4 text-[13px] leading-6 text-[#6f5510]"><TriangleAlert className="mt-0.5 size-4 shrink-0" /><span><strong className="font-semibold">Plan budgets need a database update.</strong> Ask whoever runs your VivaWorkbench to apply it.</span></div>
      )}

      <div className="summary-grid">
        {tiles.map((tile) => (
          <div key={tile.label} className="summary-card">
            <p className="text-[13px] font-medium text-muted">{tile.label}</p>
            <strong className="mb-1.5 mt-3 block text-[26px] font-semibold leading-none tracking-[-.03em] text-ink" style={tile.colour ? { color: tile.colour } : undefined}>{query.isLoading ? "…" : <CountUp value={tile.value} />}</strong>
            <p className="text-xs leading-5 text-muted">{tile.note}</p>
          </div>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-x-1 gap-y-2">
        {chips.map((chip) => (
          <button key={chip.id} type="button" aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)}
            className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${filter === chip.id ? "border-ink bg-ink text-[#fff]" : "border-line bg-white text-copy hover:border-[#c3ccc7]"}`}>
            {chip.label} <span className={filter === chip.id ? "opacity-70" : "text-muted"}>{chip.count}</span>
          </button>
        ))}
        <label className="ml-auto flex h-9 min-w-0 items-center gap-2 rounded-lg border border-[#d5dcd8] bg-white px-2.5 max-sm:w-full sm:w-[260px]">
          <Search className="size-4 text-[#9a9d94]" /><input className="min-w-0 flex-1 border-0 bg-transparent text-[13px] outline-0" value={find} onChange={(event) => setFind(event.target.value)} placeholder="Participant or plan number…" aria-label="Search plans" />
          {find && <button type="button" aria-label="Clear search" className="grid size-6 place-items-center rounded border-0 bg-transparent text-muted" onClick={() => setFind("")}><X className="size-3.5" /></button>}
        </label>
      </div>
      <div className="mb-3"><BarKey /></div>

      {query.isLoading ? <div className="grid gap-2.5">{[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-[74px] w-full rounded-xl" />)}</div>
        : query.isError ? <div role="alert" className="rounded-2xl border border-warning/30 bg-warning/5 p-6 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Plan budgets could not be loaded.</strong> {query.error instanceof ApiError ? query.error.message : "Check your connection."} <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => void query.refetch()}>Try again</button></div>
        : !visible.length ? (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-2xl border border-dashed border-[#cfd6d2] bg-[#fbfcfb] p-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-white text-ink shadow-sm" aria-hidden><WalletCards className="size-7" /></span>
            <strong className="text-[16px] font-semibold text-ink">{find ? "Nothing matches that" : budgets.length ? "No plans here" : "No current plans"}</strong>
            <p className="m-0 max-w-[48ch] text-[13.5px] leading-6 text-muted">{find ? "Try the participant's name or plan number." : budgets.length ? "Good news. Every plan in this view is in step." : "Add each participant's NDIS plan on their record, with its dates and total. Its spending is worked out from invoices and shifts."}</p>
            {!find && !budgets.length && <button type="button" className="primary-button mt-1" onClick={() => window.dispatchEvent(new CustomEvent("provider-navigate", { detail: "participants" }))}>Go to participants<ArrowRight className="size-4" /></button>}
          </div>
        ) : (
          <ul className="stagger m-0 grid list-none gap-2.5 p-0">
            {visible.map((budget) => <PlanRow key={budget.planId} budget={budget} manage={manage} open={openId === budget.planId} onToggle={() => setOpenId((current) => (current === budget.planId ? undefined : budget.planId))} onEdit={() => setEditing(budget)} />)}
          </ul>
        )}
      {editing && <BudgetLinesModal budget={editing} onClose={() => setEditing(undefined)} />}
    </section>
  );
}
