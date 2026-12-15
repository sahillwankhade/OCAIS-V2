import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import { words } from "../src/app/workspace";
import { solo, type Facility } from "./overview";

export type Doctor = Facility["doctors"][number];
export type Person = {
  mobile?: string;
  id: string;
  name: string;
  link: "verified" | "family" | "unlinked" | "pending" | "conflict";
};
export type Visit = {
  id: string;
  token: string;
  person: Person;
  doctor: string;
  assignment: string;
  channel?: "online" | "desk";
  grace?: number;
  creator?: string;
  checkedBy?: string;
  documented?: boolean;
  state:
    | "waiting"
    | "called"
    | "consulting"
    | "completed"
    | "held"
    | "missed"
    | "cancelled";
  arrived: boolean;
  arrivedAt?: number;
  hold?: number;
  holdHistory?: number[];
  holdReason?: "absence" | "request";
  returned?: number;
  returnHistory?: number[];
  recalls?: number;
  review?: boolean;
  called?: number;
  gracePaused?: number;
  callHistory?: number[];
  started?: number;
  elapsed?: number;
  method: "regular" | "cash" | "upi";
  upgrade?: boolean;
  own: boolean;
  checkedHere?: boolean;
  intent?: string;
  remitted?: boolean;
};
export const people: Person[] = [
  { id: "P101", name: "Mira S", link: "verified" },
  { id: "P102", name: "Ari S", link: "family" },
  { id: "P103", name: "Dev K", link: "unlinked" },
  { id: "P104", name: "Sam L", link: "pending" },
  { id: "P105", name: "Ria N", link: "conflict" },
];
export const tokenText = (value: number) => String(value).padStart(3, "0");
export const reference = (doctor: string, token: string) =>
  "WI-2026-1213-" + (doctor === "A" ? "" : doctor + "-") + token;
export const waiting = (v: Visit) => v.state === "waiting";
export const active = (v: Visit) =>
  v.state !== "completed" && v.state !== "cancelled";
export const linked = (p: Person) =>
  p.link === "verified" || p.link === "family";
export const eligible = (v: Visit) => waiting(v) && v.method === "regular";
export const fee = 2000;
export function seed(f: Facility) {
  const list: Visit[] = [];
  if (f.name === solo.name) return list;
  for (const [index, d] of f.doctors.entries()) {
    const next = Number(d.next);
    function add(
      number: number,
      state: Visit["state"],
      arrived: boolean,
      method: Visit["method"] = "regular",
    ) {
      const token = tokenText(number);
      const person: Person = {
        id: "P" + d.name.slice(-1) + token,
        name: "S. " + d.name.slice(-1) + token,
        link: method === "upi" ? "verified" : "unlinked",
      };
      list.push({
        id: reference(d.id, token),
        person,
        token,
        doctor: d.name,
        assignment: d.id,
        channel: method === "upi" ? "online" : "desk",
        creator: index === 0 && number >= next - 3 ? "R01" : undefined,
        state,
        started: state === "consulting" ? -d.minutes : undefined,
        called: state === "called" ? 0 : state === "missed" ? -6 : undefined,
        arrived,
        method,
        own: index === 0 && number >= next - 3,
        remitted: method === "cash" && number === next,
      });
    }
    for (let n = 0; n < d.waiting; n++)
      add(
        index === 0 && n === 1 && d.arrived > 1 ? next - 3 : next + n,
        !d.current && n === 0
          ? "called"
          : index === 0 && n === 1 && d.arrived > 1
            ? "missed"
            : "waiting",
        n < d.arrived,
        index === 0 && f.collector && n < 2
          ? "cash"
          : n === 2
            ? "upi"
            : "regular",
      );
    if (d.current) add(Number(d.current), "consulting", true, "upi");
    let end = next - (d.current ? 2 : 1);
    if (index === 0) {
      add(end--, "cancelled", false);
      if (d.arrived > 1) end--;
    }
    for (let n = 0; n < d.completed; n++)
      add(end - n, "completed", true, n === 0 ? "upi" : "regular");
  }
  return list;
}
export function useLabels() {
  const t = words(useAuthLanguage().language);
  const states = {
    waiting: t("Waiting", "प्रतीक्षा में", "प्रतीक्षेत"),
    called: t("Called", "बुलाया", "पुकारले"),
    consulting: t("In consultation", "परामर्श जारी", "तपासणी सुरू"),
    completed: t("Completed", "पूर्ण", "पूर्ण"),
    held: t("On Hold", "होल्ड पर", "होल्डवर"),
    missed: t("Missed", "बारी छूटी", "क्रम चुकला"),
    cancelled: t("Cancelled", "रद्द", "रद्द"),
  };
  const links = {
    verified: t("Verified association", "सत्यापित संबंध", "पडताळलेली जोडणी"),
    family: t("Authorized beneficiary", "अधिकृत लाभार्थी", "अधिकृत लाभार्थी"),
    unlinked: t("Unlinked", "लिंक नहीं है", "जोडलेले नाही"),
    pending: t("Verification pending", "सत्यापन लंबित", "पडताळणी बाकी"),
    conflict: t("Ownership conflict", "स्वामित्व विवाद", "मालकीचा वाद"),
  };
  const methods = {
    regular: t("Regular", "सामान्य", "सामान्य"),
    upi: "UPI",
    cash: t("Cash", "नकद", "रोख"),
  };
  const arrival = (v: Visit) =>
    v.state === "held" || (v.state === "cancelled" && v.hold !== undefined)
      ? v.state === "cancelled"
        ? t("No-show", "अनुपस्थित", "गैरहजर")
        : t("On hold", "होल्ड पर", "होल्डवर")
      : v.arrived
        ? t("Checked in", "उपस्थित", "हजर")
        : v.state === "cancelled"
          ? "—"
          : t("Arrival unrecorded", "आगमन दर्ज नहीं", "आगमन नोंदलेले नाही");
  return {
    t,
    states,
    links,
    methods,
    arrival,
    doctor: t("Doctor", "डॉक्टर", "डॉक्टर"),
    cabin: t("Cabin", "कक्ष", "कक्ष"),
    token: t("Token", "टोकन", "टोकन"),
    patient: t("Patient", "रोगी", "रुग्ण"),
    paid: t("Paid", "सशुल्क", "सशुल्क"),
    all: t("All", "सभी", "सर्व"),
    upgrade: t("Upgrade tracking", "ट्रैकिंग अपग्रेड", "ट्रॅकिंग सुधारणा"),
    offline: t("Offline · read only", "ऑफ़लाइन · केवल देखें", "ऑफलाइन · फक्त पाहा"),
    blocked: t(
      "Verification unavailable. Check the facility and reference.",
      "सत्यापन उपलब्ध नहीं। अस्पताल और संदर्भ जाँचें।",
      "पडताळणी उपलब्ध नाही. रुग्णालय व संदर्भ तपासा.",
    ),
  };
}
export function matches(v: Visit, q: string) {
  return [
    v.id,
    v.token,
    v.person.id,
    "CARD-" + v.person.id,
    "QR-" + v.id,
  ].includes(q.trim().toUpperCase());
}
