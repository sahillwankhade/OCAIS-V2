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
  now = Date.now();
  hospitals = [
    branch(1, "Neem Family Clinic", "Nagpur", true),
    branch(2, "Neem Family Clinic", "Wardha", true),
    branch(3, "Lake Road Care", "Pune"),
  ];
  visits = Array.from({ length: 120 }, (_, i) => ({
    id: i + 1,
    h: (i % 2) + 1,
    time: this.now - Math.floor(i / 12) * day - (i % 12) * 3600000,
    status: ["Completed", "Waiting", "Completed", "Disrupted"][i % 4],
    mode: ["UPI", "Regular", "Cash", "Regular", "UPI"][i % 5],
    paid: i % 5 !== 1 && i % 5 !== 3 && i % 13 !== 0 ? 2000 : 0,
    settled: i % 3 !== 0,
    wait: i % 53,
    duration: 6 + (i % 16),
    held: i % 7 === 0,
    recalled: i % 14 === 0,
    error: i % 12,
  }));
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
  requests: { status: string }[] = [];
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
