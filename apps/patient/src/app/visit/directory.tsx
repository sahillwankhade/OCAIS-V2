import { availability, type Scenario } from "./scenario";
import { useState } from "react";
import { ActionLink, Button, Feedback, type Locale } from "@ocaise/ui";
import { Icon } from "../icons";
import type { VisitCopy } from "./copy";

// Local preview only. Phase 7D will use the verified active directory.
export function samples(c: VisitCopy, state: Scenario = "available") {
  const { t } = c;
  const places = [
    [c.hospital, t("Pune", "पुणे", "पुणे"), "411001"],
    [
      t("Clinic B", "क्लिनिक B", "दवाखाना B"),
      t("Nagpur", "नागपुर", "नागपूर"),
      "440001",
    ],
    [
      t("Hospital C", "अस्पताल C", "रुग्णालय C"),
      t("Mumbai", "मुंबई", "मुंबई"),
      "400001",
    ],
  ] as const;
  return (
    [
      ["medicine", "doctor", c.specialty, 0, 8],
      ["pediatrics", "family", t("Pediatrics", "बाल रोग", "बालरोग"), 1, 12],
      ["orthopedics", "bone", t("Orthopedics", "हड्डी रोग", "अस्थिरोग"), 2, 9],
      ["cardiology", "heart", t("Cardiology", "हृदय रोग", "हृदयरोग"), 1, 14],
      ["dermatology", "skin", t("Dermatology", "त्वचा रोग", "त्वचारोग"), 0, 6],
      ["ent", "ear", t("ENT", "कान, नाक, गला", "कान, नाक, घसा"), 2, 7],
      ["eyes", "eye", t("Ophthalmology", "नेत्र रोग", "नेत्ररोग"), 0, 10],
      ["dental", "tooth", t("Dentistry", "दंत चिकित्सा", "दंतचिकित्सा"), 2, 5],
    ] as const
  ).map(([key, icon, specialty, site, years], index) => {
    const id = "abcdefgh"[index];
    const [hospital, city, pin] = places[site];
    const letter = id.toUpperCase();
    const cabin = index + 3;
    const sample = index === 0 ? state : "available";
    return {
      ...c,
      sample,
      policy: availability(c, sample),
      key,
      id,
      icon,
      specialty,
      site,
      hospital,
      district: city + " · " + pin,
      doctor: t("Dr ", "डॉ. ", "डॉ. ") + letter,
      experience: years + t(" years", " साल", " वर्षे"),
      cabin: t("Cabin ", "कक्ष ", "कक्ष ") + cabin,
      hospitalLink: site ? "#hospital?site=" + site : "#hospital",
      link: (page: string) =>
        "#" +
        page +
        (index ? "?id=" + id : sample === "available" ? "" : "?case=" + sample),
    };
  });
}
export type SampleDoctor = ReturnType<typeof samples>[number];

export function Specialties({ c }: { c: VisitCopy }) {
  return (
    <section>
      <h2>
        {c.t("Popular specialties", "लोकप्रिय विशेषज्ञताएँ", "लोकप्रिय विशेषता")}
      </h2>
      <div className="specialties">
        {samples(c).map((d) => (
          <a key={d.key} href={"#doctors?specialty=" + d.key}>
            <Icon name={d.icon} />
            {d.specialty}
          </a>
        ))}
      </div>
    </section>
  );
}

