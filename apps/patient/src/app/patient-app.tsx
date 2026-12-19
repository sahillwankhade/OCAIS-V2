"use client";

import { SmartWaitingRoom } from "./smart-waiting-room";
import { useEffect, useRef, useState } from "react";
import { ActionLink, Brand, Navigation, copy } from "@ocaise/ui";
import { PatientMfaSettings } from "@ocaise/apps-shared/security-settings";
import { SignOut } from "@ocaise/apps-shared/sign-out";
import { Language, PreferenceControls, usePatient } from "./preferences";
import { common, localize } from "./copy";
import { WalkInLink } from "./walk-in-link";
import { Icon, type SymbolName } from "./icons";
import { Specialties } from "./visit/directory";
import { Visit } from "./visit";
import { visitCopy } from "./visit/copy";
import { VisitLinkage } from "./visit-linkage";
import { PaymentHistory } from "@ocaise/apps-shared/payment-ui";
import { BookingScreen } from "./booking-screen";
import { PatientAuthority, useSignedPreferences } from "./patient-authority";
import { NotificationInbox } from "@ocaise/apps-shared/notification-ui";
import { RecordsPages, recordTitles } from "./records";
import "./patient-app.css";
import "./records/records.css";
import "./visit/visit.css";

const primary = ["home", "find", "live", "appointments", "profile"] as const;
const symbols: SymbolName[] = ["home", "search", "pulse", "calendar", "user"];
const discovery = [
  "find",
  "all",
  "doctor",
  "doctors",
  "hospital",
  "hospitals",
  "book",
  "checkout",
  "confirmation",
];
const tracking = ["live", "cancel"];
const previous = [
  "appointments",
  "payments",
  "receipt",
  "reminders",
  "link-walk-in",
];

function Links({ items }: { items: [string, SymbolName, string, string?][] }) {
  return (
    <div className="patient-links">
      {items.map(([key, icon, title, hint]) => (
        <a key={key} href={"#" + key}>
          <Icon name={icon} />
          <span>
            {title}
            {hint && <small>{hint}</small>}
          </span>
          <Icon name="chevron" size={18} />
        </a>
      ))}
    </div>
  );
}

function Home({ preview }: { preview: boolean }) {
  const {
    prefs: { locale, senior },
    offline,
  } = usePatient();
  const c = common(locale);
  const v = visitCopy(locale);
  const titles = recordTitles(locale);
  const t = localize(locale);
  return (
    <div className="workspace-home">
      <h1>{t("Patient dashboard", "रोगी डैशबोर्ड", "रुग्ण डॅशबोर्ड")}</h1>
      {preview && (
        <div className="today-visit">
          <div className="visit-place">
            <h2>
              <Icon name="calendar" size={16} />
              {v.date} · {v.waiting}
            </h2>
            <strong>
              {v.doctor} · {v.specialty}
            </strong>
            <span>
              {v.hospital} · {v.cabin}
            </span>
            <span>
              <Icon name="clock" size={15} />
              {t("Earlier estimate", "पिछला अनुमान", "आधीचा अंदाज")} ·{" "}
              {v.estimateWait}
            </span>
          </div>
          <div className="visit-token">
            {c.ticket}
            <b>046</b>
          </div>
          <div className="visit-next">
            <div>
              <strong>
                {t("Last called", "अंतिम बुलावा", "शेवटचा पुकारा")} 042
              </strong>
              <span>{v.lastUpdate} IST</span>
            </div>
            <p>
              {offline ? (
                t(
                  "Offline. Check with reception.",
                  "ऑफ़लाइन। रिसेप्शन से पूछें।",
                  "ऑफलाइन. स्वागत कक्षात विचारा.",
                )
              ) : (
                <>
                  <strong>{v.updatesPaused}.</strong>{" "}
                  {t(
                    "Check with reception.",
                    "ताज़ा जानकारी के लिए रिसेप्शन से पूछें।",
                    "सध्याचा क्रम स्वागत कक्षात विचारा.",
                  )}
                </>
              )}
            </p>
            <ActionLink kind="secondary" href="#live">
              {v.track}
              <Icon name="arrow" size={18} />
            </ActionLink>
          </div>
        </div>
      )}
      <div className="row">
        <ActionLink href="#find">
          <Icon name="search" />
          {c.find}
        </ActionLink>
        <ActionLink kind="quiet" href="#card">
          <Icon name="card" />
          {titles.card}
        </ActionLink>
      </div>
      {preview &&
        (senior ? (
          <details>
            <summary>
              {t("Browse specialties", "विशेषताएँ देखें", "विशेषज्ञ सेवा पाहा")}
            </summary>
            <Specialties c={v} />
          </details>
        ) : (
          <Specialties c={v} />
        ))}
      <Links
        items={[
          [
            "hospitals",
            "hospital",
            t("Hospitals and clinics", "अस्पताल और क्लिनिक", "रुग्णालये आणि दवाखाने"),
          ],
          [
            "appointments",
            "calendar",
            t("Upcoming visits", "आगामी मुलाकातें", "आगामी भेटी"),
          ],
          [
            "favourites",
            "heart",
            titles.favourites,
            preview ? v.doctor + " · " + v.hospital : undefined,
          ],
          ["reminders", "clock", titles.reminders],
          [
            "link-walk-in",
            "receipt",
            titles.linkWalkIn,
            t(
              "Use a receipt from hospital reception",
              "अस्पताल रिसेप्शन की रसीद का उपयोग करें",
              "रुग्णालयाच्या स्वागत कक्षातील पावती वापरा",
            ),
          ],
          ["notifications", "bell", titles.notifications],
        ]}
      />
    </div>
  );
}

