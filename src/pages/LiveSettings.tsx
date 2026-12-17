import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Building2, Check, CreditCard, FileArchive, Gauge, LockKeyhole, LogOut, Monitor, Plug, Sparkles, UserRound, UsersRound, type LucideIcon, Link2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { PageHeader } from "../components/PageHeader";
import { Skeleton } from "../components/Skeleton";
import { AccentPicker } from "../components/ThemeToggle";
import { can, canAccessPage, displayRoleName } from "../config/product";
import { AiCreditsSection } from "../features/ai-usage/AiCredits";
import { BillingSection } from "../features/billing/Billing";
import { liveApi } from "../liveApi";
import { SecuritySettings } from "../features/auth/SecuritySettings";
import { LinkedBusinesses } from "../features/workspaces/LinkedBusinesses";
import { DeleteAccount } from "../features/auth/DeleteAccount";
import { DataExport } from "../features/auth/DataExport";
import type { Page, Principal } from "../types";

const navigate = (detail: Page) => window.dispatchEvent(new CustomEvent("provider-navigate", { detail }));

const sizes = [
  { id: "compact", label: "Compact", sample: "text-[13px]", note: "More on screen" },
  { id: "comfortable", label: "Comfortable", sample: "text-[15px]", note: "Default" },
  { id: "large", label: "Large", sample: "text-[17px]", note: "Easier to read" },
  { id: "extra-large", label: "Extra large", sample: "text-[19px]", note: "Largest text" },
] as const;

const roleSummary: Record<string, string> = {
  owner: "Full access to every workspace, settings and connected apps.",
  administrator: "Full access to every workspace, settings and connected apps.",
  hr_manager: "Workforce, recruitment, compliance and reports.",
  roster_coordinator: "Participants, roster, workforce and reports.",
  compliance_manager: "Participants, workforce, compliance and reports.",
  finance_officer: "Participants, accounting and payroll, reports and connected apps.",
  support_worker: "Your own shifts.",
  auditor: "Read-only access to records, finance and reports.",
};

function Card({ id, icon: Icon, title, description, action, children }: { id: string; icon: LucideIcon; title: string; description: string; action?: ReactNode; children: ReactNode }) {
  return (
    <article id={id} className="scroll-mt-24 overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ecf0ed] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-[#f4f6f5] text-ink"><Icon size={18} strokeWidth={1.8} /></span>
          <div><h2 className="m-0 text-[15px]! font-semibold!">{title}</h2><p className="m-0 mt-0.5 text-[12.5px] text-muted">{description}</p></div>
        </div>
        {action}
      </header>
      <div className="p-5">{children}</div>
    </article>
  );
}

function Fact({ label, value, wide = false }: { label: string; value: ReactNode; wide?: boolean }) {
  return <div className={`rounded-xl bg-[#f4f7f5] px-4 py-3 ${wide ? "sm:col-span-2" : ""}`}><dt className="text-[11.5px] text-muted">{label}</dt><dd className="m-0 mt-1 truncate text-[13.5px] font-medium text-ink">{value}</dd></div>;
}

