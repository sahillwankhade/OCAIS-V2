import { describe, expect, it } from "vitest";
import {
  canHold,
  expire,
  inQueue,
  nextVisit,
  queueProjection,
  transition,
  type Action,
} from "../apps/hospital/preview/operations";
import { seed } from "../apps/hospital/preview/visits";
import { facilities } from "../apps/hospital/preview/overview";

const initial = () => seed(facilities.a);
const byToken = (visits: ReturnType<typeof initial>, token: string) =>
  visits.find((visit) => visit.doctor === "Dr A" && visit.token === token)!;
const apply = (
  visits: ReturnType<typeof initial>,
  token: string,
  action: Action,
  now: number,
  blocked = false,
) => transition(visits, byToken(visits, token).id, action, now, blocked);

describe("queue lifecycle", () => {
  it("recalls a verified missed visit without replacing its identity or payment", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);
    visits = apply(visits, "045", "hold", 0);
    visits = apply(visits, "042", "finish", 0);
    const original = byToken(visits, "040");

    const recalled = apply(visits, "040", "recall", 0);

    expect(
      nextVisit(recalled.filter((visit) => visit.doctor === "Dr A"))?.token,
    ).toBe("040");
    expect(byToken(recalled, "040")).toMatchObject({
      id: original.id,
      token: "040",
      state: "waiting",
      arrived: true,
      method: original.method,
      returned: 1,
    });
    expect(recalled).toHaveLength(visits.length);
  });

  it("allows a repeated hold and return without resetting the original deadline", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);
    visits = apply(visits, "043", "return", 1);
    const firstDeadline = byToken(visits, "043").hold! + 30;

    expect(canHold(byToken(visits, "043"), 2)).toBe(true);
    visits = apply(visits, "043", "hold", 2);
    expect(byToken(visits, "043").hold).toBe(0);
    expect(byToken(visits, "043").holdHistory).toEqual([0, 2]);

    visits = apply(visits, "043", "return", 3);
    expect(byToken(visits, "043")).toMatchObject({
      state: "waiting",
      returned: 2,
      returnHistory: [1, 3],
    });
    expect(byToken(visits, "043").hold! + 30).toBe(firstDeadline);
  });

  it("rejects return at the deadline and preserves the once-only terminal state", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);

    expect(apply(visits, "043", "return", 30)).toBe(visits);
    visits = expire(visits, 30);
    expect(byToken(visits, "043").state).toBe("cancelled");
    expect(apply(visits, "043", "return", 31)).toBe(visits);
  });

  it("includes confirmed visits without recording presence and excludes missed visits", () => {
    const visits = initial();

    expect(inQueue(byToken(visits, "040"))).toBe(false);
    expect(inQueue(byToken(visits, "046"))).toBe(true);
    expect(byToken(visits, "046").arrived).toBe(false);
    expect(
      nextVisit(visits.filter((visit) => visit.doctor === "Dr A"))?.token,
    ).toBe("043");
  });

  it("projects doctor queue buckets without double-counting ineligible visits", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);

    const projection = queueProjection(visits, "A");

    expect(projection.counts).toEqual({
      current: 1,
      ready: 2,
      called: 0,
      missed: 1,
      held: 1,
      returned: 0,
    });
    expect(projection.next?.token).toBe("045");
  });

  it("optionally records arrival without changing queue order or consultation", () => {
    const visits = initial();
    const arrived = apply(visits, "046", "arrive", 0);

    expect(byToken(arrived, "046")).toMatchObject({
      state: "waiting",
      arrived: true,
      checkedHere: true,
    });
    expect(byToken(arrived, "042").state).toBe("consulting");
    expect(queueProjection(arrived, "A").next?.token).toBe("043");
    expect(apply(arrived, "046", "arrive", 1)).toBe(arrived);
  });

  it("distinguishes verified absence and patient-requested deferral before arrival", () => {
    const visits = initial();
    expect(byToken(apply(visits, "046", "hold", 0), "046")).toMatchObject({
      state: "held",
      holdReason: "absence",
      arrived: false,
    });
    expect(apply(visits, "046", "defer", 0)).not.toBe(visits);
    expect(byToken(apply(visits, "046", "defer", 0), "046")).toMatchObject({
      state: "held",
      holdReason: "request",
    });
  });

  it("serves verified returns by return order after valid calls", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);
    visits = apply(visits, "045", "hold", 0);
    visits = apply(visits, "042", "finish", 0);
    visits = apply(visits, "045", "return", 0);
    visits = apply(visits, "043", "return", 0);
    visits = apply(visits, "040", "recall", 0);

    const doctorQueue = visits.filter((visit) => visit.doctor === "Dr A");
    expect(nextVisit(doctorQueue)?.token).toBe("045");
    visits = apply(visits, "045", "enter", 0);
    expect(
      nextVisit(visits.filter((visit) => visit.doctor === "Dr A"))?.token,
    ).toBe("043");
    visits = apply(visits, "043", "enter", 0);
    expect(
      nextVisit(visits.filter((visit) => visit.doctor === "Dr A"))?.token,
    ).toBe("040");

    visits = apply(visits, "040", "call", 0);
    visits = apply(visits, "046", "arrive", 0);
    expect(
      nextVisit(visits.filter((visit) => visit.doctor === "Dr A"))?.token,
    ).toBe("040");
  });

  it("turns an expired call into a recoverable missed visit", () => {
    let visits = initial();
    visits = apply(visits, "043", "call", 0);
    expect(
      visits.filter(
        (visit) => visit.doctor === "Dr A" && visit.state === "called",
      ),
    ).toHaveLength(1);

    visits = expire(visits, 5);

    expect(byToken(visits, "043").state).toBe("missed");
    expect(
      visits.filter(
        (visit) => visit.doctor === "Dr A" && visit.state === "called",
      ),
    ).toHaveLength(0);
  });

  it("keeps arrival and return available during a doctor break", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);

    expect(apply(visits, "043", "return", 1, true)).not.toBe(visits);
    expect(apply(visits, "046", "arrive", 1, true)).not.toBe(visits);
  });

  it("records previously unrecorded arrival and consultation entry together", () => {
    let visits = initial();
    visits = apply(visits, "043", "hold", 0);
    visits = apply(visits, "045", "hold", 0);
    visits = apply(visits, "046", "call", 1);
    expect(byToken(visits, "046").arrived).toBe(false);
    const entered = apply(visits, "046", "enter", 2);
    expect(byToken(entered, "046")).toMatchObject({
      state: "consulting",
      arrived: true,
      arrivedAt: 2,
      started: 2,
    });
    expect(byToken(entered, "042").state).toBe("completed");
    const recorded = apply(visits, "046", "arrive", 1);
    expect(byToken(apply(recorded, "046", "enter", 2), "046").arrivedAt).toBe(
      1,
    );
  });

  it("makes duplicate transitions idempotent", () => {
    const visits = initial();
    const entered = apply(visits, "043", "enter", 4);
    const firstStart = byToken(entered, "043").started;
    const duplicate = apply(entered, "043", "enter", 9);

    expect(duplicate).toBe(entered);
    expect(byToken(duplicate, "043").started).toBe(firstStart);
    expect(
      entered.filter(
        (visit) => visit.doctor === "Dr A" && visit.state === "consulting",
      ),
    ).toHaveLength(1);
  });
});
import { doctorShift, doctorAction } from "../apps/hospital/preview/shift";

