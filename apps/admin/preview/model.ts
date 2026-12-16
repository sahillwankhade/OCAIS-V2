export const samePerson = (a: string, b: string) =>
  a.trim().toLowerCase().replace(/\s+/g, " ") ===
  b.trim().toLowerCase().replace(/\s+/g, " ");
export const day = 86400000;
export const date = (t: number) =>
  new Date(t + 19800000).toISOString().slice(0, 10);
export const stamp = (t: number) =>
  new Date(t)
    .toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      dateStyle: "medium",
      timeStyle: "short",
      hour12: true,
    })
    .replace(/am|pm/g, (s) => s.toUpperCase()) + " IST";
export const money = (p: number) => "₹" + (p / 100).toLocaleString("en-IN");
export type Fields = Record<string, string>;
export const checks = ["Departments", "Schedules", "Configuration"];
export const roles = ["Administrator", "Doctor", "Receptionist"];
export function branch(id: number, name: string, city: string, active = false) {
  return {
    id,
    name,
    city,
    profile: {
      "Official name": name,
      City: city,
      "Hospital type": "Clinic",
      Country: "India",
    } as Fields,
    status: active ? "Active" : "Draft",
    verified: active,
    checks: active ? [...checks] : ([] as string[]),
    members: active
      ? roles.map((role) => ({
          role,
          person: "Dr Mira " + id,
          status: "Approved",
        }))
      : ([] as { role: string; person: string; status: string }[]),
    version: 0,
    updated: Date.now(),
    cash: active && id === 1,
    collector: active && id === 1 ? "Dr Mira 1" : "",
    health: "Recovery verified",
    stop: "None",
  };
}
export type Hospital = ReturnType<typeof branch>;
export function missing(h: Hospital) {
  return [
    ...checks.filter((c) => !h.checks.includes(c)),
    ...roles.filter(
      (r) => !h.members.some((m) => m.role === r && m.status === "Approved"),
    ),
    ...(h.verified ? [] : ["Verification"]),
  ];
}
export class Platform {
  collect(id: number) {
    const v = this.visits.find((x) => x.id === id),
      h = this.h;
    if (
      !v ||
      v.h !== h.id ||
      v.mode !== "Regular" ||
      v.paid ||
      !h.cash ||
      !h.collector ||
      h.status !== "Active" ||
      h.health !== "Recovery verified" ||
      h.stop !== "None" ||
      !this.can("Reconciliation")
    )
      return false;
    v.mode = "Cash";
    v.paid = 2000;
    v.settled = false;
    v.upgrade = true;
    this.log(
      "Cash upgrade",
      "#" + h.id + " SIM-" + id,
      "Collected",
      h.collector,
    );
    return true;
  }
  now = Date.now();
  hospitals = [
    branch(1, "Neem Family Clinic", "Nagpur", true),
    branch(2, "Neem Family Clinic", "Wardha", true),
    branch(3, "Lake Road Care", "Pune"),
  ];
  visits = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    h: i % 5 === 2 ? 1 : (i % 2) + 1,
    time:
      this.now -
      Math.floor(i / 12) * day -
      (i % 12) *
        Math.min(3600000, Math.floor(((this.now + 19800000) % day) / 12)),
    status: ["Completed", "Waiting", "Completed", "Disrupted"][i % 4],
    mode: ["UPI", "Regular", "Cash", "Regular", "UPI"][i % 5],
    correction: "",
    upgrade: false,
    paid: i % 5 !== 1 && i % 5 !== 3 && i % 13 !== 0 ? 2000 : 0,
    settled: i % 3 !== 0,
    wait: i % 53,
    duration: 6 + (i % 16),
    held: i % 7 === 0,
    recalled: i % 14 === 0,
    error: i % 12,
  }));
  notices: {
    title: string;
    body: string;
    audience: string;
    scope: string;
    start: number;
    end: number;
    status: string;
  }[] = [];
  alerts = [
    "Failed",
    "Queued",
    "Delivered",
    "Expired",
    "Suppressed",
    "Retried",
  ].map((status, i) => ({
    status,
    time: this.now - i * day,
    cost: i === 2 ? 65 : 0,
    retries: i === 5 ? 1 : 0,
    channel: ["Web Push", "In-app", "WhatsApp", "SMS"][i % 4],
  }));
  cases = [
    "Account access",
    "Hospital onboarding",
    "Booking or queue",
    "Payment reconciliation",
    "Connectivity",
    "Technical",
  ].map((category, i) => ({
    category,
    h: (i % 3) + 1,
    status: "Open",
    owner: "Unassigned",
    priority: i % 2 ? "High" : "Normal",
    history: ["Opened"],
    time: this.now,
  }));
  operators = ["Asha Rao", "Dev Joshi", "Ravi Shah"].map((name, i) => ({
    name,
    status: "Active",
    permissions: i === 2 ? ["Reports"] : permissions.slice(),
    profile: {
      "Business email": "operator" + i + "@example.invalid",
      Designation: i === 2 ? "Reporting analyst" : "Platform administrator",
      "Joining date": "2026-01-01",
    } as Fields,
    version: 0,
  }));
  actor = this.operators[0];
  fresh = 0;
  message = "";
  audit: string[][] = [];
  selected = 1;
  get h() {
    return this.hospitals[this.selected - 1];
  }
  can(key: string) {
    return (
      this.actor.status === "Active" && this.actor.permissions.includes(key)
    );
  }
  log(action: string, scope: string, outcome: string, reason: string) {
    this.audit.unshift([
      stamp(Date.now()),
      this.actor.name,
      action,
      scope,
      reason,
      outcome,
    ]);
    this.message = outcome + " · " + action;
  }
  requests: Review[] = [];
  get pending() {
    return this.requests.filter((r) => this.state(r) === "Pending");
  }
  reviewHistory(r: Review) {
    return this.audit.filter((a) => a[2] === r.action && a[3] === r.scope);
  }

  ask(
    action: string,
    scope: string,
    permission: string,
    reason: string,
    evidence: string,
    apply: () => void,
    valid: () => boolean,
    subject = "",
    tenant?: Hospital,
  ) {
    const owner = this.actor,
      version = owner.version,
      revision = tenant?.version;
    const live = () =>
      owner.status === "Active" &&
      owner.permissions.includes(permission) &&
      owner.version === version &&
      (!tenant ||
        (scope.startsWith("#" + tenant.id + " ") &&
          this.hospitals[tenant.id - 1] === tenant &&
          tenant.version === revision)) &&
      valid();
    const outcome =
      !permissions.includes(permission) ||
      !this.can(permission) ||
      permission === "Reports" ||
      samePerson(owner.name, subject) ||
      !reason.trim() ||
      !evidence.trim() ||
      !live()
        ? "Denied"
        : this.requests.some(
              (r) =>
                r.action === action &&
                r.scope === scope &&
                this.state(r) === "Pending",
            )
          ? "Duplicate"
          : "Pending";
    if (outcome === "Pending")
      this.requests.unshift({
        action,
        scope,
        permission,
        reason,
        evidence,
        apply,
        live,
        subject,
        owner: owner.name,
        status: "Pending",
        expires: Date.now() + 72 * 3600000,
        reviewer: "—",
        tenant,
      });
    this.log(action, scope, outcome, reason);
    if (!reason.trim() || !evidence.trim())
      this.message = "Enter a reason and supporting evidence";
    return outcome;
  }
  state(r: Review) {
    return r.status !== "Pending"
      ? r.status
      : Date.now() >= r.expires
        ? "Expired"
        : r.live()
          ? "Pending"
          : "Stale";
  }
  decide(r: Review, result: string) {
    const outcome =
      !this.requests.includes(r) ||
      !this.can(r.permission) ||
      samePerson(this.actor.name, r.owner) ||
      samePerson(this.actor.name, r.subject) ||
      Date.now() >= this.fresh
        ? "Denied"
        : this.state(r) !== "Pending"
          ? this.state(r) + " · no change"
          : result;
    if (["Approved", "Rejected", "Corrections requested"].includes(outcome)) {
      r.status = outcome;
      r.reviewer = this.actor.name;
      if (outcome === "Approved") {
        r.approvedUntil = Math.min(
          Date.now() +
            (r.action === "Restricted review" ||
            r.action === "Appoint" ||
            r.permission === "Recovery"
              ? 900000
              : 72 * 3600000),
          r.expires,
        );
        r.apply();
      }
      if (r.tenant) {
        if (r.action === "Verify" && outcome !== "Approved")
          r.tenant.status = outcome;
        if (outcome === "Approved" || r.action === "Verify")
          this.touch(r.tenant);
      }
    }
    this.log(r.action, r.scope, outcome, r.reason);
  }
  touch(h: Hospital) {
    h.version++;
    h.updated = Date.now();
  }
}
export const permissions = [
  "Onboarding",
  "Roles",
  "Operator appointment",
  "Permissions",
  "Reports",
  "Cash acceptance",
  "Collector",
  "Reconciliation",
  "Correction",
  "Recovery",
  "Restricted access",
  "Publisher",
  "Operations",
];
export type Review = {
  action: string;
  scope: string;
  permission: string;
  reason: string;
  evidence: string;
  apply: () => void;
  live: () => boolean;
  subject: string;
  owner: string;
  status: string;
  expires: number;
  reviewer: string;
  approvedUntil?: number;
  tenant?: Hospital;
};
export function ready(h: Hospital) {
  return !missing(h).length && ["Verified", "Suspended"].includes(h.status);
}
export function canRemove(h: Hospital, person: string) {
  return h.members.some(
    (m) =>
      m.role === "Administrator" &&
      m.status === "Approved" &&
      !samePerson(m.person, person),
  );
}
export function operational(p: Platform) {
  return p.operators.filter(
    (o) =>
      o.status === "Active" && o.permissions.includes("Operator appointment"),
  ).length;
}
export function totals(rows: Platform["visits"]) {
  const sum = (mode = "", settled = false) =>
    rows.reduce(
      (n, v) =>
        n +
        ((!mode || v.mode === mode) && (!settled || v.settled) ? v.paid : 0),
      0,
    );
  return {
    gross: sum(),
    cash: sum("Cash"),
    upi: sum("UPI"),
    received: sum("", true),
    outstanding: sum("Cash") - sum("Cash", true),
  };
}
