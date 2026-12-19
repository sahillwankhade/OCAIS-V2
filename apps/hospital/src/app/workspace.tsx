"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ReadingControls } from "../../../../packages/ui/src/reading";
import { Brand, Navigation } from "@ocaise/ui";
import { Icon, type SymbolName } from "@ocaise/ui/src/icons";
import {
  AuthLanguagePicker,
  useAuthLanguage,
  type AuthLanguage,
} from "@ocaise/apps-shared/auth-localization";
import { ReceptionDesk } from "./reception-desk";
import { HospitalAuthority } from "./hospital-authority";
import { NotificationOverview } from "@ocaise/apps-shared/notification-ui";
import { PaymentHistory } from "@ocaise/apps-shared/payment-ui";
import { ConsultationDesk } from "./consultation-desk";
import { ReportingDashboard } from "@ocaise/apps-shared/report-ui";

const headings = {
  admin: "Hospital administration",
  receptionist: "Reception dashboard",
  doctor: "Doctor dashboard",
};
export type Role = keyof typeof headings;
export const words =
  (language: AuthLanguage) => (en: string, hi: string, mr: string) =>
    ({ en, hi, mr })[language];

const destinations = {
  overview: ["home", "Overview", "अवलोकन", "आढावा"],
  operations: ["pulse", "Operations", "संचालन", "कामकाज"],
  staff: ["family", "Staff management", "कर्मचारी प्रबंधन", "कर्मचारी व्यवस्थापन"],
  departments: ["hospital", "Departments", "विभाग", "विभाग"],
  capacity: [
    "calendar",
    "Schedules & capacity",
    "समय और क्षमता",
    "वेळापत्रक व क्षमता",
  ],
  attendance: ["clock", "Attendance & leave", "उपस्थिति और छुट्टी", "हजेरी व रजा"],
  devices: ["card", "Cabins & devices", "कक्ष और उपकरण", "कक्ष व उपकरणे"],
  reports: ["receipt", "Operational reports", "संचालन रिपोर्ट", "कामकाज अहवाल"],
  linkage: ["ticket", "Walk-in linkage", "वॉक-इन लिंक", "प्रत्यक्ष भेट जोडणी"],
  settings: ["settings", "Settings", "सेटिंग्स", "सेटिंग्ज"],
  booking: ["ticket", "New booking", "नई बुकिंग", "नवीन नोंदणी"],
  lookup: ["search", "Patient lookup", "रोगी खोजें", "रुग्ण शोधा"],
  queue: ["pulse", "Queue management", "कतार प्रबंधन", "रांग व्यवस्थापन"],
  visits: ["calendar", "Today’s visits", "आज की मुलाकातें", "आजच्या भेटी"],
  slips: ["receipt", "Slips & receipts", "पर्ची और रसीद", "चिठ्ठ्या व पावत्या"],
  collections: ["card", "My collections", "मेरा संग्रह", "माझी वसुली"],
  activity: ["clock", "My activity", "मेरे कार्य", "माझे काम"],
  assigned: ["pulse", "My queue", "मेरी कतार", "माझी रांग"],
  consultation: ["doctor", "Consultation", "परामर्श", "तपासणी"],
  schedule: ["clock", "My schedule", "मेरा समय", "माझे वेळापत्रक"],
  followups: ["heart", "Follow-ups", "अगली मुलाकातें", "पुढील भेटी"],
  personal: ["receipt", "My reports", "मेरी रिपोर्ट", "माझे अहवाल"],
  profile: ["user", "My profile", "मेरी प्रोफ़ाइल", "माझी माहिती"],
} as const satisfies Record<
  string,
  readonly [SymbolName, string, string, string]
>;
type Destination = keyof typeof destinations;
const routes: Record<Role, Destination[]> = {
  admin: [
    "operations",
    "staff",
    "departments",
    "capacity",
    "attendance",
    "devices",
    "reports",
    "linkage",
    "settings",
  ],
  receptionist: ["booking", "lookup", "queue", "visits", "slips", "activity"],
  doctor: [
    "assigned",
    "consultation",
    "visits",
    "schedule",
    "followups",
    "personal",
    "profile",
  ],
};

export function StaffHeader({ children }: { children?: ReactNode }) {
  const { language } = useAuthLanguage();
  return (
    <header className="staff-head">
      <Brand />
      <div className="row">
        <AuthLanguagePicker />
        <ReadingControls locale={language} />
        {children}
      </div>
    </header>
  );
}

