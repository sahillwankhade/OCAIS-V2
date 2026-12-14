import { useLabels, active, type Visit, type Doctor } from "./visits";

export type Conditions = { reason: string; until?: number };
export function useReasons() {
  const { t } = useLabels();
  const labels: Record<string, string> = {
    open: t("Open", "खुला", "सुरू"),
    stopped: t("Bookings stopped", "बुकिंग रोकी गई", "नोंदणी थांबवली"),
    full: t("Queue full", "कतार भरी", "रांग भरली"),
    reduced: t("Limit reduced", "सीमा घटाई गई", "मर्यादा कमी केली"),
    cutoff: t("Cutoff reached", "बुकिंग समय समाप्त", "नोंदणी वेळ संपली"),
    closed: t("Hospital closed", "अस्पताल बंद", "रुग्णालय बंद"),
    attendance: t("Attendance unverified", "उपस्थिति अपुष्ट", "हजेरी अपुष्ट"),
    inactive: t("Assignment inactive", "नियुक्ति निष्क्रिय", "नेमणूक निष्क्रिय"),
    schedule: t("Outside schedule", "समय के बाहर", "वेळेबाहेर"),
    absent: t("Doctor absent", "डॉक्टर अनुपस्थित", "डॉक्टर अनुपस्थित"),
    leave: t("On leave", "अवकाश पर", "रजेवर"),
    pending: t("Leave under review", "अवकाश लंबित", "रजा प्रलंबित"),
    delay: t("Delayed · 15 min", "देरी · 15 मिनट", "विलंब · 15 मिनिटे"),
    timed: t("Timed break · 10 min", "विराम · 10 मिनट", "विश्रांती · 10 मिनिटे"),
    indefinite: t(
      "Break · manual end",
      "विराम · मैनुअल समाप्ति",
      "विश्रांती · स्वतः समाप्त करा",
    ),
    paused: t("Calls paused", "बुलावा रुका", "पुकारा थांबला"),
    stale: t(
      "Stale · verify before booking",
      "पुरानी जानकारी · पहले जाँचें",
      "जुनी माहिती · आधी तपासा",
    ),
  };
  return labels;
}
export function clock(elapsed: number) {
  const minutes = 610 + elapsed,
    hour = Math.floor(minutes / 60);
  return (
    (hour % 12 || 12) +
    ":" +
    String(minutes % 60).padStart(2, "0") +
    (hour % 24 < 12 ? " AM" : " PM")
  );
}
export function status(
  d: Doctor,
  visits: Visit[],
  condition: Conditions | undefined,
  now: number,
  closed = false,
  stopped = false,
  reservedHere = false,
) {
  const list = visits.filter(
    (v) => v.doctor === d.name && v.state !== "cancelled",
  );
  const current = list.find((v) => v.state === "consulting");
  const waiting = list.filter(inQueue);
  const held = list.filter((v) => v.state === "held").length;
  const reason = closed
    ? "closed"
    : d.paused
      ? "paused"
      : condition?.reason === "timed" && now >= (condition.until ?? 0)
        ? "open"
        : (condition?.reason ?? "open");
  const limit = reason === "reduced" ? 10 : 30;
  const reserved = reason === "full" ? Math.max(0, limit - list.length) : 0;
  const available = Math.max(0, limit - list.length - reserved);
  const left = Math.max(0, available - Number(reservedHere));
  const blocked = ![
    "open",
    "stopped",
    "cutoff",
    "full",
    "reduced",
    "delay",
  ].includes(reason);
  const booking = !available
    ? "full"
    : ["open", "timed", "delay"].includes(reason)
      ? stopped
        ? "stopped"
        : "open"
      : reason;
  const breakLeft = reason === "timed" ? (condition?.until ?? now) - now : 0;
  return {
    ...d,
    scenario: closed ? "closed" : stopped ? "stopped" : reason,
    current: current?.token ?? null,
    minutes: current ? now - (current.started ?? 0) : 0,
    held,
    waiting: waiting.length,
    estimate: waiting.length * 5 + (reason === "delay" ? 15 : breakLeft),
    arrived: waiting.filter((v) => v.arrived).length,
    completed: list.filter((v) => v.state === "completed").length,
    reason,
    blocked,
    booking,
    left,
    limit,
    breakLeft,
    delay: reason === "delay" ? 15 : breakLeft,
  };
}
export type DeskDoctor = ReturnType<typeof status>;
export const inQueue = (v: Visit) =>
  active(v) && v.state !== "consulting" && v.state !== "held";
export function canHold(v: Visit, now: number) {
  return (
    v.hold === undefined &&
    (v.state === "waiting" ||
      v.state === "booked" ||
      v.state === "missed" ||
      (v.state === "called" && v.called !== undefined && now >= v.called + 5))
  );
}
export function order(a: Visit, b: Visit) {
  const rank = (v: Visit) =>
    v.state === "consulting"
      ? -2
      : v.state === "called"
        ? -1
        : v.state === "waiting" && v.arrived
          ? (v.returned ?? 100000)
          : 200000;
  return rank(a) - rank(b) || Number(a.token) - Number(b.token);
}
export function nextVisit(list: Visit[]) {
  return list
    .filter((v) => v.state === "called" || (v.state === "waiting" && v.arrived))
    .sort(order)[0];
}
export type Action = "enter" | "finish" | "hold" | "defer" | "return" | "call";
export function transition(
  list: Visit[],
  id: string,
  action: Action,
  now: number,
  blocked: boolean,
): Visit[] {
  const row = list.find((v) => v.id === id);
  if (!row) return list;
  const queue = list.filter((v) => v.doctor === row.doctor);
  const isNext = nextVisit(queue)?.id === id;
  const complete = (v: Visit): Visit => ({
    ...v,
    state: "completed",
    elapsed: now - (v.started ?? now),
  });
  if (action === "enter" && isNext && row.arrived && !blocked)
    return list.map((v) =>
      v === row
        ? { ...v, state: "consulting", started: now }
        : v.doctor === row.doctor && v.state === "consulting"
          ? complete(v)
          : v,
    );
  if (action === "finish" && row.state === "consulting")
    return list.map((v) => (v === row ? complete(v) : v));
  if (
    action === "call" &&
    isNext &&
    !blocked &&
    row.hold === undefined &&
    row.state === "waiting"
  )
    return list.map((v) =>
      v === row ? { ...v, state: "called", called: now } : v,
    );
  if (
    (action === "hold" || action === "defer") &&
    !blocked &&
    canHold(row, now)
  ) {
    // A booking awaiting arrival is not evidence of absence.
    if (row.state === "booked" && action !== "defer") return list;
    const review = action === "defer" || (row.state === "waiting" && !isNext);
    return list.map((v) =>
      v === row
        ? {
            ...v,
            hold: now,
            holdReason: action === "defer" ? "request" : "absence",
            review,
            state: "held",
            arrived: false,
          }
        : v,
    );
  }
  if (
    action === "return" &&
    row.hold !== undefined &&
    row.returned === undefined &&
    now < row.hold + 30 &&
    row.state === "held"
  )
    return list.map((v) =>
      v === row
        ? {
            ...v,
            returned: 1 + Math.max(0, ...list.map((x) => x.returned ?? 0)),
            arrived: true,
            checkedHere: true,
            state: "waiting",
          }
        : v,
    );
  return list;
}
export function expire(list: Visit[], now: number): Visit[] {
  return list.map((v) =>
    v.hold !== undefined &&
    v.returned === undefined &&
    now >= v.hold + 30 &&
    !v.review &&
    v.state === "held"
      ? { ...v, state: "cancelled" }
      : v,
  );
}