describe("Doctor assignment and clock", () => {
  const doctor = facilities.a.doctors[0];
  const assigned = () => initial().filter((v) => v.doctor === doctor.name);
  it("uses the earlier closing boundary and retains confirmed capacity", () => {
    const visits = assigned();
    expect(doctorShift(doctor, visits, 169, "open", false).booking).toBe(
      "open",
    );
    expect(doctorShift(doctor, visits, 170, "open", false).booking).toBe(
      "cutoff",
    );
    const full = doctorShift(doctor, visits, 0, "full", true);
    expect(full.left).toBe(0);
    expect(full.blocked).toBe(false);
    expect(doctorShift(doctor, visits, 0, "reduced", false).today).toBe(17);
  });
  it("preserves stop and absence across break expiry", () => {
    const shift = (now: number, reason: string) =>
      doctorShift(doctor, assigned(), now, reason, true, {
        start: 0,
        duration: 10,
      });
    expect(shift(9, "open").blocked).toBe(true);
    expect(shift(10, "open").booking).toBe("stopped");
    expect(shift(10, "absent").blocked).toBe(true);
    expect(shift(4, "absent").reason).toBe("absent");
  });
  it("keeps hospital and assignment restrictions independent", () => {
    const facilityPause = { start: 0, duration: 10 };
    const restricted = (now: number, stop = false, pause = facilityPause) =>
      doctorShift(
        doctor,
        assigned(),
        now,
        "open",
        false,
        undefined,
        undefined,
        false,
        false,
        { pause, stopped: stop },
      );

    expect(restricted(9)).toMatchObject({
      blocked: true,
      reason: "timed",
      booking: "timed",
      breakLeft: 1,
    });
    expect(restricted(10)).toMatchObject({
      blocked: false,
      booking: "open",
      breakLeft: 0,
    });
    expect(restricted(10, true)).toMatchObject({
      blocked: false,
      booking: "stopped",
    });
    expect(restricted(10, false, { start: 0 })).toMatchObject({
      blocked: true,
      reason: "indefinite",
      booking: "indefinite",
    });
    const config = {
      hospitalClose: 290,
      sessionClose: 230,
      cutoff: 170,
      limit: 17,
      duration: 5,
      grace: 5,
      reserve: 30,
    };
    expect(
      doctorShift(
        doctor,
        assigned(),
        10,
        "open",
        false,
        undefined,
        config,
        false,
        false,
        { pause: facilityPause },
      ),
    ).toMatchObject({ booking: "full", blocked: false });
    expect(
      doctorShift(
        doctor,
        assigned(),
        175,
        "open",
        false,
        undefined,
        config,
        false,
        false,
        { pause: facilityPause },
      ),
    ).toMatchObject({ booking: "cutoff", blocked: false });
  });
  it("makes estimates unknown whenever an indefinite break overlaps a timed break", () => {
    const timedDoctor = { start: 0, duration: 10 };
    const timedHospital = { start: 0, duration: 20 };
    const indefinite = { start: 0 };
    const shift = (
      pause: typeof timedDoctor | typeof indefinite | undefined,
      hospitalPause: typeof timedHospital | typeof indefinite | undefined,
      now = 5,
    ) =>
      doctorShift(
        doctor,
        assigned(),
        now,
        "open",
        false,
        pause,
        undefined,
        false,
        false,
        { pause: hospitalPause },
      );

    expect(shift(timedDoctor, indefinite).estimate).toBeNull();
    expect(shift(indefinite, timedHospital).estimate).toBeNull();
    expect(shift(timedDoctor, timedHospital).estimate).not.toBeNull();
    expect(shift(indefinite, indefinite).estimate).toBeNull();
    expect(shift(timedDoctor, undefined).estimate).not.toBeNull();
    expect(shift(undefined, indefinite).estimate).toBeNull();
  });
  it("rejects stale current, offline and wrong assignment actions", () => {
    const visits = initial();
    const d = doctorShift(doctor, visits, 0, "open", false);
    const target = byToken(visits, "043").id;
    const current = byToken(visits, "042").id;
    expect(doctorAction(visits, d, target, "enter", 0, null, false)).toBe(
      visits,
    );
    expect(doctorAction(visits, d, target, "enter", 0, current, true)).toBe(
      visits,
    );
    expect(
      doctorAction(
        visits,
        d,
        visits.find((v) => v.doctor !== d.name)!.id,
        "hold",
        0,
        current,
        false,
      ),
    ).toBe(visits);
    for (const reason of ["stale", "inactive", "unverified"]) {
      expect(
        doctorAction(
          visits,
          doctorShift(doctor, visits, 0, reason, false),
          target,
          "finish",
          0,
          current,
          false,
        ),
      ).toBe(visits);
    }
  });
  it("keeps identity and allows one cabin and one call through successive turns", () => {
    let visits = assigned();
    const identity = () =>
      visits.map((v) => [v.id, v.token, v.method, v.intent]);
    const original = identity();
    for (const token of ["043", "045", "046"]) {
      for (const action of ["call", "enter", "finish"] as const) {
        const d = doctorShift(doctor, visits, 5, "open", false);
        const id = byToken(visits, token).id;
        const current = queueProjection(visits, d.id).current?.id ?? null;
        visits = doctorAction(visits, d, id, action, 5, current, false);
        expect(byToken(visits, token).state).toBe(
          { call: "called", enter: "consulting", finish: "completed" }[action],
        );
        expect(doctorAction(visits, d, id, action, 5, current, false)).toBe(
          visits,
        );
        expect(identity()).toEqual(original);
        for (const state of ["consulting", "called"])
          expect(
            visits.filter((v) => v.state === state).length,
          ).toBeLessThanOrEqual(1);
      }
    }
    expect(queueProjection(visits, doctor.id).next).toBeUndefined();
  });
});
import {
  allowedRoles,
  roles,
  roster,
  defaults,
  effective,
  initialSchedule,
  conflict,
} from "../apps/hospital/preview/configuration";
describe("Administrator configuration", () => {
  it("inherits capacity, respects overrides and preserves excess demand", () => {
    const d = facilities.a.doctors[0],
      list = initial();
    const settings = { ...defaults, limit: 22, close: "13:30" };
    expect(effective(settings, initialSchedule).cutoff).toBe(140);
    const config = effective(settings, { ...initialSchedule, limit: 9 });
    const view = doctorShift(d, list, 0, "open", false, undefined, config);
    expect(view.today).toBe(17);
    expect(view.left).toBe(0);
    expect(view.booking).toBe("full");
    expect(view.blocked).toBe(false);
    expect(effective(settings, initialSchedule).limit).toBe(22);
  });
  it("rejects internal overlap and verified external conflicts", () => {
    expect(
      conflict({ ...initialSchedule, second: "13:30", end: "14:30" }, false),
    ).toBe("overlap");
    expect(conflict({ ...initialSchedule, close: "16:00" }, true)).toBe(
      "external",
    );
    expect(conflict({ ...initialSchedule, close: "08:00" }, false)).toBe(
      "range",
    );
  });
});
describe("verified memberships", () => {
  it("projects every combination independently without duplicating employees", () => {
    const members = roster(facilities.solo);
    expect(members).toHaveLength(1);
    expect(seed(facilities.solo)).toEqual([]);
    const owner = members[0];
    expect(allowedRoles(owner)).toEqual(["admin", "doctor", "receptionist"]);
    for (let mask = 1; mask < 8; mask++) {
      const subset = roles.filter((_, i) => mask & (1 << i));
      const grants = Object.fromEntries(
        subset.map((role) => [role, "approved"]),
      );
      expect(allowedRoles({ ...owner, grants })).toEqual(subset);
    }
  });
  it("requires effective grants, employment, identity, membership and Doctor assignment", () => {
    const m = roster(facilities.solo)[0];
    for (const patch of [
      { active: false },
      { verified: false },
      { ended: true },
      { suspended: true },
    ])
      expect(allowedRoles({ ...m, ...patch })).toEqual([]);
    for (const grant of [
      "revoked",
      "pending",
      "rejected",
      "suspended",
    ] as const)
      expect(
        allowedRoles({ ...m, grants: { ...m.grants, receptionist: grant } }),
      ).toEqual(["admin", "doctor"]);
    expect(allowedRoles({ ...m, assignment: undefined })).toEqual([
      "admin",
      "receptionist",
    ]);
  });
});

