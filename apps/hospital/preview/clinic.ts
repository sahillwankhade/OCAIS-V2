import { createContext, useContext, useLayoutEffect, useState } from "react";
import { defaults, type Member } from "./configuration";
import type { Facility } from "./overview";
import { seed, type Visit, type Person } from "./visits";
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
  hospitalPause: Pause | undefined;
  hospitalStopped: boolean;
  breakMinutes: number;
  scenario: string;
  approved: boolean;
  leave: string;
  periodLeave: string;
  visits: Visit[];
  settings: typeof defaults;
  chart: Chart;
  now: number;
  attempt: number;
  checkout: {
    actor: string;
    assignment: string;
    person: Person;
    target: string;
    deadline: number;
    response: string;
  };
};
function history(visits: Visit[]) {
  let end = visits.find((v) => v.state === "consulting")?.started ?? 0;
  return visits.map((v) => {
    if (v.state !== "completed") return v;
    const elapsed = 4 + (Number(v.token) % 3);
    end -= elapsed;
    return { ...v, started: end, elapsed };
  });
}
function initialChart(visits: Visit[]) {
  const chart: Chart = {};
  visits
    .filter((v) => v.state === "completed")
    .forEach((v, i) => {
      chart[v.id] = {
        text: "Sample visit reviewed.",
        final: true,
        ...(i === 0
          ? { date: "2026-12-20", reminder: true }
          : i === 1
            ? { date: "2026-12-13", done: true }
            : {}),
      };
    });
  return chart;
}

export type Work = Partial<ClinicDay> & { scenario: string; approved: boolean };
export type Snapshot = Partial<ClinicDay> &
  Pick<ClinicDay, "settings" | "now" | "visits"> & {
    members: Member[];
    facility: Facility;
    work: Record<string, Work>;
    revision: number;
    closed: boolean;
  };
export const Clinic = createContext<Snapshot>(null!);
export function newDay(
  facility: Facility,
  members: Member[],
  setup = false,
): Snapshot {
  const visits = setup ? [] : seed(facility);
  const work: Record<string, Work> = {};
  const records = facility.doctors.flatMap((d) => {
    const list = history(visits.filter((v) => v.assignment === d.id));
    work[d.id] = {
      scenario: "open",
      approved: !d.paused,
      chart: initialChart(list),
    };
    return list;
  });
  return {
    facility,
    members,
    work,
    visits: records,
    settings: defaults,
    now: 0,
    revision: 0,
    closed: false,
  };
}
export function useClinicRecord<K extends keyof ClinicDay>(
  key: K,
  initial: () => ClinicDay[K],
  scope?: Partial<ClinicDay>,
) {
  const session = useContext(Clinic);
  const day: Partial<ClinicDay> = scope ?? session;
  const state = useState<ClinicDay[K]>(() => day?.[key] ?? initial());
  const value = state[0];
  useLayoutEffect(() => {
    if (day[key] !== value) {
      day[key] = value;
      session.revision++;
    }
  }, [day, key, value, session]);
  return state;
}
export type StaffContext = {
  members: Member[];
  setMembers: React.Dispatch<React.SetStateAction<Member[]>>;
  viewer: Member;
};
