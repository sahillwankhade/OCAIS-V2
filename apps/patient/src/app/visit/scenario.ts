import { admission, waitingRange } from "@ocaise/apps-shared/admission";
import type { VisitCopy } from "./copy";

export const cases = {
  available: ["Queue open", "कतार खुली", "रांग खुली"],
  full: ["Queue full", "कतार भरी", "रांग भरली"],
  protected: ["Walk-in places only", "केवल प्रत्यक्ष पंजीकरण", "फक्त प्रत्यक्ष नोंदणी"],
  cutoff: ["Cutoff reached", "बुकिंग समय समाप्त", "नोंदणी वेळ संपली"],
  closed: ["Booking closed", "बुकिंग बंद", "नोंदणी बंद"],
  stopped: [
    "Doctor stopped bookings",
    "डॉक्टर ने बुकिंग रोकी",
    "डॉक्टरांनी नोंदणी थांबवली",
  ],
  absence: ["Doctor absent", "डॉक्टर अनुपस्थित", "डॉक्टर गैरहजर"],
  leave: ["Doctor on leave", "डॉक्टर छुट्टी पर", "डॉक्टर रजेवर"],
  timed: ["Timed break · 10 min", "विराम · 10 मिनट", "विश्रांती · 10 मिनिटे"],
  indefinite: [
    "Break · return unknown",
    "विराम · वापसी अनिश्चित",
    "विश्रांती · परतण्याची वेळ अनिश्चित",
  ],
  hospitalBreak: [
    "Hospital-wide break",
    "पूरे अस्पताल में विराम",
    "संपूर्ण रुग्णालयात विश्रांती",
  ],
  hospital: ["Hospital closed", "अस्पताल बंद", "रुग्णालय बंद"],
  stale: ["Stale data", "पुरानी जानकारी", "जुनी माहिती"],
  offline: ["Offline", "ऑफ़लाइन", "ऑफलाइन"],
} as const;
export type Scenario = keyof typeof cases;
export function scenario(value: string | null): Scenario {
  return value && Object.hasOwn(cases, value)
    ? (value as Scenario)
    : "available";
}
export function availability(c: VisitCopy, state: Scenario) {
  const demand = state === "full" ? 30 : state === "protected" ? 21 : 17;
  const restriction = ["available", "full", "protected"].includes(state)
    ? "open"
    : state;
  const policy = admission(
    30,
    30,
    demand,
    state === "protected" ? 21 : 5,
    restriction,
  );
  const range = waitingRange(3, 5, 0, state === "timed" ? 10 : 0)!;
  return {
    label: c.t(cases[state][0], cases[state][1], cases[state][2]),
    canBook: policy.onlineBooking === "open",
    wait: range.join("–") + " " + c.minutes,
  };
}