export function Workspace({
  role,
  hospital,
  controls,
  children,
  showCollections = false,
  authority = false,
  hospitalId,
}: {
  role: Role;
  hospital: string;
  controls: ReactNode;
  children?: ReactNode | ((page: string) => ReactNode);
  showCollections?: boolean;
  authority?: boolean;
  hospitalId?: string;
}) {
  const { language, t } = useAuthLanguage(),
    say = words(language);
  const [hash, setHash] = useState("");
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLButtonElement>(null),
    title = useRef<HTMLHeadingElement>(null);
  const pages: Destination[] = ["overview", ...routes[role]];
  if (role === "receptionist" && showCollections) pages.push("collections");
  const items = pages.map((key) => {
    const [icon, en, hi, mr] = destinations[key];
    return {
      href: "#" + key,
      label: say(en, hi, mr),
      icon: <Icon name={icon} size={18} />,
    };
  });
  const arrival =
    role === "receptionist" &&
    hash === "#arrival" &&
    (authority || typeof children === "function");
  const current =
    items.find((i) => i.href === (arrival ? "#visits" : hash)) ?? items[0];
  const pageKey = arrival ? "arrival" : current.href.slice(1);
  const overview = current === items[0];
  useEffect(() => {
    const change = () => {
      setHash(location.hash);
      setOpen(false);
    };
    change();
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    if (hash) title.current?.focus();
  }, [hash]);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        menu.current?.focus();
      }
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [open]);

  return (
    <div className="staff-layout">
      <aside>
        <div className="staff-context">
          <div>
            <strong>
              <Icon name="hospital" size={18} />
              {hospital}
            </strong>
            <span>
              {t(
                {
                  admin: "Hospital administrator",
                  receptionist: "Receptionist",
                  doctor: "Doctor",
                }[role],
              )}
            </span>
          </div>
          <button
            type="button"
            className="menu"
            ref={menu}
            aria-controls="destinations"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? "close" : "menu"} size={18} />
            {say("Menu", "मेनू", "मेनू")}
          </button>
        </div>
        <div
          id="destinations"
          data-open={open}
          onClick={(e) => {
            if (e.target instanceof Element && e.target.closest("a")) {
              setOpen(false);
              title.current?.focus();
            }
          }}
        >
          <Navigation
            label={t(headings[role])}
            items={items}
            current={current.href}
          />
        </div>
      </aside>
      <main className="staff-main stack">
        {controls}
        <h1 tabIndex={-1} ref={title}>
          {arrival
            ? say("Check in patient", "उपस्थिति दर्ज करें", "हजेरी नोंदवा")
            : overview
              ? t(headings[role])
              : current.label}
        </h1>
        {authority ? (
          hospitalId && (role === "doctor" && (pageKey === "assigned" || pageKey === "consultation")
            || role === "receptionist" && pageKey === "queue" || role === "admin" && pageKey === "operations")
            ? <ConsultationDesk role={role} hospitalId={hospitalId} />
            : role === "receptionist" || (role === "admin" && pageKey === "linkage")
              ? <ReceptionDesk role={role} page={pageKey} />
              : <><HospitalAuthority role={role} page={pageKey} />{role === "admin" && pageKey === "reports" && <><ReportingDashboard /><PaymentHistory /><NotificationOverview /></>}{role === "doctor" && pageKey === "personal" && <ReportingDashboard finance={false} />}</>
        ) : typeof children === "function" ? (
          children(pageKey)
        ) : overview && children ? (
          children
        ) : (
          <div className="panel stack">
            <h2>
              {overview
                ? say(
                    "Operational data unavailable",
                    "संचालन डेटा उपलब्ध नहीं है",
                    "कामकाजाची माहिती उपलब्ध नाही",
                  )
                : say(
                    "Planned workspace",
                    "प्रस्तावित कार्यक्षेत्र",
                    "नियोजित कार्यक्षेत्र",
                  )}
            </h2>
            <p>
              {say(
                "This workflow is not connected yet. No action is available here.",
                "यह सुविधा अभी जुड़ी नहीं है। यहाँ कोई कार्रवाई उपलब्ध नहीं है।",
                "ही सुविधा अद्याप जोडलेली नाही. येथे कोणतीही कृती उपलब्ध नाही.",
              )}
            </p>
            {!overview && (
              <a className="action secondary" href="#overview">
                {items[0].label}
              </a>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
