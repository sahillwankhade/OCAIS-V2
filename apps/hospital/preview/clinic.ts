import { createContext, useContext, useLayoutEffect, useState } from "react";
import { defaults, initialSchedule, type Member } from "./configuration";
import type { Visit, Person } from "./visits";
import type { Pause } from "./shift";
import type { Leave } from "./schedule";
import type { Room, Department } from "./configuration";
import type { Chart } from "./care";

// A single mounted clinic owns these records. Role views and their dialogs remount.
export type ClinicDay = {
  rooms: Room[];
  units: Department[];
  audit: string[];
  profile: Record<string, string>;
  display: string;
  station: string;
  leaveRequests: Leave[];
  pause: Pause | undefined;
  stopped: boolean;
  breakMinutes: number;
  schedule: typeof initialSchedule;
  visits: Visit[];
  settings: typeof defaults;
  chart: Chart;
  now: number;
  attempt: number;
  checkout: {
    person: Person;
    target: string;
    deadline: number;
    response: string;
  };
};
type Snapshot = Partial<ClinicDay> &
  Pick<ClinicDay, "schedule" | "settings" | "now">;
export const Clinic = createContext<Snapshot | null>(null);
export function newDay(): Snapshot {
  return { schedule: initialSchedule, settings: defaults, now: 0, chart: {} };
}
export function useClinicRecord<K extends keyof ClinicDay>(
  key: K,
  initial: () => ClinicDay[K],
) {
  const day: Partial<ClinicDay> | null = useContext(Clinic);
  const state = useState<ClinicDay[K]>(() => day?.[key] ?? initial());
  const value = state[0];
  useLayoutEffect(() => {
    if (day) day[key] = value;
  }, [day, key, value]);
  return state;
}
export type StaffContext = {
  members: Member[];
  setMembers: React.Dispatch<React.SetStateAction<Member[]>>;
  viewer: Member;
};