import { admission, waitingRange } from "../apps/shared/src/admission";
import { newDay } from "../apps/hospital/preview/clinic";
import { project, advanceDay } from "../apps/hospital/preview/projection";
describe("shared operational day", () => {
  const f = facilities.a,
    [a, e, g] = f.doctors;
  const fresh = () => newDay(f, roster(f));
  it("separates protected places, confirmed demand and the final reservation", () => {
    expect(admission(30, 30, 21, 21)).toMatchObject({
      left: 9,
      onlineBooking: "protected",
      booking: "open",
    });
    expect(admission(30, 30, 29, 20).onlineLeft).toBe(1);
    expect(admission(30, 40, 18, 18).onlineLeft).toBe(0);
    const day = fresh();
    day.settings = { ...defaults, limit: 18 };
    day.checkout = {
      actor: "R01",
      assignment: a.id,
      target: "",
      deadline: 5,
      response: "waiting",
      person: day.visits[0].person,
    };
    expect(project(day, a).shift).toMatchObject({
      left: 0,
      booking: "full",
      today: 17,
    });
    expect(project(day, a, day.visits, 0, "R01").shift.booking).toBe("open");
    expect(project(day, a, day.visits, 5).shift.left).toBe(1);
    day.checkout.target = day.visits[0].id;
    expect(project(day, a).shift.left).toBe(1);
  });
  it("protects configured call grace through mixed pauses independently", () => {
    const day = fresh();
    day.settings = { ...defaults, grace: 8 };
    for (const d of [a, g]) {
      const next = queueProjection(day.visits, d.id).next!;
      day.visits = doctorAction(
        day.visits,
        project(day, d).shift,
        next.id,
        "call",
        0,
        queueProjection(day.visits, d.id).current!.id,
        false,
      );
    }
    const advance = (n: number) => {
      day.visits = advanceDay(day, n);
      day.now += n;
    };
    day.work[a.id].pause = { start: 0, duration: 10 };
    advance(12);
    expect(queueProjection(day.visits, g.id).missed).toHaveLength(1);
    day.work[a.id].pause = { start: 12 };
    advance(30);
    day.work[a.id].pause = undefined;
    day.work[a.id].scenario = "absent";
    advance(10);
    day.work[a.id].scenario = "open";
    advance(5);
    expect(queueProjection(day.visits, a.id).called).toHaveLength(1);
    advance(1);
    expect(queueProjection(day.visits, a.id).called).toHaveLength(0);
    expect(day.work[a.id].breakMinutes).toBe(40);
  });
  it("expires timed hospital breaks without clearing independent stops or visits", () => {
    const day = fresh();
    const originalVisits = day.visits;
    const hospitalDay = day as typeof day & {
      hospitalPause?: { start?: number; duration?: number };
      hospitalStopped?: boolean;
    };
    hospitalDay.hospitalPause = { start: 0, duration: 10 };
    day.work[a.id].stopped = true;
    day.work[g.id].pause = { start: 0 };

    expect(project(day, a).shift).toMatchObject({
      blocked: true,
      reason: "timed",
      breakLeft: 10,
    });
    expect(project(day, g).shift.blocked).toBe(true);

    day.visits = advanceDay(day, 10);
    day.now += 10;

    expect(hospitalDay.hospitalPause).toBeUndefined();
    expect(day.visits).toHaveLength(originalVisits.length);
    expect(project(day, a).shift).toMatchObject({
      blocked: false,
      booking: "stopped",
    });
    expect(project(day, g).shift).toMatchObject({
      blocked: true,
      reason: "indefinite",
    });
  });
  it("checks assignment, attendance, session gap, second cutoff and holiday", () => {
    const day = fresh();
    expect(project(day, e).shift.blocked).toBe(true);
    day.work[e.id].approved = true;
    expect(project(day, e).shift.booking).toBe("open");
    const m = day.members.find((m) => m.assignment === 0)!;
    m.schedule = {
      ...initialSchedule,
      close: "11:00",
      second: "12:00",
      end: "14:00",
      limit: 19,
    };
    expect(project(day, a).shift.booking).toBe("cutoff");
    expect(project(day, a, day.visits, 60).shift.booking).toBe("schedule");
    expect(project(day, a, day.visits, 110).shift.booking).toBe("open");
    expect(project(day, a, day.visits, 170).shift.booking).toBe("cutoff");
    expect(project(day, g).shift.limit).toBe(30);
    day.settings = { ...defaults, holiday: "2026-12-13" };
    expect(project(day, g).shift.booking).toBe("closed");
  });
  it("uses duration fallback, remaining consultation, queue position and uncertainty", () => {
    expect(waitingRange(3, 7, 2, 10)).toEqual([36, 51]);
    expect(waitingRange(2, 5, 8, null)).toBeNull();
    const day = newDay(facilities.solo, roster(facilities.solo));
    day.settings = { ...defaults, duration: 9 };
    expect(project(day, facilities.solo.doctors[0]).shift.average).toBe(9);
  });
});