function StatusPill({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${on ? "bg-[#e3f5ec] text-[#16815e]" : "bg-[#ebf0ed] text-muted"}`}><i className={`size-1.5 rounded-full ${on ? "bg-[#16815e]" : "bg-[#a3a69d]"}`} />{on ? onLabel : offLabel}</span>;
}

export function LiveSettings({ principal }: { principal: Principal }) {
  const role = principal.role;
  const canWorkforce = canAccessPage(principal, "people");
  const canIntegrations = canAccessPage(principal, "integrations");
  const canCredits = can(principal, "ai_usage", "read") && Boolean(principal.permissions);
  const canBilling = can(principal, "organisation", "admin") && Boolean(principal.permissions);
  // Taking every record away is for the business's owners only (the API checks the same).
  const canExport = role === "owner" && !principal.customRoleId;
  const sage = useQuery({ queryKey: ["assistant-status"], queryFn: liveApi.assistantStatus, staleTime: 60_000, retry: false });
  const xero = useQuery({ queryKey: ["xero-status"], queryFn: liveApi.xeroStatus, enabled: canIntegrations, retry: false });
  const team = useQuery({ queryKey: ["employees"], queryFn: liveApi.employees, enabled: canWorkforce });
  const [size, setSize] = useState(() => localStorage.getItem("provider-ai-font-size-v2") || "comfortable");
  const [signingOut, setSigningOut] = useState(false);

  const chooseSize = (next: string) => {
    setSize(next);
    document.documentElement.dataset.fontSize = next;
    localStorage.setItem("provider-ai-font-size-v2", next);
    window.dispatchEvent(new CustomEvent("provider-font-size", { detail: next }));
  };
  const signOut = async () => {
    setSigningOut(true);
    try { await liveApi.logout(); } finally { window.location.assign(`${window.location.pathname}#/`); window.location.reload(); }
  };

  const sections = [
    { id: "workspace", label: "Workspace", icon: Building2 },
    ...(canBilling ? [{ id: "billing", label: "Plan & billing", icon: CreditCard }] : []),
    { id: "businesses", label: "Linked businesses", icon: Link2 },
    { id: "account", label: "Your account", icon: UserRound },
    { id: "display", label: "Display", icon: Monitor },
    ...(canWorkforce ? [{ id: "team", label: "Team", icon: UsersRound }] : []),
    { id: "sage", label: "Sage assistant", icon: Sparkles },
    ...(canCredits ? [{ id: "ai-credits", label: "AI credits", icon: Gauge }] : []),
    ...(canIntegrations ? [{ id: "apps", label: "Connected apps", icon: Plug }] : []),
    { id: "security", label: "Security & data", icon: LockKeyhole },
    ...(canExport ? [{ id: "export", label: "Export your data", icon: FileArchive }] : []),
  ];
  const count = (status: string) => team.data?.filter((person) => person.status === status).length ?? 0;

  return (
    <section className="pinned-workspace-page">
      <PageHeader category="Administration" title="Settings" description="Your workspace, your account and how VivaWorkbench looks and behaves for you." />
      <div className="grid items-start gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <nav aria-label="Settings sections" className="top-20 flex gap-1 overflow-x-auto rounded-2xl border border-line bg-white p-2 lg:sticky lg:grid">
          {sections.map((section) => (
            <a key={section.id} href={`#${section.id}`} onClick={(event) => { event.preventDefault(); document.getElementById(section.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); }} className="flex min-h-10 shrink-0 items-center gap-2.5 rounded-xl px-3 text-[13px] font-medium text-copy no-underline transition-colors hover:bg-[#f4f6f5] hover:text-ink">
              <section.icon size={16} className="text-muted" />{section.label}
            </a>
          ))}
        </nav>

        <div className="stagger grid gap-4 xl:grid-cols-2">
          <Card id="workspace" icon={Building2} title="Workspace" description="The organisation you are working in.">
            <dl className="m-0 grid gap-2.5 sm:grid-cols-2">
              <Fact label="Organisation" value={principal.organisation.name} />
              <Fact label="Workspace address" value={principal.organisation.slug} />
              <Fact wide label="Your access" value={<span className="whitespace-normal font-normal text-copy"><strong className="font-semibold text-ink">{displayRoleName(principal)}.</strong> {principal.customRoleId ? "A custom role set by your administrator." : roleSummary[role] ?? "Access set by your administrator."}{canAccessPage(principal, "access") && <> <button type="button" className="border-0 bg-transparent p-0 font-semibold text-ink hover:underline" onClick={() => navigate("access")}>Manage team &amp; access</button></>}</span>} />
            </dl>
          </Card>

          {canBilling && (
            <div className="xl:col-span-2">
              <Card id="billing" icon={CreditCard} title="Plan & billing" description="Your plan, what it costs for your team, and your card and invoices. You pay per staff member; participants are unlimited.">
                <BillingSection />
              </Card>
            </div>
          )}

          <div className="xl:col-span-2"><LinkedBusinesses principal={principal} Card={Card} /></div>

          <Card id="account" icon={UserRound} title="Your account" description="How you are signed in."
            action={<button className="secondary-button text-danger" onClick={signOut} disabled={signingOut}><LogOut size={15} />{signingOut ? "Signing out…" : "Sign out"}</button>}>
            <div className="flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-pine-800 text-base font-semibold text-[#fff]">{`${principal.firstName[0] ?? ""}${principal.lastName[0] ?? ""}`}</span>
              <dl className="m-0 grid flex-1 gap-2.5 sm:grid-cols-2"><Fact label="Name" value={`${principal.firstName} ${principal.lastName}`} /><Fact label="Email" value={principal.email} /></dl>
            </div>
            <DeleteAccount principal={principal} />
          </Card>

          <div className="xl:col-span-2">
            <Card id="display" icon={Monitor} title="Display" description="Choose the colour of your workspace and the text size that is most comfortable. Saved on this device.">
              <p className="m-0 mb-2 text-[13px] font-semibold text-ink">Colour</p>
              <AccentPicker />
              <p className="m-0 mb-2 mt-5 text-[13px] font-semibold text-ink">Text size</p>
              <div role="radiogroup" aria-label="Text size" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                {sizes.map((option) => {
                  const active = size === option.id;
                  return (
                    <button key={option.id} role="radio" aria-checked={active} onClick={() => chooseSize(option.id)} className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-all ${active ? "border-brand-600 bg-[#f4f6f5] shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand-600)_14%,transparent)]" : "border-line bg-white hover:border-[#dfe4e1]"}`}>
                      <span className={`grid size-11 shrink-0 place-items-center rounded-lg bg-white font-semibold text-ink shadow-[0_1px_2px_rgba(16,24,40,.08)] ${option.sample}`}>Aa</span>
                      <span className="min-w-0 flex-1"><strong className="block text-[13px] font-semibold text-ink">{option.label}</strong><span className="block text-[12px] text-muted">{option.note}</span></span>
                      {active && <span className="grid size-5 place-items-center rounded-full bg-brand-600 text-[#fff]"><Check size={12} /></span>}
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          {canWorkforce && (
            <Card id="team" icon={UsersRound} title="Team" description="People on file in this workspace."
              action={<button className="secondary-button" onClick={() => navigate("people")}>Open workforce<ArrowUpRight size={15} /></button>}>
              {team.isLoading ? <div className="grid grid-cols-3 gap-2.5"><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /><Skeleton className="h-16 rounded-xl" /></div> : (
                <dl className="m-0 grid grid-cols-3 gap-2.5">
                  {[["Active", count("active")], ["Onboarding", count("onboarding")], ["Inactive", count("inactive") + count("terminated")]].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-[#f4f7f5] px-4 py-3"><dt className="text-[11.5px] text-muted">{label}</dt><dd className="m-0 mt-1 text-xl font-semibold tracking-[-.03em] text-ink tabular-nums">{value}</dd></div>
                  ))}
                </dl>
              )}
            </Card>
          )}

          <Card id="sage" icon={Sparkles} title="Sage assistant" description="Your AI assistant for questions and routine roster work."
            action={sage.isLoading ? <Skeleton className="h-6 w-20 rounded-full" /> : <StatusPill on={sage.data?.enabled === true} onLabel="Switched on" offLabel="Switched off" />}>
            <ul className="m-0 grid list-none gap-2 p-0 text-[13px] text-copy">
              {["Answers from records your role can access", "Suggests roster changes; a person applies each one", "Never sees NDIS numbers, contact details or case notes"].map((item) => <li key={item} className="flex items-start gap-2.5"><span className="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full bg-[#f4f6f5] text-ink"><Check size={11} /></span>{item}</li>)}
            </ul>
            {sage.data?.enabled ? <button className="secondary-button mt-4" onClick={() => window.dispatchEvent(new CustomEvent("provider-assistant"))}><Sparkles size={15} />Ask Sage</button>
              : <p className="mb-0 mt-4 rounded-xl bg-[#f4f7f5] p-3 text-[12.5px] leading-5 text-muted">Sage is switched on by whoever manages your VivaWorkbench deployment. Once it is on, the “Ask Sage” button in the top bar opens it from any page.</p>}
          </Card>

          {canCredits && (
            <div className="xl:col-span-2">
              <Card id="ai-credits" icon={Gauge} title="AI credits" description="How much AI your business uses each month, what uses it, your limits, and adding more. Credits reset on the 1st.">
                <AiCreditsSection />
              </Card>
            </div>
          )}

          {canIntegrations && (
            <Card id="apps" icon={Plug} title="Connected apps" description="Other systems that exchange records with VivaWorkbench."
              action={<button className="secondary-button" onClick={() => navigate("integrations")}>Manage<ArrowUpRight size={15} /></button>}>
              <div className="flex items-center gap-3 rounded-xl border border-line p-3">
                <span className="grid size-10 place-items-center rounded-xl bg-[#13b5ea] text-xs font-bold text-[#fff]">X</span>
                <span className="min-w-0 flex-1"><strong className="block text-[13px] font-semibold text-ink">Xero</strong><span className="block truncate text-[12px] text-muted">{xero.isLoading ? "Checking connection…" : xero.isError ? "Status unavailable" : xero.data?.status === "connected" ? xero.data.organisationName ?? "Connected organisation" : "Send approved invoices and reconcile payments"}</span></span>
                {xero.isLoading ? <Skeleton className="h-6 w-24 rounded-full" /> : <StatusPill on={xero.data?.status === "connected"} onLabel="Connected" offLabel="Not connected" />}
              </div>
            </Card>
          )}

          <div className={canWorkforce === canIntegrations ? "xl:col-span-2" : ""}>
            <Card id="security" icon={LockKeyhole} title="Security & data" description="How this workspace protects records.">
              <dl className="m-0 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
                <Fact label="Sign-in" value="Password, plus an emailed code when two-step is on" />
                <Fact label="Access control" value="Role-based, per workspace" />
                <Fact label="Activity" value={canAccessPage(principal, "audit") ? <button type="button" className="border-0 bg-transparent p-0 text-left font-medium text-ink hover:underline" onClick={() => navigate("audit")}>Changes are audit logged</button> : "Changes are audit logged"} />
                <Fact label="Records" value="Isolated per organisation" />
              </dl>
              <div className="mt-4"><SecuritySettings /></div>
            </Card>
          </div>

          {canExport && (
            <div className="xl:col-span-2">
              <Card id="export" icon={FileArchive} title="Export your data" description="A copy of all of your business’s records, to keep or to take elsewhere. Owners only.">
                <DataExport principal={principal} />
              </Card>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
