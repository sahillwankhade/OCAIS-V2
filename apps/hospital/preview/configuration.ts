import type { Role } from "../src/app/workspace";
import { solo, type Facility } from "./overview";
export const today = "2026-12-13";
export const defaults = {
  open: "08:00",
  close: "15:00",
  limit: 30,
  cutoff: 60,
  reserve: 30,
  grace: 5,
  duration: 5,
  days: "0123456",
  holiday: "",
  closed: false,
};
export type Schedule = {
  open: string;
  close: string;
  second: string;
  end: string;
  days: string;
  limit?: number;
  duration?: number;
  exception: string;
  start: string;
};
export const initialSchedule: Schedule = {
  open: "09:00",
  close: "14:00",
  second: "",
  end: "",
  days: "0123456",
  exception: "",
  start: today,
};
export function minutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute - 610;
}
export function effective(settings: typeof defaults, s: Schedule, now = 0) {
  const first = minutes(s.open) <= now && minutes(s.close) > now;
  const second = s.second && minutes(s.second) <= now && minutes(s.end) > now;
  const close = minutes(second ? s.end : s.close);
  const hospitalClose = minutes(settings.close);
  return {
    grace: settings.grace,
    reserve: settings.reserve,
    limit: s.limit ?? settings.limit,
    duration: s.duration ?? settings.duration,
    sessionClose: close,
    hospitalClose,
    cutoff: Math.min(close, hospitalClose) - settings.cutoff,
    closed:
      settings.closed ||
      settings.holiday === today ||
      !settings.days.includes("0") ||
      minutes(settings.open) > now ||
      hospitalClose <= now,
    outside:
      !s.days.includes("0") ||
      s.start > today ||
      s.exception === today ||
      (!first && !second),
  };
}
export function conflict(s: Schedule, external: boolean) {
  if (
    !s.days ||
    s.open >= s.close ||
    !!s.second !== !!s.end ||
    (s.second && s.second >= s.end)
  )
    return "range";
  if (s.second && s.second < s.close) return "overlap";
  if (
    external &&
    s.days.includes("0") &&
    [
      [s.open, s.close],
      [s.second, s.end],
    ].some(([a, b]) => a < "17:00" && b > "15:00")
  )
    return "external";
}
export const roles: Role[] = ["admin", "doctor", "receptionist"];
export type Grant =
  "approved" | "pending" | "suspended" | "rejected" | "revoked";
export function allowedRoles(m: Member) {
  return m.active && m.verified && !m.suspended && !m.ended
    ? roles.filter(
        (r) =>
          m.grants[r] === "approved" &&
          (r !== "doctor" || m.assignment !== undefined),
      )
    : [];
}
export type Member = {
  identity: string;
  grants: Partial<Record<Role, Grant>>;
  assignment?: number;
  collector?: boolean;
  suspended?: boolean;
  ended?: boolean;

  id: string;
  name: string;
  department: string;

  active: boolean;
  verified: boolean;

  experience?: string;
  languages?: string;
  qualifications?: string;
  registration?: string;
  authority?: string;
  title?: string;
  designation?: string;
  email?: string;
  joining?: string;
  employment?: string;
  specialty?: string;
  linked?: boolean;
  cabin: number;
  schedule: Schedule;
};
export function roster(f: Facility): Member[] {
  const doctors = f.doctors.map((d, i): Member => ({
    id: "D0" + (i + 1),
    name: d.name,
    department: String(d.specialty),
    identity: f.name + "-doctor-" + i,
    assignment: i,
    grants:
      i === 1
        ? { doctor: "approved", receptionist: "approved", admin: "rejected" }
        : { doctor: "approved" },
    active: true,
    verified: true,
    cabin: d.cabin,
    schedule: initialSchedule,
    experience: "12",
    languages: "English, हिन्दी, मराठी",
    qualifications: d.specialty === 3 ? "MBBS, DM" : "MBBS, MD",
    registration: "SAMPLE-" + i,
    authority: "Sample Council",
  }));
  if (f === solo)
    return [
      {
        ...doctors[0],
        identity: "NEEL",
        id: "C01",
        collector: true,
        grants: {
          admin: "approved",
          doctor: "approved",
          receptionist: "approved",
        },
      },
    ];
  return [
    ...doctors,
    {
      id: "ADM01",
      identity: f.name + "-administrator",
      name: f.admin,
      department: "",
      grants: { admin: "approved" },
      active: true,
      verified: true,
      cabin: 0,
      schedule: initialSchedule,
    },
    {
      id: "R01",
      name: f.receptionist,
      department: "",
      identity: f.name + "-desk",
      grants: { receptionist: "approved", admin: "suspended" },
      collector: f.collector,
      active: true,
      verified: true,
      cabin: 0,
      schedule: initialSchedule,
    },
  ];
}
export type Department = { id: string; name: string; active: boolean };
export type Room = { number: number; active: boolean };
export type AdminProps = {
  members: Member[];
  departments: Department[];
  rooms: Room[];
  save: (m: Member, event: string) => void;
  settings: typeof defaults;
  busy: (m: Member) => boolean;
};
