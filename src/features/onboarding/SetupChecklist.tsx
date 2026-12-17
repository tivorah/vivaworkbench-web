/**
 * Dashboard: the "Get set up" checklist for a new business (owners and administrators). Each step is ticked by the
 * business's own records, not by hand, and opens the screen where it is done. Optional steps can be skipped, and the
 * card can be hidden; it comes back from Customise › Add a widget. Every choice shows at once and is put back if the
 * server refuses it.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight, Bot, Building2, CalendarPlus, Check, CreditCard, EyeOff, FileCheck2, MoreHorizontal, Plug, Receipt, Smartphone, UserPlus, UsersRound, WalletCards, X, type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CountUp } from "../../components/CountUp";
import { Empty } from "../dashboard/InsightWidgets";
import { onboardingApi } from "../../liveApi";
import { applyChoice, orderSteps, stepHref, type Onboarding, type OnboardingAction, type OnboardingStep, type OnboardingStepId } from "./model";

export const onboardingKey = ["onboarding"] as const;

const icons: Record<OnboardingStepId, LucideIcon> = {
  business: Building2, team: UsersRound, participant: UserPlus, plan: WalletCards, shift: CalendarPlus, policies: FileCheck2,
  invoicing: Receipt, mobile: Smartphone, integrations: Plug, bot: Bot, subscription: CreditCard,
};
const notice = (detail: string) => window.dispatchEvent(new CustomEvent("provider-notice", { detail }));

/** The checklist and its choices, shared by the card and the dashboard's "Add a widget" menu. */
export function useOnboarding(enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: onboardingKey, queryFn: onboardingApi.get, enabled, retry: false, staleTime: 15_000 });
  const choose = useMutation({
    mutationFn: onboardingApi.act,
    onMutate: async (choice: OnboardingAction) => {
      await queryClient.cancelQueries({ queryKey: onboardingKey });
      const previous = queryClient.getQueryData<Onboarding>(onboardingKey);
      if (previous) queryClient.setQueryData<Onboarding>(onboardingKey, applyChoice(previous, choice));
      return { previous };
    },
    onError: (error, choice, context) => {
      if (context?.previous) queryClient.setQueryData(onboardingKey, context.previous);
      notice(error instanceof Error && error.message ? error.message : choice.action === "hide" ? "The checklist couldn’t be hidden. It has been put back." : "That change couldn’t be saved. It has been put back.");
    },
    onSuccess: (data) => queryClient.setQueryData(onboardingKey, data),
  });
  return { query, choose: (choice: OnboardingAction) => choose.mutate(choice) };
}

/** Opens the screen a step is done on. A new shift uses the roster's own "Create shift" request. */
function openStep(step: OnboardingStep) {
  if (step.link.page === "roster" && step.link.params?.action === "create-shift") {
    window.dispatchEvent(new CustomEvent("provider-navigate", { detail: { page: "roster", action: "create-shift" } }));
    return;
  }
  window.location.hash = stepHref(step.link);
}

