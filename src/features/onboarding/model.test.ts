import { describe, expect, it } from "vitest";
import { applyChoice, orderSteps, stepHref, type Onboarding, type OnboardingStep } from "./model";

const step = (id: OnboardingStep["id"], extra: Partial<OnboardingStep> = {}): OnboardingStep => ({
  id, title: id, detail: "", optional: false, status: "todo", link: { page: "dashboard" }, cta: "Go", mobile: false, ...extra,
});
const checklist = (steps: OnboardingStep[]): Onboarding => ({ steps, done: 0, total: 2, percent: 0, complete: false, visible: true, hidden: false, isNew: true });

describe("set-up checklist", () => {
  it("builds the address each step opens", () => {
    expect(stepHref({ page: "finance", params: { tab: "setup" } })).toBe("#/finance?tab=setup");
    expect(stepHref({ page: "participants", params: { id: "p-1", tab: "plan" } })).toBe("#/participants?id=p-1&tab=plan");
    expect(stepHref({ page: "bots" })).toBe("#/bots");
  });

  it("shows a choice straight away, before the server answers", () => {
    const before = checklist([step("shift"), step("bot", { optional: true }), step("integrations", { optional: true, status: "done" })]);
    const skipped = applyChoice(before, { action: "skip", step: "bot" });
    expect(skipped.steps.map((item) => item.status)).toEqual(["todo", "skipped", "done"]);
    expect(applyChoice(skipped, { action: "unskip", step: "bot" }).steps[1]!.status).toBe("todo");
    expect(applyChoice(before, { action: "skip", step: "shift" }).steps[0]!.status, "required steps can't be skipped").toBe("todo");
    expect(applyChoice(before, { action: "skip", step: "integrations" }).steps[2]!.status, "a done step stays done").toBe("done");
    expect(applyChoice(before, { action: "hide" })).toMatchObject({ visible: false, hidden: true });
    expect(applyChoice({ ...before, visible: false, hidden: true }, { action: "show" })).toMatchObject({ visible: true, hidden: false });
    expect(before.steps[1]!.status, "the previous state is kept for a roll-back").toBe("todo");
  });

  it("lists what is left first: required, then optional, then skipped, then done", () => {
    const ordered = orderSteps([step("business", { status: "done" }), step("bot", { optional: true }), step("team"), step("integrations", { optional: true, status: "skipped" }), step("shift")]);
    expect(ordered.map((item) => item.id)).toEqual(["team", "shift", "bot", "integrations", "business"]);
  });
});
