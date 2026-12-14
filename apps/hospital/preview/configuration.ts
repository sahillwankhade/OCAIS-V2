import type { Facility } from "./overview";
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
export function effective(settings: typeof defaults, s: Schedule) {
  const first = minutes(s.open) <= 0 && minutes(s.close) > 0;
  const second = s.second && minutes(s.second) <= 0 && minutes(s.end) > 0;
  const close = minutes(second ? s.end : s.close);
  const hospitalClose = minutes(settings.close);
  return {
    limit: s.limit ?? settings.limit,
    duration: s.duration ?? settings.duration,
    sessionClose: close,
    hospitalClose,
    cutoff: Math.min(close, hospitalClose) - settings.cutoff,
    closed:
      settings.closed ||
      settings.holiday === today ||
      !settings.days.includes("0") ||
      minutes(settings.open) > 0 ||
      hospitalClose <= 0,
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
export type Member = {
  id: string;
  name: string;
  department: string;
  role: "doctor" | "desk";
  active: boolean;
  verified: boolean;
  requested?: boolean;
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
  const doctors = f.doctors.map((d, i) => ({
    id: "D0" + (i + 1),
    name: d.name,
    department: String(d.specialty),
    role: "doctor" as const,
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
  return [
    ...doctors,
    {
      id: "R01",
      name: f.receptionist,
      department: "",
      role: "desk",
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
