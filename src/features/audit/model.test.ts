import { describe, expect, it } from "vitest";
import { canAccessPage } from "../../config/product";
import { actionArea, actionLabel, changeRows, detailRows, deviceLabel, entityLabel, isWarning, periodStart } from "./model";

describe("audit log page", () => {
  it("is open to whoever holds audit.read, and nobody else", () => {
    expect(canAccessPage({ role: "auditor", permissions: { audit: ["read"], participants: ["read"] } }, "audit")).toBe(true);
    expect(canAccessPage({ role: "owner", permissions: { audit: ["read"], organisation: ["admin"] } }, "audit")).toBe(true);
    expect(canAccessPage({ role: "support_worker", permissions: { roster: ["read", "perform"] } }, "audit")).toBe(false);
    expect(canAccessPage({ role: "finance_officer", permissions: { finance: ["read", "manage"] } }, "audit")).toBe(false);
  });

  it("names records, actions and areas in plain words", () => {
    expect(entityLabel("controlled_document")).toBe("Policy");
    expect(entityLabel("finance_pay_run")).toBe("Pay run");
    expect(entityLabel("lead_source")).toBe("Lead source");
    expect(actionLabel("participant.note_created")).toBe("Participant note created");
    expect(actionLabel("integration.xero.connected")).toBe("Xero connected");
    expect(actionArea("session.failed")).toBe("Sign-ins");
    expect(actionArea("mobile.session.created")).toBe("Sign-ins");
    expect(actionArea("member.role_changed")).toBe("Team & access");
    expect(actionArea("participant.updated")).toBe("Participant");
    expect(isWarning("session.failed")).toBe(true);
    expect(isWarning("session.created")).toBe(false);
  });

  it("lists each changed field, with before and after only where they were kept", () => {
    expect(changeRows({ changes: { fields: ["status", "preferredName"], before: { status: "intake" }, after: { status: "active" } } })).toEqual([
      { field: "Status", before: "intake", after: "active" },
      { field: "Preferred name" },
    ]);
    expect(changeRows({ changes: { after: { requireTwoStep: true } } })).toEqual([{ field: "Require two step", after: "Yes" }]);
    expect(changeRows({})).toEqual([]);
  });

  it("shows extra facts without repeating the route", () => {
    expect(detailRows({ metadata: { route: "/v1/x", method: "POST", number: "INC-12", filters: { from: "2026-12-01" } } })).toEqual([
      { label: "Number", value: "INC-12" },
      { label: "Filters", value: "From: 2026-12-01" },
    ]);
  });

  it("tells devices apart", () => {
    expect(deviceLabel("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5) AppleWebKit/605.1.15 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")).toBe("Chrome on macOS");
    expect(deviceLabel("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe("Safari on iPhone");
    expect(deviceLabel("VivaWorkbench/1 CFNetwork/1568 Darwin/24.0.0")).toBe("VivaWorkbench app");
    expect(deviceLabel(undefined)).toBeUndefined();
  });

  it("starts periods at the viewer's midnight", () => {
    const now = new Date(2026, 11, 18, 15, 30);
    expect(new Date(periodStart("today", now)!).getHours()).toBe(0);
    expect(new Date(periodStart("7d", now)!).getDate()).toBe(11);
    expect(periodStart("all", now)).toBeUndefined();
  });
});
