import { transition } from "../../hospital/preview/operations";
import { seed } from "../../hospital/preview/visits";
import { facilities } from "../../hospital/preview/overview";
import { permitted, type Station } from "../../shared/preview/station";
export const samples = [
  "A46",
  "A43",
  "BAD",
  "OLD",
  "OTHER",
  "DAY",
  "CANCEL",
  "DONE",
  "HOLD",
  "MISS",
  "OTHER-DESK",
] as const;
export function arrivals(now = Date.now()) {
  const visits = seed(facilities.a);
  return {
    visits: transition(visits, "WI-2026-1213-045", "defer", 0, false),
    issued: now,
  };
}
export type Ledger = ReturnType<typeof arrivals>;
export function scan(
  s: Station,
  ledger: Ledger,
  raw: string,
  now = Date.now(),
) {
  if (!permitted(s, "scan", "Hospital A", "A", now)) return "locked";
  const code = raw.trim().toUpperCase();
  if (code === "OTHER" || code === "OTHER-DESK") return "foreign";
  if (code === "DAY") return "day";
  const token = new Map([
    ["A46", "046"],
    ["A43", "043"],
    ["OLD", "046"],
    ["CANCEL", "041"],
    ["DONE", "039"],
    ["HOLD", "045"],
    ["MISS", "040"],
  ]).get(code);
  if (!token) return "invalid";
  if (code === "OLD" || now >= ledger.issued + 300000) return "expired";
  const visit = ledger.visits.find(
    (v) => v.assignment === "A" && v.token === token,
  );
  if (!visit) return "invalid";
  if (
    visit.state === "held" ||
    visit.state === "missed" ||
    visit.state === "cancelled" ||
    visit.state === "completed"
  )
    return visit.state;
  if (visit.arrived) return "duplicate";
  const next = transition(
    ledger.visits,
    visit.id,
    "arrive",
    Math.floor((now - ledger.issued) / 60000),
    false,
    5,
    "Scan 01",
  );
  if (next === ledger.visits) return "invalid";
  ledger.visits = next;
  return "success";
}
