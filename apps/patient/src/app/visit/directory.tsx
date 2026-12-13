import { ActionLink, Button, Feedback, type Locale } from "@ocaise/ui";
import { Icon } from "../icons";
import type { VisitCopy } from "./copy";

function Entry({ doctor, c }: { doctor: boolean; c: VisitCopy }) {
  return (
    <a className="visit-result" href={doctor ? "#doctor" : "#hospital"}>
      <Icon name={doctor ? "doctor" : "hospital"} size={28} />
      <span>
        <strong>{doctor ? c.doctor : c.hospital}</strong>
        <small>{doctor ? `${c.specialty} · ${c.hospital}` : c.district}</small>
      </span>
      <Icon name="chevron" />
    </a>
  );
}

export function Directory({
  c,
  locale,
  page,
  query,
  setQuery,
}: {
  c: VisitCopy;
  locale: Locale;
  page: "find" | "doctors" | "hospitals";
  query: string;
  setQuery: (query: string) => void;
}) {
  const { ui, t } = c;
  const match = (value: string) =>
    value.toLowerCase().includes(query.trim().toLowerCase());
  const common = [
    c.specialty,
    c.district,
    c.hospital,
    "General medicine",
    "Sample district",
    "Hospital A",
  ];
  const doctor =
    page !== "hospitals" && [...common, c.doctor, "Dr A"].some(match);
  const hospital = page !== "doctors" && common.some(match);
  const label = t(
    "Name, specialty or location",
    "नाम, विशेषज्ञता या जगह",
    "नाव, विशेषता किंवा ठिकाण",
  );
  return (
    <>
      <h1>{c[page]}</h1>
      <div role="search" className="visit-search">
        <label htmlFor="visit-search">{label}</label>
        <div>
          <Icon name="search" />
          <input
            id="visit-search"
            type="search"
            value={query}
            autoComplete="off"
            maxLength={100}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </div>
      </div>
      <div className="visit-tabs">
        <a href="#find" aria-current={page === "find" ? "page" : undefined}>
          {ui.all}
        </a>
        <a
          href="#hospitals"
          aria-current={page === "hospitals" ? "page" : undefined}
        >
          {c.hospitals}
        </a>
        <a
          href="#doctors"
          aria-current={page === "doctors" ? "page" : undefined}
        >
          {c.doctors}
        </a>
      </div>
      {doctor || hospital ? (
        <div className="visit-list" aria-live="polite" aria-atomic="true">
          {hospital && <Entry doctor={false} c={c} />}
          {doctor && <Entry doctor c={c} />}
        </div>
      ) : (
        <div className="stack">
          <Feedback state="empty" locale={locale} />
          <div>
            <Button
              kind="secondary"
              onClick={() => {
                setQuery("");
                document.getElementById("visit-search")?.focus();
              }}
            >
              {ui.clear}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}

export function Profile({ c, doctor }: { c: VisitCopy; doctor: boolean }) {
  const { t } = c;
  return (
    <>
      <h1>{doctor ? c.doctor : c.hospital}</h1>
      <div className="visit-intro">
        <strong>{c.specialty}</strong>
        <span>
          <Icon name="pin" />
          {doctor ? `${c.hospital} · ` : ""}
          {c.district}
        </span>
      </div>
      {doctor ? (
        <>
          <dl className="visit-facts">
            <div>
              <dt>
                {t(
                  "Consultation languages",
                  "परामर्श की भाषाएँ",
                  "तपासणीच्या भाषा",
                )}
              </dt>
              <dd>{t("Hindi, Marathi", "हिन्दी, मराठी", "हिंदी, मराठी")}</dd>
            </div>
            <div>
              <dt>{t("Experience", "अनुभव", "अनुभव")}</dt>
              <dd>{t("8 years (sample)", "8 साल (नमूना)", "८ वर्षे (नमुना)")}</dd>
            </div>
            <div>
              <dt>
                {t(
                  "Today’s booking availability",
                  "आज की बुकिंग उपलब्धता",
                  "आजची नोंदणी उपलब्धता",
                )}
              </dt>
              <dd>
                {t(
                  `Queue open · ${c.estimateWait} estimated wait`,
                  `कतार खुली · अनुमानित प्रतीक्षा ${c.estimateWait}`,
                  `रांग खुली · अंदाजित प्रतीक्षा ${c.estimateWait}`,
                )}
              </dd>
            </div>
          </dl>
          <div className="row">
            <ActionLink href="#book">
              {c.book}
              <Icon name="arrow" />
            </ActionLink>
            <ActionLink kind="quiet" href="#hospital">
              {c.hospital}
            </ActionLink>
          </div>
        </>
      ) : (
        <div className="stack">
          <h2>{c.doctors}</h2>
          <div className="visit-list">
            <Entry doctor c={c} />
          </div>
          <div>
            <ActionLink href="#hospitals" kind="quiet">
              <Icon name="back" />
              {c.hospitals}
            </ActionLink>
          </div>
        </div>
      )}
    </>
  );
}
