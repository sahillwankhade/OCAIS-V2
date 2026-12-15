import { useLabels, type Visit, type Doctor } from "./visits";

export type Conditions = { reason: string; until?: number };
export function useReasons() {
  const { t } = useLabels();
  const labels: Record<string, string> = {
    restricted: t("Operational restriction", "संचालन प्रतिबंध", "कामकाजावर निर्बंध"),
    unverified: t(
      "Professional verification required",
      "पेशेवर सत्यापन आवश्यक",
      "व्यावसायिक पडताळणी आवश्यक",
    ),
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
    timed: t("Timed break", "समयबद्ध विराम", "वेळेची विश्रांती"),
    queued: t("Break scheduled", "विराम निर्धारित", "विश्रांती नियोजित"),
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
  configuredLimit = 30,
) {
  const list = visits.filter(
    (v) => v.assignment === d.id && v.state !== "cancelled",
  );
  const projection = queueProjection(visits, d.id);
  const current = projection.current;
  const waiting = [...projection.ready, ...projection.called];
  const held = projection.counts.held;
  const reason = closed
    ? "closed"
    : d.paused
      ? "paused"
      : condition?.reason === "timed" && now >= (condition.until ?? 0)
        ? "open"
        : (condition?.reason ?? "open");
  const limit = reason === "reduced" ? 10 : configuredLimit;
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
    today: list.filter((v) => v.state !== "cancelled").length,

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
export type DeskDoctor = ReturnType<typeof import("./shift").doctorShift>;
export const inQueue = (v: Visit) =>
  v.state === "waiting" || v.state === "called";
export const holdDeadline = (v: Visit) =>
  v.hold === undefined ? undefined : v.hold + 30;
export function canHold(v: Visit, now: number) {
  const deadline = holdDeadline(v);
  if (v.returned !== undefined && deadline !== undefined && now >= deadline)
    return false;
  return (
    v.state === "waiting" ||
    v.state === "missed" ||
    (v.state === "called" && v.called !== undefined && now >= callDeadline(v))
  );
}
export function order(a: Visit, b: Visit) {
  const rank = (v: Visit) =>
    v.state === "consulting"
      ? -2
      : v.state === "called"
        ? -1
        : v.state === "waiting"
          ? (v.returned ?? 100000)
          : 200000;
  return rank(a) - rank(b) || Number(a.token) - Number(b.token);
}
export function nextVisit(list: Visit[]) {
  return list.filter(inQueue).sort(order)[0];
}
export function queueProjection(list: Visit[], doctor: string) {
  const queue = list.filter((v) => v.assignment === doctor);
  const current = queue.find((v) => v.state === "consulting");
  const ready = queue.filter((v) => v.state === "waiting").sort(order);
  const called = queue.filter((v) => v.state === "called");
  const missed = queue.filter((v) => v.state === "missed");
  const held = queue.filter((v) => v.state === "held");
  const returned = ready.filter((v) => v.returned !== undefined);
  return {
    queue,
    current,
    ready,
    called,
    missed,
    held,
    returned,
    next: nextVisit(queue),
    counts: {
      current: current ? 1 : 0,
      ready: ready.length,
      called: called.length,
      missed: missed.length,
      held: held.length,
      returned: returned.length,
    },
  };
}
export type Action =
  | "enter"
  | "finish"
  | "hold"
  | "defer"
  | "return"
  | "call"
  | "miss"
  | "recall"
  | "arrive";
export type ActionReason =
  | "allowed"
  | "not-found"
  | "invalid-state"
  | "not-next"
  | "admissions-blocked"
  | "call-outstanding"
  | "grace-active"
  | "deadline-expired"
  | "review-required";
export function actionReason(
  list: Visit[],
  id: string,
  action: Action,
  now: number,
  blocked: boolean,
): ActionReason {
  const row = list.find((v) => v.id === id);
  if (!row) return "not-found";
  const queue = list.filter((v) => v.assignment === row.assignment);
  const next = nextVisit(queue);
  if (action === "arrive") {
    return inQueue(row) && !row.arrived ? "allowed" : "invalid-state";
  }
  if (action === "recall") {
    if (row.state !== "missed") return "invalid-state";
    return row.review ? "review-required" : "allowed";
  }
  if (action === "finish")
    return row.state === "consulting" ? "allowed" : "invalid-state";
  if (action === "miss") {
    if (row.state !== "called" || row.called === undefined)
      return "invalid-state";
    return now >= callDeadline(row) ? "allowed" : "grace-active";
  }
  if (action === "return") {
    if (row.state !== "held" || row.hold === undefined) return "invalid-state";
    return now < row.hold + 30 ? "allowed" : "deadline-expired";
  }
  if (action === "enter" || action === "call") {
    if (blocked) return "admissions-blocked";
    if (next?.id !== row.id) return "not-next";
    if (action === "enter")
      return row.state === "waiting" || row.state === "called"
        ? "allowed"
        : "invalid-state";
    if (row.state !== "waiting") return "invalid-state";
    return queue.some((v) => v.id !== row.id && v.state === "called")
      ? "call-outstanding"
      : "allowed";
  }
  if (action === "hold" || action === "defer") {
    if (!canHold(row, now))
      return row.returned !== undefined &&
        row.hold !== undefined &&
        now >= row.hold + 30
        ? "deadline-expired"
        : "invalid-state";
    return "allowed";
  }
  return "invalid-state";
}
export function transition(
  list: Visit[],
  id: string,
  action: Action,
  now: number,
  blocked: boolean,
  grace = 5,
  checkedBy?: string,
): Visit[] {
  const row = list.find((v) => v.id === id);
  if (!row) return list;
  const queue = list.filter((v) => v.assignment === row.assignment);
  const isNext = nextVisit(queue)?.id === id;
  const reason = actionReason(list, id, action, now, blocked);
  if (reason !== "allowed") return list;
  const complete = (v: Visit): Visit => ({
    ...v,
    state: "completed",
    elapsed: now - (v.started ?? now),
  });
  if (action === "arrive")
    return list.map((v) =>
      v === row
        ? { ...v, arrived: true, arrivedAt: now, checkedHere: true, checkedBy }
        : v,
    );
  if (action === "recall")
    return list.map((v) =>
      v === row
        ? {
            ...v,
            state: "waiting",
            recalls: (v.recalls ?? 0) + 1,
            arrived: true,
            arrivedAt: now,
            checkedHere: true,
            checkedBy,
            returned: 1 + Math.max(0, ...queue.map((x) => x.returned ?? 0)),
            returnHistory: [...(v.returnHistory ?? []), now],
          }
        : v,
    );
  if (action === "enter")
    return list.map((v) =>
      v === row
        ? {
            ...v,
            ...(!v.arrived && {
              arrived: true,
              arrivedAt: now,
              checkedHere: true,
              checkedBy,
            }),
            state: "consulting",
            started: now,
          }
        : v.assignment === row.assignment && v.state === "consulting"
          ? complete(v)
          : v,
    );
  if (action === "finish" && row.state === "consulting")
    return list.map((v) => (v === row ? complete(v) : v));
  if (action === "miss" && row.state === "called")
    return list.map((v) =>
      v === row ? { ...v, state: "missed", arrived: false } : v,
    );
  if (action === "call" && isNext && !blocked && row.state === "waiting")
    return list.map((v) =>
      v === row
        ? {
            ...v,
            state: "called",
            called: now,
            gracePaused: 0,
            grace,
            callHistory: [...(v.callHistory ?? []), now],
          }
        : v,
    );
  if ((action === "hold" || action === "defer") && canHold(row, now)) {
    const review = action === "defer" || (row.state === "waiting" && !isNext);
    return list.map((v) =>
      v === row
        ? {
            ...v,
            hold: v.hold ?? now,
            holdHistory: [...(v.holdHistory ?? []), now],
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
    now < row.hold + 30 &&
    row.state === "held"
  )
    return list.map((v) =>
      v === row
        ? {
            ...v,
            review: false,
            returned: 1 + Math.max(0, ...queue.map((x) => x.returned ?? 0)),
            returnHistory: [...(v.returnHistory ?? []), now],
            arrived: true,
            arrivedAt: now,
            checkedHere: true,
            checkedBy,
            state: "waiting",
          }
        : v,
    );
  return list;
}
export const callDeadline = (v: Visit) =>
  (v.called ?? 0) + (v.grace ?? 5) + (v.gracePaused ?? 0);

export function advanceQueue(
  list: Visit[],
  now: number,
  minutes: number,
  paused: (doctor: string) => number,
) {
  return expire(
    list.map((v) => {
      if (v.state !== "called") return v;
      const duration = Math.min(minutes, Math.max(0, paused(v.assignment)));
      return duration
        ? { ...v, gracePaused: (v.gracePaused ?? 0) + duration }
        : v;
    }),
    now + minutes,
  );
}
export function expire(list: Visit[], now: number): Visit[] {
  return list.map((v) =>
    v.state === "called" && v.called !== undefined && now >= callDeadline(v)
      ? { ...v, state: "missed", arrived: false }
      : v.hold !== undefined &&
          now >= v.hold + 30 &&
          !v.review &&
          v.state === "held"
        ? { ...v, state: "cancelled" }
        : v,
  );
}
