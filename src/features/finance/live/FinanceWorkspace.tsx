import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, CircleDollarSign, ClipboardCheck, FileText, Settings2, Sparkles, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { forgetLinkParam, readLinkParam } from "../../onboarding/model";
import { CountUp } from "../../../components/CountUp";
import { PageHeader } from "../../../components/PageHeader";
import { can } from "../../../config/product";
import { financeApi } from "../../../liveApi";
import { ImportButton } from "../../integrations/live/ImportButton";
import type { Principal } from "../../../types";
import { InvoicesTab } from "./Invoices";
import { PayRunsTab, TimesheetsTab } from "./Payroll";
import { SetupTab } from "./Setup";
import { aud, card, daysAgo, isoDay } from "./shared";

type Tab = "overview" | "invoices" | "timesheets" | "pay" | "setup";
const tabs: [Tab, string][] = [["overview", "Overview"], ["invoices", "Invoices"], ["timesheets", "Timesheets"], ["pay", "Pay runs"], ["setup", "Set-up"]];

/** Accounting and payroll on real data: from a completed shift to an invoice, and from an approved timesheet to pay. */
export function FinanceWorkspace({ principal }: { principal: Principal }) {
  const canManage = can(principal, "finance", "manage");
  // `#/finance?tab=setup` (from the set-up checklist) opens that tab.
  const [tab, setTab] = useState<Tab>(() => readLinkParam("tab", tabs.map(([value]) => value)) ?? "overview");
  useEffect(() => forgetLinkParam("tab"), []);
  const settings = useQuery({ queryKey: ["finance", "settings"], queryFn: financeApi.settings });
  const invoices = useQuery({ queryKey: ["finance", "invoices"], queryFn: financeApi.invoices });
  const from = daysAgo(30), to = isoDay(new Date());
  const unbilled = useQuery({ queryKey: ["finance", "unbilled", from, to], queryFn: () => financeApi.unbilled(from, to) });
  const sheets = useQuery({ queryKey: ["finance", "timesheets", from, to], queryFn: () => financeApi.timesheets(from, to) });
  const rates = useQuery({ queryKey: ["finance", "rates"], queryFn: financeApi.rates });
  const billing = useQuery({ queryKey: ["finance", "billing"], queryFn: financeApi.billing });
  const pay = useQuery({ queryKey: ["finance", "pay"], queryFn: financeApi.payRates });

  const all = invoices.data ?? [];
  const sum = (list: typeof all) => list.reduce((total, invoice) => total + invoice.total, 0);
  const drafts = all.filter((invoice) => invoice.status === "draft" || invoice.status === "approved");
  const owed = all.filter((invoice) => invoice.status === "sent");
  const overdue = owed.filter((invoice) => invoice.overdue);
  const month = new Date().toISOString().slice(0, 7);
  const paid = all.filter((invoice) => invoice.status === "paid" && invoice.paidAt?.slice(0, 7) === month);
  const ready = (unbilled.data ?? []).filter((group) => !group.problem);
  const awaiting = (sheets.data ?? []).filter((row) => row.status === "pending").length;
  const unpaidHours = (sheets.data ?? []).filter((row) => row.status === "approved" && !row.inPayRun).length;
  const external = settings.data?.payrollMode === "external";

  // What still has to be set up before invoices and pay can flow. Each item links to where it is fixed.
  const activeRates = (rates.data ?? []).filter((rate) => rate.active);
  const activeBilling = (billing.data ?? []).filter((row) => row.status === "active");
  const steps: { done: boolean; text: string; detail: string }[] = [
    { done: activeRates.some((rate) => rate.rate > 0), text: "Enter your support rates", detail: `${activeRates.filter((rate) => rate.rate > 0).length} of ${activeRates.length} rates have an amount` },
    { done: activeBilling.length > 0 && activeBilling.every((row) => !row.problem), text: "Say who each participant’s invoices go to", detail: `${activeBilling.filter((row) => !row.problem).length} of ${activeBilling.length} active participants are ready to invoice` },
    { done: Boolean(settings.data?.businessName && settings.data?.abn), text: "Add your business name and ABN for invoices", detail: settings.data?.businessName && !settings.data.abn ? "ABN still needed" : "Shown at the top of every invoice" },
    ...(external ? [] : [{ done: (pay.data ?? []).length > 0 && (pay.data ?? []).filter((row) => row.status !== "inactive").every((row) => row.hourlyRate > 0), text: "Set staff pay rates", detail: `${(pay.data ?? []).filter((row) => row.hourlyRate > 0).length} of ${(pay.data ?? []).length} team members have an hourly rate` }]),
  ];
  const remaining = steps.filter((step) => !step.done).length;
  const tiles: { icon: typeof Wallet; label: string; value: string; note: string; open: Tab; tone: string }[] = [
    { icon: Sparkles, label: "Ready to invoice", value: aud(ready.reduce((total, group) => total + group.amount, 0)), note: `${ready.reduce((total, group) => total + group.shifts, 0)} completed shifts, last 30 days`, open: "invoices", tone: "bg-[#f4f6f5] text-ink" },
    { icon: FileText, label: "Drafts to review", value: aud(sum(drafts)), note: `${drafts.length} ${drafts.length === 1 ? "invoice" : "invoices"} not sent yet`, open: "invoices", tone: "bg-[#e3f0fa] text-[#1a5f9c]" },
    { icon: CircleDollarSign, label: "Awaiting payment", value: aud(sum(owed)), note: overdue.length ? `${overdue.length} overdue · ${aud(sum(overdue))}` : `${owed.length} sent`, open: "invoices", tone: overdue.length ? "bg-danger/10 text-danger" : "bg-[#fff3d6] text-[#8a5a00]" },
    { icon: Wallet, label: "Paid this month", value: aud(sum(paid)), note: `${paid.length} ${paid.length === 1 ? "invoice" : "invoices"}`, open: "invoices", tone: "bg-[#e3f5ec] text-[#16815e]" },
  ];

  return (
    <section className="page w-full max-w-none px-[clamp(12px,1.5vw,24px)] pb-14 pt-8">
      <PageHeader category="Operations" title="Accounting & payroll" description="From a completed shift to a paid invoice, and from an approved timesheet to a pay run."><ImportButton kinds={["support_rates", "pay_rates"]} label="Import rates" /></PageHeader>
      {settings.isError && <div role="alert" className="mb-4 rounded-xl border border-warning/30 bg-warning/5 p-4 text-[14px] leading-6 text-copy"><strong className="font-semibold text-ink">Finance is not available yet.</strong> The database needs its latest update before invoices and pay can be used. Ask whoever runs your VivaWorkbench server to apply it (<code className="rounded bg-white px-1.5 py-0.5 text-[12.5px]">npm run db:migrate</code>), then <button className="border-0 bg-transparent p-0 font-semibold text-ink underline" onClick={() => settings.refetch()}>try again</button>.</div>}
      <nav className="workspace-tabs" aria-label="Finance sections">{tabs.map(([value, text]) => <button key={value} className={tab === value ? "active" : ""} aria-current={tab === value ? "page" : undefined} onClick={() => setTab(value)}>{text}{value === "setup" && remaining > 0 && <span className="ml-1.5 rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-[#fff]">{remaining}</span>}{value === "timesheets" && awaiting > 0 && <span className="ml-1.5 rounded-full bg-[#eef2f0] px-1.5 text-[11px] font-semibold text-muted">{awaiting}</span>}</button>)}</nav>

      {tab === "overview" && (
        <div className="grid gap-4">
          <div className="stagger grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{tiles.map(({ icon: Icon, label, value, note, open, tone }) => (
            <button key={label} onClick={() => setTab(open)} className={`${card} summary-card group p-5 text-left`}><span className={`grid size-10 place-items-center rounded-xl ${tone}`}><Icon className="size-5" /></span><span className="mt-4 block text-[13px] font-medium text-muted">{label}</span><strong className="mt-1 block text-[26px] font-semibold leading-8 tracking-[-.03em] tabular-nums text-ink"><CountUp value={value} /></strong><span className="mt-1 block text-[12.5px] text-muted">{note}</span></button>
          ))}</div>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
            <section className={`${card} p-5`}>
              <h3 className="m-0 text-[16px] font-semibold text-ink">{remaining ? "Finish setting up" : "Finance is set up"}</h3>
              <p className="m-0 mt-1 text-[13.5px] text-muted">{remaining ? "Invoices and pay runs use these. Each takes a few minutes." : "Rates, billing contacts and invoice details are in place."}</p>
              <ul className="m-0 mt-4 grid list-none gap-2 p-0">{steps.map((step) => (
                <li key={step.text}><button onClick={() => setTab("setup")} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors ${step.done ? "border-line bg-white" : "border-[#dfe4e1] bg-[#f4f6f5] hover:border-[#cfd6d2]"}`}><span className={`grid size-7 shrink-0 place-items-center rounded-full ${step.done ? "bg-[#e3f5ec] text-[#16815e]" : "border-2 border-[#cfd6d2] bg-white"}`}>{step.done && <Check className="size-4" />}</span><span className="min-w-0 flex-1"><strong className={`block text-[14px] font-semibold ${step.done ? "text-muted" : "text-ink"}`}>{step.text}</strong><span className="block text-[12.5px] text-muted">{step.detail}</span></span>{!step.done && <ArrowRight className="size-4 shrink-0 text-ink" />}</button></li>
              ))}</ul>
            </section>
            <section className={`${card} grid content-start gap-3 p-5`}>
              <h3 className="m-0 text-[16px] font-semibold text-ink">Payroll</h3>
              <button onClick={() => setTab("timesheets")} className="flex items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-[#c3ccc7]"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff3d6] text-[#8a5a00]"><ClipboardCheck className="size-5" /></span><span className="min-w-0 flex-1"><strong className="block text-[14px] font-semibold text-ink">{awaiting} {awaiting === 1 ? "timesheet" : "timesheets"} awaiting approval</strong><span className="block text-[12.5px] text-muted">Completed shifts from the last 30 days</span></span><ArrowRight className="size-4 text-muted" /></button>
              <button onClick={() => setTab("pay")} className="flex items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-[#c3ccc7]"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#e3f5ec] text-[#16815e]"><Wallet className="size-5" /></span><span className="min-w-0 flex-1"><strong className="block text-[14px] font-semibold text-ink">{external ? `Payroll runs in ${settings.data?.payrollProvider || "another system"}` : `${unpaidHours} approved ${unpaidHours === 1 ? "timesheet" : "timesheets"} not yet in a pay run`}</strong><span className="block text-[12.5px] text-muted">{external ? "Export approved hours for import" : "Start a pay run when you are ready"}</span></span><ArrowRight className="size-4 text-muted" /></button>
              <button onClick={() => setTab("setup")} className="flex items-center gap-3 rounded-xl border border-line p-3 text-left transition-colors hover:border-[#c3ccc7]"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f1f5f3] text-muted"><Settings2 className="size-5" /></span><span className="min-w-0 flex-1"><strong className="block text-[14px] font-semibold text-ink">Rates, billing and payroll settings</strong><span className="block text-[12.5px] text-muted">Change how invoices and pay are worked out</span></span><ArrowRight className="size-4 text-muted" /></button>
            </section>
          </div>
        </div>
      )}
      {tab === "invoices" && <InvoicesTab canManage={canManage} onSetup={() => setTab("setup")} />}
      {tab === "timesheets" && <TimesheetsTab canManage={canManage} />}
      {tab === "pay" && <PayRunsTab canManage={canManage} settings={settings.data} onSetup={() => setTab("setup")} />}
      {tab === "setup" && <SetupTab canManage={canManage} settings={settings.data} />}
    </section>
  );
}
