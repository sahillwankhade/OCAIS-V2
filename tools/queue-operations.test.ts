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

    const projection = queueProjection(visits, "Dr A");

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
    expect(queueProjection(arrived, "Dr A").next?.token).toBe("043");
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
