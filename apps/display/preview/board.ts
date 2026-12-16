import {
  queueProjection,
  type QueueRow,
} from "../../shared/preview/projection";
import { permitted, type Station } from "../../shared/preview/station";
export const assignments = [
  { assignment: "A", doctor: "Dr A", department: 0, cabin: 3 },
  { assignment: "E", doctor: "Dr E", department: 1, cabin: 7 },
  { assignment: "G", doctor: "Dr G", department: 2, cabin: 9 },
];
type Row = QueueRow & { hospital: string };
export const token = (n: number) => String(n).padStart(3, "0");
export function snapshot(): Row[] {
  return assignments.flatMap(({ assignment }, i) => {
    const current = [42, 17, 24][i];
    const states: QueueRow["state"][] = [
      "completed",
      "held",
      "missed",
      "cancelled",
      "consulting",
      i === 1 ? "called" : "waiting",
      "waiting",
      "waiting",
      "waiting",
    ];
    if (i === 0) states[7] = "held";
    return states.map((state, j) => ({
      state,
      hospital: "Hospital A",
      assignment,
      token: token(current + j - 4),
    }));
  });
}
export function project(
  s: Station,
  rows: Row[],
  scope: string,
  now = Date.now(),
) {
  return assignments
    .filter(
      (a) =>
        permitted(s, "display", "Hospital A", a.assignment, now) &&
        [
          "all",
          ...(a.assignment === "A" ? ["solo"] : []),
          a.assignment,
          "dept" + a.department,
          "cabin" + a.cabin,
        ].includes(scope),
    )
    .map((a) => {
      const q = queueProjection(
        rows.filter(
          (r) => r.hospital === s.hospital && /^\d{3}$/.test(r.token),
        ),
        a.assignment,
      );
      return {
        ...a,
        current: q.current?.token,
        called: q.called[0]?.token,
        upcoming: q.ready.slice(0, 3).map((v) => v.token),
      };
    });
}
export type Call = {
  id: string;
  hospital: string;
  assignment: string;
  token: string;
};
export const call: Call = {
  id: "A-call-1",
  hospital: "Hospital A",
  assignment: "A",
  token: "043",
};
export const recall: Call = { ...call, id: "A-recall-2" };
// Incoming fixtures represent already verified calls. A station cannot order a call.
export function accept(
  s: Station,
  rows: Row[],
  scope: string,
  event: Call,
  seen: Set<string>,
) {
  if (
    ![call.id, recall.id].includes(event.id) ||
    event.assignment !== call.assignment ||
    event.token !== call.token ||
    seen.has(event.id) ||
    !permitted(s, "display", event.hospital, event.assignment)
  )
    return;
  const channel = project(s, rows, scope).find(
    (a) => a.assignment === event.assignment,
  );
  if (!channel || channel.called !== event.token) return;
  seen.add(event.id);
  return channel;
}
export function calledSnapshot() {
  return snapshot().map((r) =>
    r.assignment === "A" && r.token === "043"
      ? { ...r, state: "called" as const }
      : r,
  );
}
export function phrase(lang: number, number: string, cabin: number) {
  const digits = number.split("").join(" ");
  return [
    "Token " + digits + ", please go to cabin " + cabin,
    "टोकन " + digits + ", कृपया कक्ष " + cabin + " में जाएँ",
    "टोकन " + digits + ", कृपया कक्ष " + cabin + " मध्ये जा",
  ][lang];
}
