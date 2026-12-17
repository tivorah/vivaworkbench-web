/**
 * The "Get set up" checklist (GET /v1/onboarding): types, the address each step opens, and the optimistic version of
 * each choice (skip, hide…) so the card changes the moment it is pressed and the server answer replaces it.
 */
import type { Page } from "../../types";

export type OnboardingStepId = "business" | "team" | "participant" | "plan" | "shift" | "policies" | "invoicing" | "mobile" | "integrations" | "bot" | "subscription";
export interface StepLink { page: Page; params?: Record<string, string> }
export interface OnboardingStep {
  id: OnboardingStepId; title: string; detail: string; optional: boolean; status: "done" | "todo" | "skipped";
  link: StepLink; cta: string; mobile: boolean;
}
export interface Onboarding {
  steps: OnboardingStep[]; done: number; total: number; percent: number; complete: boolean; visible: boolean; hidden: boolean; isNew: boolean;
}
export type OnboardingAction = { action: "skip" | "unskip"; step: OnboardingStepId } | { action: "hide" | "show" };

/** The hash address a step opens: `#/finance?tab=setup`, `#/participants?id=…&tab=plan`, `#/documents?action=add-policy`. */
export function stepHref(link: StepLink) {
  const query = new URLSearchParams(link.params ?? {}).toString();
  return `#/${link.page}${query ? `?${query}` : ""}`;
}

/** The checklist as it will be once the server has the choice: shown on screen straight away, rolled back on error. */
export function applyChoice(current: Onboarding, choice: OnboardingAction): Onboarding {
  if (!("step" in choice)) return choice.action === "hide" ? { ...current, visible: false, hidden: true } : { ...current, visible: true, hidden: false };
  const { step: target, action } = choice;
  return {
    ...current,
    steps: current.steps.map((step) => (step.id !== target || !step.optional || step.status === "done" ? step : { ...step, status: action === "skip" ? "skipped" : "todo" })),
  };
}

/** Steps still to do first (required before optional), then skipped, then done, keeping the server's order within each. */
export function orderSteps(steps: OnboardingStep[]) {
  const rank = (step: OnboardingStep) => (step.status === "todo" ? (step.optional ? 1 : 0) : step.status === "skipped" ? 2 : 3);
  return steps.map((step, index) => ({ step, index })).sort((a, b) => rank(a.step) - rank(b.step) || a.index - b.index).map(({ step }) => step);
}

/**
 * Reads one option from the address (`#/people?action=add-worker`) and returns it if it is one the page knows.
 * Pages call this once when they open; `forgetLinkParam` then takes it out so a reload doesn't open the form again.
 */
export function readLinkParam<T extends string>(name: string, allowed?: readonly T[]): T | undefined {
  if (typeof window === "undefined") return undefined;
  const value = new URLSearchParams(window.location.hash.split("?")[1] ?? "").get(name);
  if (!value) return undefined;
  return !allowed || (allowed as readonly string[]).includes(value) ? (value as T) : undefined;
}
export function forgetLinkParam(name: string) {
  if (typeof window === "undefined") return;
  const [path, query = ""] = window.location.hash.split("?");
  const params = new URLSearchParams(query);
  if (!params.has(name)) return;
  params.delete(name);
  const rest = params.toString();
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${path}${rest ? `?${rest}` : ""}`);
}
