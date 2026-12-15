import { admission, waitingRange } from "@ocaise/apps-shared/admission";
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
  config = {
    hospitalClose,
    sessionClose,
    cutoff,
    limit: 30,
    duration: 5,
    grace: 5,
    reserve: 30,
  },
  reserved = false,
  owner = false,
  hospital: { pause?: Pause; stopped?: boolean } = {},
) {
  const hospitalPause = hospital.pause,
    hospitalStopped = hospital.stopped;
  const pauses = [pause, hospitalPause].filter(
    (value): value is Pause => value !== undefined,
  );
  const activePauses = pauses.filter(
    (value) =>
      value.start !== undefined &&
      (value.duration === undefined || now < value.start + value.duration),
  );
  const active = activePauses.length > 0;
  const breakLeft = activePauses.reduce(
    (latest, value) =>
      value.duration
        ? Math.max(latest, value.start! + value.duration - now)
        : latest,
    0,
  );
  const indefinite = activePauses.some((value) => value.duration === undefined);
  const queued = pauses.some((value) => value.start === undefined);
  const bookingStopped = stopped || !!hospitalStopped;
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
    bookingStopped,
    reserved,
    config.limit,
  );
  const restriction = base.blocked
    ? base.reason
    : boundary === "closed" || boundary === "schedule"
      ? boundary
      : undefined;
  const reason =
    restriction ??
    (active
      ? indefinite
        ? "indefinite"
        : "timed"
      : queued
        ? "queued"
        : base.reason);
  const policy =
    restriction ??
    (boundary === "cutoff"
      ? boundary
      : active
        ? indefinite
          ? "indefinite"
          : "timed"
        : queued
          ? "queued"
          : base.booking);
  const blocked = Boolean(restriction || active || queued);
  const unavailable = ["inactive", "unverified", "stale"].includes(scenario);
  const projected = queueProjection(visits, doctor.id);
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
  const estimate =
    waitingRange(
      base.waiting,
      average,
      base.current ? base.minutes : null,
      restriction || (active && !breakLeft) || queued ? null : delay,
    )?.[0] ?? null;
  const online = projected.queue.filter(
    (v) => v.channel === "online" && v.state !== "cancelled",
  ).length;
  const capacity = admission(
    base.limit,
    config.reserve,
    base.limit - base.left,
    online,
    policy,
  );
  return {
    ...base,
    ...capacity,
    booking: owner && reserved ? policy : capacity.booking,
    grace: config.grace,
    delay,
    reason,

    blocked,
    scenario: active ? reason : base.scenario,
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
    !list.some((v) => v.id === id && v.assignment === shift.id)
  )
    return list;
  if ((queueProjection(list, shift.id).current?.id ?? null) !== expected)
    return list;
  return transition(list, id, action, now, shift.blocked, shift.grace);
}