export function Directory({
  c,
  locale,
  page,
  params,
  offline,
  doctors,
}: {
  c: SampleDoctor;
  locale: Locale;
  page: string;
  params: URLSearchParams;
  offline: boolean;
  doctors: SampleDoctor[];
}) {
  const { t, ui } = c;
  const [query, setQuery] = useState("");
  const site = page === "hospital" ? (params.get("site") ?? "0") : null;
  const specialty = params.get("specialty");
  const filter = doctors.find((d) => d.key === specialty);
  const atSite = doctors.filter(
    (d) => site === null || String(d.site) === site,
  );
  const tab = page === "find" ? "hospitals" : site !== null ? "doctors" : page;
  const match = (d: SampleDoctor) =>
    (!specialty || d.key === specialty) &&
    [d.specialty, d.hospital, d.district, d.doctor].some((v) =>
      v.toLowerCase().includes(query.trim().toLowerCase()),
    );
  const results = atSite.filter(match);
  const sites = [...new Set(results.map((d) => d.site))];
  const label = t(
    "Name, specialty, city or PIN",
    "नाम, विशेषज्ञता, शहर या पिन",
    "नाव, विशेषता, शहर किंवा पिन",
  );
  const available = offline
    ? t("Offline", "ऑफ़लाइन", "ऑफलाइन")
    : t("Open today", "आज खुला", "आज खुले");
  return (
    <>
      <h1>{site === null ? c.find : (atSite[0]?.hospital ?? c.hospitals)}</h1>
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
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
      </div>
      <div className="visit-tabs">
        {[
          ["all", ui.all],
          ["doctors", c.doctors],
          ["hospitals", c.hospitals],
        ].map(([key, title]) => (
          <a
            key={key}
            href={"#" + key + (filter ? "?specialty=" + filter.key : "")}
            aria-current={key === tab ? "page" : undefined}
          >
            {title}
          </a>
        ))}
      </div>
      {(specialty || site !== null || query) && (
        <div className="row">
          {specialty && (
            <a className="remove-filter" href={"#" + tab}>
              {filter?.specialty ?? c.doctors} × {ui.clear}
            </a>
          )}
          {site !== null && (
            <a className="remove-filter" href="#doctors">
              {t("All doctors", "सभी डॉक्टर", "सर्व डॉक्टर")}
            </a>
          )}
          {query && (
            <Button
              kind="secondary"
              onClick={() => {
                setQuery("");
                document.getElementById("visit-search")?.focus();
              }}
            >
              {ui.clear}
            </Button>
          )}
        </div>
      )}
      <div aria-live="polite" className="stack">
        {!results.length && <Feedback state="empty" locale={locale} />}
        {results.length > 0 && tab !== "doctors" && (
          <>
            {tab === "all" && <h2>{c.hospitals}</h2>}
            <div className="visit-list">
              {sites.map((site) => {
                const group = doctors.filter((d) => d.site === site),
                  d = group[0];
                return (
                  <a
                    className="visit-result hospital-row"
                    href={d.hospitalLink}
                    key={site}
                  >
                    <Icon name="hospital" />
                    <span>
                      <strong>{d.hospital}</strong> · {d.district}
                      <small>{group.map((d) => d.specialty).join(" · ")}</small>
                      <small>
                        <span className={offline ? undefined : "availability"}>
                          {available}
                        </span>{" "}
                        · {group.length} {c.doctors}
                      </small>
                      <b>{t("View Doctors", "डॉक्टर देखें", "डॉक्टर पहा")} →</b>
                    </span>
                  </a>
                );
              })}
            </div>
          </>
        )}
        {results.length > 0 && tab !== "hospitals" && (
          <>
            {tab === "all" && <h2>{c.doctors}</h2>}
            <div className="visit-list">
              {results.map((d) => (
                <div key={d.id} className="visit-result doctor-row">
                  <Icon name="doctor" />
                  <div>
                    <a href={d.link("doctor")}>
                      <strong>{d.doctor}</strong> · {d.specialty} ·{" "}
                      {d.experience}
                      <small>
                        {d.hospital} · {d.district}
                      </small>
                    </a>
                    <small>
                      <span
                        className={
                          offline || !d.policy.canBook
                            ? undefined
                            : "availability"
                        }
                      >
                        {offline || d.sample === "available"
                          ? available
                          : d.policy.label}
                      </span>
                      {!offline &&
                        d.policy.canBook &&
                        " · " +
                          t(
                            "Est. wait ",
                            "अनुमानित प्रतीक्षा ",
                            "अंदाजित प्रतीक्षा ",
                          ) +
                          d.policy.wait}
                    </small>
                    <div className="bar">
                      <small>
                        {t(
                          "OCAIS booking fee",
                          "OCAIS बुकिंग शुल्क",
                          "OCAIS नोंदणी शुल्क",
                        )}{" "}
                        {c.fee}
                      </small>
                      <ActionLink
                        disabled={offline || !d.policy.canBook}
                        href={d.link("book")}
                      >
                        {t("Book Now", "अभी बुक करें", "आता नोंदणी करा")}
                      </ActionLink>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </>
  );
}

export function Profile({ c, offline }: { c: SampleDoctor; offline: boolean }) {
  const { t } = c;
  return (
    <>
      <h1>{c.doctor}</h1>
      <div className="visit-intro">
        <strong>{c.specialty}</strong>
        <span>
          <Icon name="pin" />
          {c.hospital} · {c.district}
        </span>
      </div>

      <dl className="visit-facts">
        <div>
          <dt>
            {t("Consultation languages", "परामर्श की भाषाएँ", "तपासणीच्या भाषा")}
          </dt>
          <dd>{t("Hindi, Marathi", "हिन्दी, मराठी", "हिंदी, मराठी")}</dd>
        </div>
        <div>
          <dt>{t("Experience", "अनुभव", "अनुभव")}</dt>
          <dd>{c.experience}</dd>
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
            {offline
              ? c.ui.offline
              : c.sample !== "available"
                ? c.policy.label +
                  (c.policy.canBook ? " · " + c.policy.wait : "")
                : t(
                    `Queue open · ${c.estimateWait} estimated wait`,
                    `कतार खुली · अनुमानित प्रतीक्षा ${c.estimateWait}`,
                    `रांग खुली · अंदाजित प्रतीक्षा ${c.estimateWait}`,
                  )}
          </dd>
        </div>
      </dl>
      <div className="row">
        <ActionLink
          disabled={offline || !c.policy.canBook}
          href={c.link("book")}
        >
          {c.book}
          <Icon name="arrow" />
        </ActionLink>
        <ActionLink kind="quiet" href={c.hospitalLink}>
          {c.hospital}
        </ActionLink>
      </div>
    </>
  );
}
