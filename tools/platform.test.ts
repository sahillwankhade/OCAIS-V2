import { expect, it } from "vitest";
import {
  Platform,
  ready,
  canRemove,
  totals,
  operational,
  samePerson,
} from "../apps/admin/preview/model";
function review() {
  const p = new Platform(),
    h = p.h;
  const ask = () =>
    p.ask(
      "Suspend",
      "#1 Clinic",
      "Onboarding",
      "Evidence changed",
      "SIM",
      () => (h.status = "Suspended"),
      () => true,
      "",
      h,
    );
  ask();
  const r = p.requests[0];
  p.fresh = Date.now() + 120000;
  return { p, r, h, ask };
}
it("rejects duplicate, self review and replay", () => {
  const { p, r, h, ask } = review();
  expect(ask()).toBe("Duplicate");
  p.decide(r, "Approved");
  expect(h.status).toBe("Active");
  p.actor = p.operators[1];
  p.decide(r, "Approved");
  p.decide(r, "Approved");
  expect(h.status).toBe("Suspended");
  expect(h.version).toBe(1);
});
for (const failure of [
  "expired",
  "stale branch",
  "changed sponsor",
  "unauthorized",
  "reauth",
  "rejected",
]) {
  it("fails closed for " + failure, () => {
    const { p, r, h } = review();
    p.actor = p.operators[1];
    if (failure === "expired") r.expires = 0;
    if (failure === "stale branch") p.touch(h);
    if (failure === "changed sponsor") p.operators[0].version++;
    if (failure === "unauthorized") p.actor = p.operators[2];
    if (failure === "reauth") p.fresh = 0;
    if (failure === "rejected") p.decide(r, "Rejected");
    p.decide(r, "Approved");
    expect(h.status).toBe("Active");
  });
}
it("protects coverage and normalizes person references", () => {
  const p = new Platform();
  expect(ready(p.hospitals[2])).toBe(false);
  expect(canRemove(p.h, "Dr Mira 1")).toBe(false);
  expect(samePerson(" Asha  RAO", "Asha Rao")).toBe(true);
  p.operators[0].status = "Suspended";
  expect(operational(p)).toBe(1);
});
it("binds cash to tenant, permissions and a single appointment", () => {
  const p = new Platform(),
    v = p.visits.find((v) => v.h === 1 && v.mode === "Regular")!,
    before = totals(p.visits);
  p.selected = 2;
  expect(p.collect(v.id)).toBe(false);
  p.selected = 1;
  p.actor = p.operators[2];
  expect(p.collect(v.id)).toBe(false);
  p.actor = p.operators[0];
  p.h.health = "Operations unavailable";
  expect(p.collect(v.id)).toBe(false);
  p.h.health = "Recovery verified";
  expect(p.collect(v.id)).toBe(true);
  expect(p.collect(v.id)).toBe(false);
  expect(totals(p.visits).outstanding).toBe(before.outstanding + 2000);
  v.settled = true;
  expect(totals(p.visits).gross).toBe(before.gross + 2000);
  expect(totals(p.visits).received).toBe(before.received + 2000);
  expect(p.visits).toHaveLength(120);
});