function Profile({ preview }: { preview: boolean }) {
  const {
    prefs: { locale },
  } = usePatient();
  const t = localize(locale);
  const c = common(locale);
  const r = recordTitles(locale);
  const links = (
    <Links
        items={[
          ["card", "card", r.card],
          ["family", "family", r.family],
          ["favourites", "heart", r.favourites],
          ["payments", "receipt", r.payments],
          ["notifications", "bell", r.notifications],
          [
            "preferences",
            "settings",
            copy(locale).settings,
            copy(locale).senior + " · " + copy(locale).low,
          ],
          ["security", "shield", securityTitle(locale)],
          ["support", "help", c.support],
        ]}
      />
  );
  if (!preview) return <PatientAuthority page="profile" search="" links={links} />;
  return (
    <div className="profile-view">
      <h1>{c.profile}</h1>
      <div className="profile-summary">
        <Icon name="user" size={30} />
        <div>
          <strong>
            {preview
              ? t("Sample patient", "नमूना रोगी", "नमुना रुग्ण")
              : t("Patient account", "रोगी खाता", "रुग्ण खाते")}
          </strong>
          <p>
            {t(
              "Profile editing is unavailable. Ask reception for help with existing records.",
              "प्रोफ़ाइल संपादन उपलब्ध नहीं है। मौजूदा रिकॉर्ड के लिए रिसेप्शन से मदद लें।",
              "प्रोफाइल बदलता येत नाही. आधीच्या नोंदींसाठी स्वागत कक्षात मदत मागा.",
            )}
          </p>
        </div>
      </div>
      {links}
    </div>
  );
}

function securityTitle(locale: "en" | "hi" | "mr") {
  return localize(locale)(
    "Security and privacy",
    "सुरक्षा और गोपनीयता",
    "सुरक्षा आणि गोपनीयता",
  );
}

function Screen({
  page,
  search,
  preview,
}: {
  page: string;
  search: string;
  preview: boolean;
}) {
  const {
    prefs: { locale },
    offline,
  } = usePatient();
  const t = localize(locale);
  const c = common(locale);
  const r = recordTitles(locale);
  const back = (
    <a className="account-back" href="#profile">
      <Icon name="back" size={18} />
      {c.profile}
    </a>
  );
  if (page === "home") return <Home preview={preview} />;
  if (page === "profile") return <Profile preview={preview} />;
  if (page === "preferences")
    return (
      <div className="stack">
        {back}
        <h1>{copy(locale).settings}</h1>
        <PreferenceControls />
        {!preview && <PatientAuthority page="preferences" search="" />}
      </div>
    );
  if (page === "security")
    return (
      <div className="stack">
        {back}
        <h1>{securityTitle(locale)}</h1>
        <p>
          {t(
            "Never share a sign-in code. Sign out on shared devices. Permission to book for someone does not grant access to their medical information.",
            "साइन इन कोड किसी को न दें। साझा डिवाइस पर साइन आउट करें। बुकिंग की अनुमति से किसी की चिकित्सा जानकारी का अधिकार नहीं मिलता।",
            "साइन इन कोड कोणालाही देऊ नका. सामायिक डिव्हाइसवर साइन आउट करा. बुकिंगची परवानगी म्हणजे वैद्यकीय माहिती पाहण्याची परवानगी नाही.",
          )}
        </p>
        <a className="account-back" href="/#privacy">
          {c.privacy}
          <Icon name="arrow" size={18} />
        </a>
        {preview && (
          <p>
            {t(
              "Sign in to manage your authenticator.",
              "प्रमाणक सेट करने के लिए साइन इन करें।",
              "प्रमाणकासाठी साइन इन करा.",
            )}
          </p>
        )}
      </div>
    );
  if (page === "link-walk-in") return preview ? <WalkInLink locale={locale} /> : <VisitLinkage />;
  if (!preview && page === "payments") return <div className="stack">{back}<h1>{r.payments}</h1><a href="#appointments">{c.appointments}</a><PaymentHistory /></div>;
  if (!preview && page === "notifications") return <NotificationInbox />;
  if (!preview && page === "live") return <SmartWaitingRoom />;
  if (!preview && ["book", "checkout", "confirmation", "appointments"].includes(page))
    return <BookingScreen key={page + "?" + search} page={page} search={search} />;
  if (!preview && ["find", "all", "doctors", "hospitals", "doctor", "hospital", "family", "favourites", "card"].includes(page))
    return <PatientAuthority key={page} page={page} search={search} />;
  if (!preview && page !== "support") {
    const { doctors, hospitals } = visitCopy(locale);
    const titles = { ...r, find: c.find, live: c.live, doctors, hospitals };
    const title = Object.hasOwn(titles, page)
      ? titles[page as keyof typeof titles]
      : c.find;
    return (
      <div className="stack">
        <h1>{title}</h1>
        <p role="status">
          {t(
            "This service is not available yet. For an appointment or queue update, ask at hospital reception.",
            "यह सेवा अभी उपलब्ध नहीं है। अपॉइंटमेंट या कतार के लिए अस्पताल के रिसेप्शन से पूछें।",
            "ही सेवा अद्याप उपलब्ध नाही. भेट किंवा रांगेच्या माहितीसाठी रुग्णालयाच्या स्वागत कक्षात विचारा.",
          )}
        </p>
        <div>
          <ActionLink kind="secondary" href="#support">
            {c.support}
          </ActionLink>
        </div>
      </div>
    );
  }
  if (Object.hasOwn(r, page))
    return <RecordsPages page={page} locale={locale} preview={preview} />;
  return (
    <Visit search={search} page={page} offline={offline} locale={locale} />
  );
}

