"use client";

import { useEffect, useRef, useState } from "react";
import { ActionLink, Brand, Dialog, copy } from "@ocaise/ui";
import { common, localize } from "./copy";
import { Icon } from "./icons";
import { Language, PreferenceControls, usePatient } from "./preferences";
import { QueueTicket } from "./ticket";
import { Guide } from "./guide";
import "./landing.css";

const sections = ["discover", "guide", "fees", "faq"];
const booking = "/login?intent=find";

function PublicHeader() {
  const {
    prefs: { locale },
  } = usePatient();
  const c = common(locale);
  const t = localize(locale);
  const header = useRef<HTMLElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const [active, setActive] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const labels = [
    c.find,
    t("How it works", "कैसे काम करता है", "कसे काम करते"),
    t("Fees", "शुल्क", "शुल्क"),
    t("FAQs", "आम सवाल", "नेहमीचे प्रश्न"),
  ];

  useEffect(() => {
    const bar = header.current!;
    const anchors = sections.map((id) => document.getElementById(id)!);
    function position() {
      setScrolled(window.scrollY > 4);
      const edge = Math.min(window.innerHeight * 0.4, bar.offsetHeight + 118);
      const item = anchors.find(
        (a) =>
          a.getBoundingClientRect().top <= edge &&
          a.getBoundingClientRect().bottom > edge,
      );
      setActive(item?.id ?? "");
    }
    const resize = new ResizeObserver(() => {
      document.documentElement.style.setProperty(
        "--patient-header",
        (getComputedStyle(bar).position === "sticky"
          ? bar.offsetHeight + 8
          : 8) + "px",
      );
      position();
    });
    resize.observe(bar);
    position();
    window.addEventListener("scroll", position, { passive: true });
    return () => {
      resize.disconnect();
      document.documentElement.style.removeProperty("--patient-header");
      window.removeEventListener("scroll", position);
    };
  }, []);

  const links = sections.map((id, i) => (
    <a
      key={id}
      aria-current={active === id ? "location" : undefined}
      href={"#" + id}
    >
      {labels[i]}
    </a>
  ));
  const actions = (
    <>
      <a className="signin" href="/login">
        {c.signIn}
      </a>
      <ActionLink href={booking}>{c.book}</ActionLink>
    </>
  );

  return (
    <header ref={header} className="public-header" data-scrolled={scrolled}>
      <a href="/" className="wordmark">
        <Brand />
      </a>
      <nav className="large-nav" aria-label={c.nav}>
        {links}
      </nav>
      <Language />
      <div className="large-actions">{actions}</div>
      <details
        ref={menu}
        className="mobile-menu"
        onKeyDown={(e) => {
          if (e.key === "Escape" && menu.current?.open) {
            menu.current.open = false;
            menu.current.querySelector("summary")?.focus();
          }
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget))
            e.currentTarget.open = false;
        }}
      >
        <summary aria-label={t("Menu", "मेन्यू", "मेनू")}>
          <Icon name="menu" />
          <Icon name="close" />
        </summary>
        <nav
          aria-label={c.nav}
          onClick={(e) => {
            const link = (e.target as Element).closest("a");
            if (link && menu.current) {
              menu.current.open = false;
              if (link.hash)
                document
                  .getElementById(link.hash.slice(1))
                  ?.focus({ preventScroll: true });
            }
          }}
        >
          {links}
          {actions}
        </nav>
      </details>
    </header>
  );
}

export default function PatientHomePage() {
  const {
    prefs: { locale, low, senior, scale },
    offline,
  } = usePatient();
  const c = common(locale);
  const t = localize(locale);
  const ui = copy(locale);
  return (
    <div className="landing" data-large={senior || scale > 100}>
      <a className="skip-to" href="#content">
        {c.skip}
      </a>
      <PublicHeader />
      {offline && (
        <div className="offline" role="status">
          {c.offline}
        </div>
      )}
      <main id="content" tabIndex={-1}>
        <div className="hero">
          <div className="hero-copy">
            <h1>
              {t("Book a visit.", "अपॉइंटमेंट लें।", "भेट बुक करा.")}{" "}
              <em>
                {t("Follow your turn.", "अपनी बारी जानें।", "तुमचा क्रम पाहा.")}
              </em>
            </h1>
            <p>
              {t(
                "Find a doctor, book a same-day appointment and follow the queue from your phone.",
                "डॉक्टर खोजें, आज की अपॉइंटमेंट बुक करें और अपने फ़ोन पर कतार की स्थिति देखें।",
                "डॉक्टर शोधा, आजची भेट बुक करा आणि तुमच्या फोनवर रांगेची स्थिती पाहा.",
              )}
            </p>
            <div className="hero-actions">
              <ActionLink href={booking}>
                {c.book}
                <Icon name="arrow" size={20} />
              </ActionLink>
              <a href="#guide">
                {t("How it works", "कैसे काम करता है", "कसे काम करते")}
                <Icon name="down" size={18} />
              </a>
            </div>
            <div className="access">
              <Icon name="access" size={20} />
              <Dialog
                trigger={
                  senior || low
                    ? [senior ? ui.senior : "", low ? ui.low : ""]
                        .filter(Boolean)
                        .join(" · ")
                    : ui.senior
                }
                title={ui.settings}
                close={ui.close}
              >
                {() => <PreferenceControls />}
              </Dialog>
            </div>
          </div>
          <QueueTicket />
        </div>
        <section id="discover" tabIndex={-1}>
          <h2>{c.find}</h2>
          {(["hospital", "doctor"] as const).map((type, i) => (
            <a href={"/login?intent=" + type + "s"} key={type}>
              <Icon name={type} size={30} />
              <span>
                {i
                  ? t("Find a doctor", "डॉक्टर खोजें", "डॉक्टर शोधा")
                  : t("Find a hospital", "अस्पताल खोजें", "रुग्णालय शोधा")}
              </span>
              <Icon name="arrow" />
            </a>
          ))}
        </section>
        <Guide />
      </main>
      <footer className="bar">
        <a className="wordmark" href="/">
          <Brand />
        </a>
        <div className="row">
          <a href="#support">{c.support}</a>
          <a href="#privacy">{c.privacy}</a>
          <a href="#fees">{c.terms}</a>
        </div>
      </footer>
    </div>
  );
}