export function SetupChecklist({ data, onChoose }: { data: Onboarding; onChoose: (choice: OnboardingAction) => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [appHelp, setAppHelp] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menuOpen]);

  const steps = orderSteps(data.steps);
  const left = data.total - data.done;
  return (
    <article aria-label="Get set up" className="overflow-hidden rounded-2xl border border-line bg-white">
      <header className="flex items-start justify-between gap-3 px-6 pb-3 pt-5">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold tracking-[-.02em]"><span className="live-dot size-1.5 rounded-full bg-accent-500" aria-hidden />Get set up</h2>
          <p className="mt-1 text-xs text-muted">{data.complete ? "Everything your business needs is in place." : `${data.done} of ${data.total} done · ${left === 1 ? "one step" : `${left} steps`} to go, a few minutes each. Steps tick themselves as you work.`}</p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <span className="text-[13px] font-semibold text-ink tabular-nums"><CountUp value={`${data.percent}%`} /></span>
          <div ref={menu} className="relative">
            <button type="button" onClick={() => setMenuOpen((value) => !value)} aria-haspopup="menu" aria-expanded={menuOpen} aria-label="Checklist options" title="Options" className="grid size-8 place-items-center rounded-lg border-0 bg-transparent text-copy transition-colors hover:bg-[#f4f7f5] hover:text-ink"><MoreHorizontal size={16} /></button>
            {menuOpen && (
              <div role="menu" className="select-pop absolute right-0 top-10 z-30 grid w-[250px] gap-0.5 rounded-xl border border-line bg-white p-1.5 shadow-[0_18px_40px_-16px_rgba(20,22,26,.35)]">
                <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onChoose({ action: "hide" }); }} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg border-0 bg-transparent px-2.5 text-left text-[13px] font-medium text-ink hover:bg-[#f4f6f5]">
                  <EyeOff size={15} className="text-muted" /><span className="min-w-0"><span className="block">Hide checklist</span><span className="block text-[11.5px] font-normal text-muted">Bring it back from Customise › Add a widget</span></span>
                </button>
              </div>
            )}
          </div>
        </span>
      </header>
      <div className="mx-6 h-1.5 overflow-hidden rounded-full bg-[#ebf0ed]" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={data.percent} aria-label="Set-up progress">
        <i key={data.percent} className="bar-grow block h-full rounded-full bg-brand-500 transition-[width] duration-500" style={{ width: `${Math.max(3, data.percent)}%` }} />
      </div>
      {data.complete && steps.every((step) => step.status !== "todo") ? (
        <Empty icon={Check} good title="You’re all set up" copy="Your business details, team, participants, roster, policies and invoicing are in place. Hide this card from the menu whenever you like." />
      ) : (
        <ul className="stagger m-0 grid list-none gap-1.5 p-3 pt-3 lg:grid-cols-2">
          {steps.map((step) => {
            const Icon = icons[step.id] ?? Check;
            const done = step.status === "done";
            const skipped = step.status === "skipped";
            return (
              <li key={step.id} className="group grid grid-cols-[36px_1fr_auto] items-center gap-3 rounded-xl border border-transparent p-3 transition-colors hover:border-line hover:bg-[#faf9f8]">
                <span className={`grid size-9 place-items-center rounded-xl ${done ? "bg-[#e3f5ec] text-[#16815e]" : skipped ? "bg-[#f4f7f5] text-[#a3a69d]" : "bg-[#f4f6f5] text-ink"}`}>{done ? <Check size={17} /> : <Icon size={17} />}</span>
                <span className="min-w-0">
                  <strong className={`flex items-center gap-1.5 text-sm font-medium ${done || skipped ? "text-muted" : "text-ink"}`}>
                    <span className={`truncate ${done ? "line-through decoration-[#cfd6d2]" : ""}`}>{step.title}</span>
                    {step.optional && <span className="shrink-0 rounded-full bg-[#f4f6f5] px-1.5 py-px text-[10.5px] font-medium text-muted">Optional</span>}
                  </strong>
                  <span className="block truncate text-xs leading-5 text-muted" title={step.detail}>{skipped ? "Skipped. You can still do it any time." : step.detail}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  {skipped ? <button type="button" onClick={() => onChoose({ action: "unskip", step: step.id })} className="border-0 bg-transparent px-1.5 text-xs font-medium text-copy hover:text-ink">Undo</button>
                    : !done && (
                      <>
                        {step.optional && <button type="button" onClick={() => onChoose({ action: "skip", step: step.id })} title="I don't need this" className="border-0 bg-transparent px-1.5 text-xs font-medium text-muted hover:text-ink">Skip</button>}
                        <button type="button" onClick={() => (step.id === "mobile" ? setAppHelp((value) => !value) : openStep(step))} aria-expanded={step.id === "mobile" ? appHelp : undefined} className="secondary-button min-h-8! px-2.5! py-1! text-xs!">{step.cta}{step.id !== "mobile" && <ArrowRight size={13} />}</button>
                      </>
                    )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      {appHelp && (
        <div role="region" aria-label="Get the mobile app" className="mx-3 mb-3 flex items-start gap-3 rounded-xl bg-[#f4f7f5] p-4">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-white text-ink"><Smartphone size={17} /></span>
          <div className="min-w-0 flex-1 text-[13px] leading-5 text-copy">
            <strong className="block font-semibold text-ink">Get VivaWorkbench on your phone</strong>
            Install the VivaWorkbench app and sign in with the same email and password you use here. Your workers sign in with the email on their Workforce record, or join with a code from <button type="button" onClick={() => { window.location.hash = "#/people"; }} className="border-0 bg-transparent p-0 font-semibold text-ink underline">Workforce › Add a worker by code</button>. This step ticks itself the first time anyone in your business signs in on the app.
          </div>
          <button type="button" onClick={() => setAppHelp(false)} aria-label="Close" className="grid size-8 shrink-0 place-items-center rounded-lg border-0 bg-transparent text-muted hover:bg-white hover:text-ink"><X size={15} /></button>
        </div>
      )}
    </article>
  );
}
