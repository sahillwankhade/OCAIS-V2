import { expect, it } from "vitest";
import { station, change, permitted } from "../apps/shared/preview/station";
import { queueProjection } from "../apps/shared/preview/projection";
import { arrivals, scan } from "../apps/scan/preview/arrival";
import {
  project,
  accept,
  snapshot,
  calledSnapshot,
  call,
  recall,
  phrase,
} from "../apps/display/preview/board";
it("records arrival once, preserving admission, identity, order, payment and consultation", () => {
  const s = station("scan"),
    l = arrivals(),
    before = l.visits;
  const order = () => queueProjection(l.visits, "A").ready.map((v) => v.token);
  expect(order()).toEqual(["043", "046"]);
  expect(scan(s, l, "A46")).toBe("success");
  const after = l.visits;
  expect(after.filter((v) => v.arrived)).toHaveLength(
    before.filter((v) => v.arrived).length + 1,
  );
  expect(
    after.map(({ id, state, token, method }) => [id, state, token, method]),
  ).toEqual(
    before.map(({ id, state, token, method }) => [id, state, token, method]),
  );
  expect(order()).toEqual(["043", "046"]);
  expect(scan(s, l, "a46")).toBe("duplicate");
  expect(l.visits).toBe(after);
});
it.each([
  ["BAD", "invalid"],
  ["OTHER", "foreign"],
  ["OTHER-DESK", "foreign"],
  ["HOLD", "held"],
  ["MISS", "missed"],
  ["DAY", "day"],
  ["OLD", "expired"],
  ["A43", "duplicate"],
  ["DONE", "completed"],
  ["CANCEL", "cancelled"],
])("rejects %s without mutating the ledger", (code, result) => {
  const l = arrivals(),
    before = structuredClone(l);
  expect(scan(station("scan"), l, code)).toBe(result);
  expect(l).toEqual(before);
});
it("checks exact nonce and lease deadlines, hospital, portal and assignment", () => {
  const s = station("scan", 0),
    l = arrivals(0);
  expect(scan(s, l, "A46", 300000)).toBe("expired");
  expect(permitted(s, "scan", "Hospital A", "A", 28800000)).toBe(false);
  expect(permitted(s, "scan", "Hospital B", "A", 1)).toBe(false);
  expect(permitted(s, "scan", "Hospital A", "E", 1)).toBe(false);
  expect(scan(station("display", 0), l, "A46", 1)).toBe("locked");
  expect(project(s, snapshot(), "all", 1)).toEqual([]);
});
it.each(["offline", "stale", "revoked", "expired"])(
  "fails closed for %s",
  (action) => {
    const s = change(station("scan"), action),
      d = change(station("display"), action);
    expect(scan(s, arrivals(), "A46")).toBe("locked");
    expect(project(d, snapshot(), "all")).toEqual([]);
    expect(accept(d, calledSnapshot(), "A", call, new Set())).toBeUndefined();
    if (["expired", "revoked"].includes(action))
      expect(change(s, "online")).toBe(s);
  },
);
it("projects approved fields only, ignores class, other tenants and inactive leases", () => {
  const s = station("display"),
    rows = snapshot().map((r, i) => ({
      ...r,
      privateName: "PRIVATE",
      method: i % 2 ? "cash" : "regular",
    }));
  s.leases[1].active = false;
  const board = project(
    s,
    [{ ...rows[5], hospital: "Hospital B", token: "001" }, ...rows.reverse()],
    "all",
  );
  expect(board.map((a) => a.assignment)).toEqual(["A", "G"]);
  expect(board[0]).toEqual({
    assignment: "A",
    doctor: "Dr A",
    department: 0,
    cabin: 3,
    current: "042",
    called: undefined,
    upcoming: ["043", "044", "046"],
  });
  expect(JSON.stringify(board)).not.toMatch(/PRIVATE|cash|regular|001/);
  expect(project(s, rows, "E")).toEqual([]);
});
it("requires a verified outstanding event in scope, once per identity", () => {
  const s = station("display"),
    seen = new Set<string>(),
    rows = calledSnapshot();
  expect(accept(s, snapshot(), "all", call, seen)).toBeUndefined();
  expect(accept(s, rows, "G", call, seen)).toBeUndefined();
  expect(
    accept(s, rows, "all", { ...call, hospital: "Other" }, seen),
  ).toBeUndefined();
  expect(accept(s, rows, "all", call, seen)?.called).toBe("043");
  expect(accept(s, rows, "all", call, seen)).toBeUndefined();
  expect(accept(s, rows, "all", recall, seen)?.called).toBe("043");
  expect(seen.size).toBe(2);
  for (const lang of [0, 1, 2])
    expect(phrase(lang, "043", 3)).toContain("0 4 3");
});
