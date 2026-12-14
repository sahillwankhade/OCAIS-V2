import { queueProjection, status, transition, type Action } from "./operations";
import type { Doctor, Visit } from "./visits";

export type Pause = { start?: number; duration?: number };
export const sessionClose = 230; // Minutes after the fixture's 10:10 AM snapshot.
export const hospitalClose = 290;
export const cutoff = Math.min(sessionClose, hospitalClose) - 60;

export function doctorShift(
  doctor: Doctor,
  visits: Visit[],
  now: number,
  scenario: string,
  stopped: boolean,
  pause?: Pause,
  config = { hospitalClose, sessionClose, cutoff, limit: 30, duration: 5 },
) {
  const active =
    pause?.start !== undefined &&
    (pause.duration === undefined || now < pause.start + pause.duration);
  const breakLeft =
    active && pause?.duration ? pause.start! + pause.duration - now : 0;
  const boundary =
    now >= config.hospitalClose
      ? "closed"
      : now >= config.sessionClose
        ? "schedule"
        : now >= config.cutoff
          ? "cutoff"
          : "open";
  const base = status(
    doctor,
    visits,
    { reason: scenario },
    now,
    false,
    stopped,
    false,
    config.limit,
  );
  const restriction = base.blocked
    ? base.reason
    : boundary === "closed" || boundary === "schedule"
      ? boundary
      : undefined;
  const reason =
    restriction ??
    (active ? (breakLeft ? "timed" : "indefinite") : base.reason);
  const booking =
    restriction ??
    (boundary === "cutoff"
      ? boundary
      : active && !breakLeft
        ? "indefinite"
        : base.booking);
  const blocked = Boolean(
    restriction || active || (pause && pause.start === undefined),
  );
  const unavailable = ["inactive", "unverified", "stale"].includes(scenario);
  const projected = queueProjection(visits, doctor.name);
  const durations = projected.queue.flatMap((v) =>
    v.state === "completed" && v.elapsed !== undefined ? [v.elapsed] : [],
  );
  const average = durations.length
    ? Math.max(
        1,
        Math.round(durations.reduce((a, b) => a + b, 0) / durations.length),
      )
    : config.duration;
  const delay = breakLeft + (scenario === "delay" ? 15 : 0);
  const remaining = base.current ? Math.max(1, average - base.minutes) : 0;
  const estimate =
    restriction ||
    (active && !breakLeft) ||
    (pause && pause.start === undefined)
      ? null
      : remaining + delay + base.waiting * average;
  return {
    ...base,
    reason,
    booking,
    blocked,
    unavailable,
    breakLeft,
    average,
    estimate,
    active,
  };
}

export function doctorAction(
  list: Visit[],
  shift: ReturnType<typeof doctorShift>,
  id: string,
  action: Action,
  now: number,
  expected: string | null,
  offline: boolean,
) {
  if (
    offline ||
    shift.unavailable ||
    !list.some((v) => v.id === id && v.doctor === shift.name)
  )
    return list;
  if ((queueProjection(list, shift.name).current?.id ?? null) !== expected)
    return list;
  return transition(list, id, action, now, shift.blocked);
}