export function PatientApp({ preview }: { preview: boolean }) {
  useSignedPreferences(!preview);
  const {
    prefs: { locale, scale, senior, low },
    offline,
  } = usePatient();
  const c = common(locale);
  const t = localize(locale);
  const records = recordTitles(locale);
  const [route, setRoute] = useState("home");
  const [page, search = ""] = route.split("?");
  const main = useRef<HTMLElement>(null);
  const nav = useRef<HTMLDivElement>(null);
  const current = discovery.includes(page)
    ? "find"
    : tracking.includes(page)
      ? "live"
      : previous.includes(page)
        ? "appointments"
        : page === "home"
          ? "home"
          : "profile";
  useEffect(() => {
    const sync = () => {
      const hash = window.location.hash.slice(1);
      const allowed = [
        ...discovery,
        ...tracking,
        "profile",
        "preferences",
        "security",
        "link-walk-in",
        ...Object.keys(recordTitles("en")),
      ];
      setRoute(allowed.includes(hash.split("?")[0]) ? hash : "home");
    };
    sync();
    window.addEventListener("hashchange", sync);
    const bar = nav.current!;
    const resize = new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        "--patient-footer",
        (getComputedStyle(bar).position === "fixed"
          ? bar.offsetHeight + 16
          : 12) + "px",
      );
    });
    resize.observe(bar);
    return () => {
      resize.disconnect();
      document.documentElement.style.removeProperty("--patient-footer");
      window.removeEventListener("hashchange", sync);
    };
  }, []);
  useEffect(() => {
    if (
      !window.location.hash &&
      page === "home" &&
      document.activeElement === document.body
    )
      return;
    const title = main.current?.querySelector("h1");
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
      window.scrollTo(0, 0);
      if (title.getBoundingClientRect().bottom > window.innerHeight * 0.72)
        main.current?.scrollIntoView({ block: "start" });
    }
  }, [route]);
  return (
    <div className="workspace" data-enlarged={senior || scale > 100}>
      <a
        className="skip-to"
        href="#patient-main"
        onClick={(e) => {
          e.preventDefault();
          main.current?.focus();
        }}
      >
        {c.skip}
      </a>
      <header className="app-bar" data-demo={preview}>
        <a href="/" className="wordmark">
          <Brand />
        </a>
        <div className="row">
          <Language />
          <a
            className="alert-link"
            aria-label={records.notifications}
            href="#notifications"
          >
            <Icon name="bell" />
          </a>
          {preview ? <a href="/login">{c.signIn}</a> : <SignOut />}
        </div>
      </header>
      <div className="work-area">
        <div ref={nav} className="app-nav">
          <Navigation
            label={c.nav}
            items={primary.map((key, i) => ({
              href: "#" + key,
              label: key === "appointments" ? t("Visits", "भेंट", "भेटी") : c[key],
              icon: senior ? undefined : <Icon name={symbols[i]} />,
            }))}
            current={"#" + current}
          />
        </div>
        <main data-page={page} ref={main} tabIndex={-1} id="patient-main">
          {preview && (
            <p className="demo-label">
              <Icon name="ticket" size={19} />
              {t(
                "Sample data only. No bookings or payments.",
                "केवल नमूना डेटा। बुकिंग या भुगतान नहीं होगा।",
                "फक्त नमुना माहिती. बुकिंग किंवा पेमेंट होणार नाही.",
              )}
            </p>
          )}
          {senior && (
            <a className="low-link" href="#preferences">
              {copy(locale).senior}
            </a>
          )}
          {low && (
            <a className="low-link" href="#preferences">
              {copy(locale).low}
            </a>
          )}
          {offline && page !== "live" && (
            <p role="status" className="offline">
              {c.offline}
            </p>
          )}
          <Screen search={search} page={page} preview={preview} />
          {!preview && (page === "home" || page === "security") && (
            <PatientMfaSettings />
          )}
        </main>
      </div>
    </div>
  );
}
