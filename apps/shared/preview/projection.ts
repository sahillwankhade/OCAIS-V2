export type QueueRow = {
  assignment: string;
  token: string;
  state:
    | "waiting"
    | "called"
    | "held"
    | "missed"
    | "cancelled"
    | "completed"
    | "consulting";
  returned?: number;
};
export const inQueue = (v: QueueRow) =>
  v.state === "waiting" || v.state === "called";
export function order(a: QueueRow, b: QueueRow) {
  const rank = (v: QueueRow) =>
    v.state === "consulting"
      ? -2
      : v.state === "called"
        ? -1
        : v.state === "waiting"
          ? (v.returned ?? 100000)
          : 200000;
  return rank(a) - rank(b) || Number(a.token) - Number(b.token);
}
export function nextVisit<T extends QueueRow>(list: T[]) {
  return list.filter(inQueue).sort(order)[0];
}
export function queueProjection<T extends QueueRow>(list: T[], doctor: string) {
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
