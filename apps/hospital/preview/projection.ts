import type { Snapshot } from "./clinic";
import {
  allowedRoles,
  effective,
  initialSchedule,
  today,
} from "./configuration";
import { doctorShift } from "./shift";
import { advanceQueue } from "./operations";
import type { Doctor } from "./visits";

export function project(
  day: Snapshot,
  doctor: Doctor,
  visits = day.visits,
  now = day.now,
  actor?: string,
) {
  const work = day.work[doctor.id];
  const m = day.members.find(
    (x) => day.facility.doctors[x.assignment ?? -1]?.id === doctor.id,
  );
  const config = effective(day.settings, m?.schedule ?? initialSchedule, now);
  const leave = work.leaveRequests?.find(
    (l) => l.date === today && ["approved", "pending"].includes(l.state),
  );
  const presence = !work.approved
    ? "attendance"
    : leave
      ? leave.state === "approved"
        ? "leave"
        : "pending"
      : work.scenario;
  const reason =
    !m ||
    !allowedRoles(m).includes("doctor") ||
    day.units?.some((u) => u.id === m.department && !u.active)
      ? "inactive"
      : day.closed || config.closed
        ? "closed"
        : config.outside
          ? "schedule"
          : presence;
  const checkout = day.checkout;
  const reserved =
    checkout?.assignment === doctor.id &&
    !checkout.target &&
    checkout.deadline > now;
  const shift = doctorShift(
    { ...doctor, paused: !work.approved && reason === "attendance" },
    visits,
    now,
    reason,
    !!work.stopped,
    work.pause,
    config,
    reserved,
    checkout?.actor === actor,
    {
      pause: day.hospitalPause,
      stopped: day.hospitalStopped,
    },
  );
  return { shift, config, presence };
}

// Advance one facility clock. Integrate blocked minutes per assignment across boundaries.
export function advanceDay(day: Snapshot, n: number) {
  const paused = new Map<string, number>();
  const disrupted = new Set<string>();
  for (const d of day.facility.doctors) {
    const w = day.work[d.id];
    let credit = 0;
    for (let i = 0; i < n; i++) {
      const { shift } = project(day, d, day.visits, day.now + i);
      if (shift.blocked) {
        credit++;
        disrupted.add(d.id);
      }
      if (shift.active) w.breakMinutes = (w.breakMinutes ?? 0) + 1;
    }
    if (
      w.pause?.start !== undefined &&
      w.pause.duration &&
      day.now + n >= w.pause.start + w.pause.duration
    )
      w.pause = undefined;
    paused.set(d.id, credit);
  }
  if (
    day.hospitalPause?.start !== undefined &&
    day.hospitalPause.duration &&
    day.now + n >= day.hospitalPause.start + day.hospitalPause.duration
  )
    day.hospitalPause = undefined;
  const protectedVisits = day.visits.map((v) =>
    v.state === "held" && disrupted.has(v.assignment)
      ? { ...v, review: true }
      : v,
  );
  return advanceQueue(protectedVisits, day.now, n, (id) => paused.get(id) ?? 0);
}
