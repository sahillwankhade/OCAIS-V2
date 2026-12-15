import type { Role } from "../src/app/workspace";
import { roles as allRoles, type Grant } from "./configuration";
import { useState } from "react";
import { clock } from "./operations";
import { useLabels } from "./visits";
import {
  initialSchedule,
  conflict,
  effective,
  minutes,
  today,
  type Member,
  type AdminProps,
} from "./configuration";
export function Days({ value }: { value: string }) {
  const { t } = useLabels();
  return (
    <fieldset className="days">
      <legend>{t("Working days", "कार्य दिवस", "कामाचे दिवस")}</legend>
      {t(
        "Sun Mon Tue Wed Thu Fri Sat",
        "रवि सोम मंगल बुध गुरु शुक्र शनि",
        "रवि सोम मंगळ बुध गुरु शुक्र शनि",
      )
        .split(" ")
        .map((x, i) => (
          <label key={i}>
            <input
              type="checkbox"
              name="days"
              value={i}
              defaultChecked={value.includes(String(i))}
            />
            {x}
          </label>
        ))}
    </fieldset>
  );
}
export function ScheduleForm({
  now,
  member: m,
  demand,
  changed,
  settings,
  save,
  rooms,
  members,
  busy,
}: AdminProps & {
  now: number;
  member: Member;
  demand: number;
  changed: () => void;
}) {
  const { t, cabin } = useLabels(),
    s = m.schedule;
  const [error, warn] = useState("");
  const policy = effective(settings, s, now);
  const [proposed, preview] = useState(policy.limit);
  return (
    <form
      onChange={changed}
      className="panel stack"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const get = (key: string) => String(data.get(key) ?? "");
        const schedule = {
          open: get("open"),
          close: get("close"),
          second: get("second"),
          end: get("end"),
          days: data.getAll("days").join(""),
          exception: get("exception"),
          start: get("start"),
          limit: Number(get("limit")) || undefined,
          duration: Number(get("duration")) || undefined,
        };
        const reason = conflict(schedule, m.assignment === 0);
        if (reason)
          return warn(
            reason === "external"
              ? t(
                  "Another hospital assignment overlaps Sunday 15:00–17:00.",
                  "रविवार 15–17 दूसरे अस्पताल की ड्यूटी है।",
                  "रविवारी १५–१७ दुसऱ्या रुग्णालयात सेवा आहे.",
                )
              : reason === "overlap"
                ? t("Sessions overlap", "सत्र टकरा रहे हैं", "सत्रे एकमेकांवर येतात")
                : t(
                    "Check working days and session times.",
                    "दिन और सत्र समय जाँचें।",
                    "दिवस व सत्र वेळ तपासा.",
                  ),
          );
        const room = Number(get("room"));
        if (room !== m.cabin && busy(m))
          return warn(
            t(
              "Resolve active visits before moving cabins.",
              "पहले सक्रिय मुलाकातें संभालें।",
              "आधी सक्रिय भेटी हाताळा.",
            ),
          );
        warn("");
        save(
          { ...m, cabin: room, schedule },
          t("Schedule saved", "समय सहेजा", "वेळ जतन केली"),
        );
      }}
    >
      <h2>
        {m.name} · {t("Effective limit", "प्रभावी सीमा", "लागू मर्यादा")}{" "}
        {policy.limit} · {t("Cutoff", "सीमा", "मर्यादा")} {clock(policy.cutoff)}
      </h2>
      <small>
        {t("Hospital defaults", "अस्पताल के मानक", "रुग्णालयाचे मानक")} ·{" "}
        {settings.limit} · {settings.duration}{" "}
        {t("min per visit", "मिनट प्रति मुलाकात", "मिनिटे प्रति भेट")}
      </small>
      <Days value={s.days} />
      <div className="admin-grid">
        {(
          [
            ["open", t("Session starts", "सत्र शुरू", "सत्र सुरू")],
            ["close", t("Session ends", "सत्र समाप्त", "सत्र संपते")],
            ["second", t("Second start", "दूसरा आरंभ", "दुसरी सुरुवात")],
            ["end", t("Second end", "दूसरा अंत", "दुसरा शेवट")],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="time"
              required={key === "open" || key === "close"}
              name={key}
              defaultValue={s[key]}
            />
          </label>
        ))}
        <label>
          {t("Effective from", "प्रभावी तिथि", "लागू दिनांक")}
          <input type="date" name="start" defaultValue={s.start} required />
        </label>
        <label>
          {t("Day off", "अपवाद दिवस", "सुट्टी")}
          <input type="date" name="exception" defaultValue={s.exception} />
        </label>
        <label>
          {cabin}
          <select name="room" defaultValue={m.cabin}>
            <option value="0">—</option>
            {rooms
              .filter(
                (r) =>
                  r.active &&
                  !members.some((x) => x !== m && x.cabin === r.number),
              )
              .map((r) => (
                <option key={r.number}>{r.number}</option>
              ))}
          </select>
        </label>
        <label>
          {t("Capacity override", "विशेष सीमा", "विशेष मर्यादा")}
          <input
            name="limit"
            type="number"
            min="1"
            onChange={(e) => preview(Number(e.target.value) || settings.limit)}
            defaultValue={s.limit}
            placeholder={String(settings.limit)}
          />
        </label>
        <label>
          {t(
            "Duration override (min)",
            "विशेष अवधि (मिनट)",
            "विशेष कालावधी (मिनिटे)",
          )}
          <input
            name="duration"
            type="number"
            min="1"
            defaultValue={s.duration}
            placeholder={String(settings.duration)}
          />
        </label>
      </div>
      {proposed < demand && (
        <p className="exception">
          {t(
            "Below existing demand. New bookings will stop. Existing visits stay.",
            "मौजूदा मांग से कम। नई बुकिंग बंद होगी। पुराने दौरे बने रहेंगे।",
            "मागणीपेक्षा कमी. नवीन नोंदणी थांबेल. आधीच्या भेटी कायम राहतील.",
          )}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="primary">
          {t("Save schedule", "समय सहेजें", "वेळ जतन करा")}
        </button>
        <button
          type="button"
          onClick={() => {
            warn("");
            save(
              {
                ...m,
                schedule: { ...s, limit: undefined, duration: undefined },
              },
              t("Defaults restored", "मानक बहाल", "मानक पूर्ववत"),
            );
          }}
        >
          {t("Use hospital defaults", "अस्पताल के मानक", "रुग्णालयाचे मानक वापरा")}
        </button>
      </div>
    </form>
  );
}
export function Settings({
  setup,
  settings,
  apply,
  name,
  draft,
  submit,
}: {
  setup: boolean;
  settings: AdminProps["settings"];
  apply: (s: AdminProps["settings"]) => void;
  name: string;
  draft: Record<string, string>;
  submit: (draft: Record<string, string>) => void;
}) {
  const { t } = useLabels();
  const [error, warn] = useState(false);
  return (
    <>
      <form
        className="panel stack"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          const open = String(data.get("open")),
            close = String(data.get("close")),
            days = data.getAll("days").join("");
          const cutoff = Number(data.get("cutoff"));
          if (!days || minutes(close) - minutes(open) <= cutoff)
            return warn(true);
          warn(false);
          apply({
            open,
            close,
            days,
            cutoff,
            limit: Number(data.get("limit")),
            reserve: Number(data.get("reserve")),
            grace: Number(data.get("grace")),
            duration: Number(data.get("duration")),
            closed: data.has("closed"),
            holiday: String(data.get("holiday")),
          });
        }}
      >
        <h2>
          {t(
            "Hospital hours and defaults",
            "अस्पताल समय और मानक",
            "रुग्णालय वेळ व मानक",
          )}
        </h2>
        <Days value={settings.days} />
        <div className="admin-grid">
          <label>
            {t("Opening time", "खुलने का समय", "सुरुवात")}
            <input
              type="time"
              name="open"
              defaultValue={settings.open}
              required
            />
          </label>
          <label>
            {t("Closing time", "बंद होने का समय", "बंद वेळ")}
            <input
              type="time"
              name="close"
              defaultValue={settings.close}
              required
            />
          </label>
          {(
            [
              [
                "limit",
                t("Daily capacity", "दैनिक क्षमता", "दैनिक क्षमता"),
                1,
                undefined,
              ],
              [
                "cutoff",
                t("Cutoff lead (min)", "पहले बंद (मिनट)", "आधी बंद (मिनिटे)"),
                0,
                undefined,
              ],
              [
                "reserve",
                t(
                  "Walk-in reserve (%)",
                  "प्रत्यक्ष आरक्षण (%)",
                  "प्रत्यक्ष राखीव (%)",
                ),
                0,
                100,
              ],
              [
                "duration",
                t("Fallback (min)", "मानक अवधि (मिनट)", "मानक वेळ (मिनिटे)"),
                1,
                undefined,
              ],
              [
                "grace",
                t("Call grace (min)", "बुलावा अवधि (मिनट)", "पुकारा वेळ (मिनिटे)"),
                2,
                15,
              ],
            ] as const
          ).map(([key, label, min, max]) => (
            <label key={key}>
              {label}
              <input
                type="number"
                required
                name={key}
                min={min}
                max={max}
                defaultValue={settings[key]}
              />
            </label>
          ))}
          <label>
            {t("Holiday", "अवकाश", "सुट्टी")}
            <input type="date" name="holiday" defaultValue={settings.holiday} />
          </label>
        </div>
        <label className="row">
          <input
            type="checkbox"
            name="closed"
            defaultChecked={settings.closed}
          />
          {t("Temporarily closed", "अस्थायी बंद", "तात्पुरते बंद")}
        </label>
        <small>
          {t(
            "Verified attendance required · Hold window 30 min",
            "सत्यापित उपस्थिति आवश्यक · होल्ड 30 मिनट",
            "पडताळलेली हजेरी आवश्यक · होल्ड ३० मिनिटे",
          )}
        </small>
        {error && (
          <p role="alert">
            {t(
              "Choose working days and leave time for intake before cutoff.",
              "कार्य दिवस और सीमा से पहले समय रखें।",
              "कामाचे दिवस व मर्यादेपूर्वीची वेळ तपासा.",
            )}
          </p>
        )}
        <button className="primary">
          {t("Save defaults", "मानक सहेजें", "मानक जतन करा")}
        </button>
      </form>
      <section className="panel stack">
        <h2>
          {name} · {t("Hospital profile", "अस्पताल प्रोफ़ाइल", "रुग्णालय परिचय")}
        </h2>
        <p>
          {setup
            ? t(
                "Setup · platform verification pending",
                "स्थापना · मंच सत्यापन लंबित",
                "स्थापना · मंच पडताळणी प्रलंबित",
              )
            : t(
                "Verified branch · Licence and representative reviewed",
                "सत्यापित शाखा · लाइसेंस व प्रतिनिधि जाँचे",
                "पडताळलेली शाखा · परवाना व प्रतिनिधी तपासले",
              )}
        </p>
        <details>
          <summary>
            {t("Propose profile changes", "बदलाव प्रस्तावित करें", "बदल सुचवा")}
          </summary>
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              submit(
                Object.fromEntries(new FormData(e.currentTarget)) as Record<
                  string,
                  string
                >,
              );
            }}
          >
            <div className="admin-grid">
              {[
                [t("Official name", "आधिकारिक नाम", "अधिकृत नाव"), name],
                [
                  t("Type and ownership", "प्रकार और स्वामित्व", "प्रकार व मालकी"),
                  "Sample Trust · General",
                ],
                [
                  t("Address", "पता", "पत्ता"),
                  "1 Sample Road, Central, Pune, Pune, Maharashtra 411001, India",
                ],
                [t("Phone", "फोन", "फोन"), "0000000000"],
                [
                  t("Official email", "आधिकारिक ईमेल", "अधिकृत ईमेल"),
                  "office@example.invalid",
                ],
                [
                  t(
                    "Representative and designation",
                    "प्रतिनिधि और पद",
                    "प्रतिनिधी व पद",
                  ),
                  "Sample A · Director",
                ],
                [
                  t("Representative contact", "प्रतिनिधि संपर्क", "प्रतिनिधी संपर्क"),
                  "0000000001 · rep@example.invalid",
                ],
                [
                  t(
                    "Licence and authority",
                    "लाइसेंस और प्राधिकरण",
                    "परवाना व प्राधिकरण",
                  ),
                  "Sample Registry · 01",
                ],
                [t("Logo reference", "लोगो संदर्भ", "लोगो संदर्भ"), ""],
                [t("Photo reference", "फ़ोटो संदर्भ", "फोटो संदर्भ"), ""],
                [t("Coordinates", "निर्देशांक", "निर्देशांक"), ""],
              ].map(([label, value], i) => (
                <label key={i}>
                  {label}
                  <input
                    name={String(i)}
                    defaultValue={draft[i] ?? value}
                    required={i < 8}
                  />
                </label>
              ))}
            </div>
            <button>
              {t(
                "Submit for platform review",
                "मंच समीक्षा के लिए भेजें",
                "मंच पुनरावलोकनासाठी द्या",
              )}
            </button>
          </form>
        </details>
        {draft[0] && (
          <small>
            {t("Pending review", "समीक्षा लंबित", "पुनरावलोकन बाकी")} · {draft[0]}
          </small>
        )}
      </section>
    </>
  );
}
export function Staff({
  members,
  save,
  departments,
  busy,
  viewer,
}: { viewer: Member } & AdminProps) {
  const { t } = useLabels();
  const [error, warn] = useState("");
  const [requested, choose] = useState<Role[]>(["doctor"]);
  const doctor = requested.includes("doctor");
  const [search, filter] = useState("");
  const [managed, manage] = useState("");
  const status: Record<Grant, string> = {
    approved: t("Approved", "स्वीकृत", "मंजूर"),
    pending: t("Pending", "लंबित", "प्रलंबित"),
    rejected: t("Rejected", "अस्वीकृत", "नामंजूर"),
    suspended: t("Suspended", "निलंबित", "निलंबित"),
    revoked: t("Revoked", "रद्द", "रद्द"),
  };
  const matching = members.filter((m) =>
    (m.name + " " + m.id).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const manageLabel = t("Manage roles", "भूमिकाएँ प्रबंधित करें", "भूमिका व्यवस्थापन");
  const [linked, link] = useState(false);
  const [adding, show] = useState(false);
  const roles = {
    doctor: t("Doctor", "डॉक्टर", "डॉक्टर"),
    admin: t("Administrator", "प्रशासक", "प्रशासक"),
    receptionist: t("Receptionist", "रिसेप्शनिस्ट", "स्वागत कर्मचारी"),
  };
  const invited = t(
    "Invitation pending · first login and TOTP required",
    "निमंत्रण लंबित · पहला लॉगिन व TOTP आवश्यक",
    "आमंत्रण बाकी · प्रथम प्रवेश व TOTP आवश्यक",
  );
  const professional = [
    ["title", t("Professional title", "पेशेवर पद", "व्यावसायिक पद")],
    ["specialty", t("Specialty", "विशेषता", "विशेषता")],
    ["qualifications", t("Qualifications", "योग्यता", "पात्रता")],
    ["registration", t("Registration number", "पंजीकरण क्रमांक", "नोंदणी क्रमांक")],
    [
      "authority",
      t("Registering authority", "पंजीकरण प्राधिकरण", "नोंदणी प्राधिकरण"),
    ],
    ["experience", t("Experience (years)", "अनुभव (वर्ष)", "अनुभव (वर्षे)")],
    ["languages", t("Consultation languages", "परामर्श भाषाएँ", "तपासणी भाषा")],
  ];
  const fields = [
    ["name", t("Full name", "पूरा नाम", "पूर्ण नाव")],
    ["email", t("Official email", "आधिकारिक ईमेल", "अधिकृत ईमेल")],
    ["id", t("Employee ID", "कर्मचारी ID", "कर्मचारी ID")],
    ["designation", t("Designation", "पद", "पद")],
    ["employment", t("Employment type", "रोजगार प्रकार", "नोकरी प्रकार")],
    ["joining", t("Joining date", "नियुक्ति तिथि", "रुजू दिनांक")],
    ...(doctor ? professional : []),
  ];
  return (
    <>
      <section className="panel stack">
        <div className="row">
          <label>
            {t("Find staff", "कर्मचारी खोजें", "कर्मचारी शोधा")}
            <input
              type="search"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          </label>
          <button onClick={() => show(!adding)}>
            {adding
              ? t("Cancel", "रद्द करें", "रद्द करा")
              : t("Register staff", "कर्मचारी जोड़ें", "कर्मचारी जोडा")}
          </button>
        </div>
        <small>
          {t(
            "Additional administrators require platform approval. Use verified recovery for shared accounts. Local resets are restricted.",
            "अतिरिक्त प्रशासक हेतु मंच स्वीकृति आवश्यक। साझा खातों के लिए सत्यापित पुनर्प्राप्ति करें।",
            "अतिरिक्त प्रशासकासाठी मंच मंजुरी आवश्यक. सामायिक खात्यासाठी पडताळलेली पुनर्प्राप्ती वापरा.",
          )}
        </small>
        <details>
          <summary>
            {t("Credential recovery", "खाता पुनर्प्राप्ति", "खाते पुनर्प्राप्ती")}
          </summary>
          <p>
            {t(
              "Verify identity through the approved recovery channel. Keep MFA and revoke prior sessions. Refer shared hospital credentials to platform support.",
              "स्वीकृत माध्यम से पहचान जाँचें। MFA रखें और पुराने सत्र रद्द करें। कई अस्पतालों के खातों के लिए मंच सहायता लें।",
              "मान्य मार्गाने ओळख तपासा. MFA ठेवा आणि जुनी सत्रे रद्द करा. अनेक रुग्णालयांच्या खात्यांसाठी मंचाची मदत घ्या.",
            )}
          </p>
        </details>
        {adding && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(
                new FormData(e.currentTarget),
              ) as Record<string, string>;
              const id = data.id.trim().toUpperCase();
              if (
                !id ||
                !requested.length ||
                members.some((m) => m.id === id || (linked && m.linked))
              )
                return warn(
                  t(
                    "Employee ID or association already used",
                    "ID या संबंध पहले से है",
                    "ID किंवा जोडणी आधीच आहे",
                  ),
                );
              if (
                fields.some(
                  ([key]) =>
                    !["languages", "experience"].includes(key) &&
                    !data[key].trim(),
                )
              )
                return warn(
                  t(
                    "Check required fields",
                    "आवश्यक जानकारी जाँचें",
                    "आवश्यक माहिती तपासा",
                  ),
                );
              save(
                {
                  ...data,
                  name: data.name,
                  id,
                  department: data.department,
                  identity: linked ? "V101" : "invitation-" + id,
                  grants: Object.fromEntries(
                    requested.map((role) => [role, "pending"]),
                  ),
                  linked,
                  verified: false,
                  active: false,
                  cabin: 0,
                  schedule: initialSchedule,
                },
                invited,
              );
              show(false);
              filter("");
              manage(id);
              choose(["doctor"]);
              warn("");
              link(false);
            }}
          >
            <div className="row">
              <fieldset className="days">
                <legend>
                  {t("Requested roles", "अनुरोधित भूमिकाएँ", "विनंती केलेल्या भूमिका")}
                </legend>
                {allRoles.map((role) => (
                  <label key={role} className="row">
                    <input
                      type="checkbox"
                      checked={requested.includes(role)}
                      onChange={(e) =>
                        choose(
                          e.target.checked
                            ? [...requested, role]
                            : requested.filter((r) => r !== role),
                        )
                      }
                    />
                    {roles[role]}
                  </label>
                ))}
              </fieldset>
              {requested.includes("admin") && (
                <label className="row">
                  <input type="checkbox" required />
                  {t(
                    "Representative confirmation for platform review",
                    "मंच समीक्षा हेतु प्रतिनिधि की पुष्टि",
                    "मंच पुनरावलोकनासाठी प्रतिनिधीची पुष्टी",
                  )}
                </label>
              )}
              <label className="row">
                <input
                  type="checkbox"
                  checked={linked}
                  onChange={(e) => link(e.target.checked)}
                />
                {t(
                  "Associate verified sample ID V101",
                  "सत्यापित नमूना V101 जोड़ें",
                  "पडताळलेला नमुना V101 जोडा",
                )}
              </label>
            </div>
            <div className="admin-grid">
              {fields.map(([key, label]) => (
                <label key={key + linked}>
                  {label}
                  <input
                    name={key}
                    type={
                      key === "email"
                        ? "email"
                        : key === "experience"
                          ? "number"
                          : key === "joining"
                            ? "date"
                            : "text"
                    }
                    min={key === "experience" ? 0 : undefined}
                    required={!["experience", "languages"].includes(key)}
                    defaultValue={
                      key === "joining"
                        ? today
                        : linked && key === "name"
                          ? "Sample V"
                          : linked && key === "email"
                            ? "v101@example.invalid"
                            : ""
                    }
                    readOnly={linked && ["name", "email"].includes(key)}
                  />
                </label>
              ))}
              <label>
                {t("Department", "विभाग", "विभाग")}
                <select name="department" required={doctor}>
                  {departments
                    .filter((x) => x.active)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            {error && <p role="alert">{error}</p>}
            <button disabled={!requested.length} className="primary">
              {t(
                "Create sample invitation",
                "नमूना निमंत्रण बनाएँ",
                "नमुना आमंत्रण तयार करा",
              )}
            </button>
          </form>
        )}
      </section>
      {!matching.length && (
        <p>
          {t("No staff found", "कोई कर्मचारी नहीं मिला", "कर्मचारी आढळले नाहीत")}
        </p>
      )}
      {matching.map((m) => {
        const professionalVerified = m.assignment !== undefined;
        const self = m.identity === viewer.identity;
        const protectedMember =
          self || m.grants.admin === "approved" || busy(m);
        const expanded = managed === m.id;
        return (
          <section className="panel stack staff-record" key={m.id}>
            <div className="admin-line">
              <div className="staff-summary">
                <h2>
                  {m.name} · {m.id}
                </h2>
                <div className="grant-list">
                  {allRoles.map(
                    (r) =>
                      m.grants[r] && (
                        <span key={r} data-grant={m.grants[r]}>
                          {roles[r]} · {status[m.grants[r]!]}
                        </span>
                      ),
                  )}
                </div>
              </div>
              <span>
                {m.ended
                  ? t("Employment ended", "सेवा समाप्त", "सेवा संपली")
                  : m.suspended
                    ? status.suspended
                    : m.verified
                      ? m.active
                        ? t("Active", "सक्रिय", "सक्रिय")
                        : t("Inactive", "निष्क्रिय", "निष्क्रिय")
                      : invited}
              </span>
              <button
                type="button"
                aria-expanded={expanded}
                aria-label={manageLabel + " · " + m.id}
                onClick={() => manage(expanded ? "" : m.id)}
              >
                {manageLabel}
              </button>
            </div>
            {expanded && (
              <div className="stack">
                <small>
                  {m.identity} ·{" "}
                  {m.verified || m.linked
                    ? t("Verified identity", "सत्यापित पहचान", "पडताळलेली ओळख")
                    : t("Identity pending", "पहचान लंबित", "ओळख प्रलंबित")}{" "}
                  · {m.id}
                </small>
                {self && (
                  <small>
                    {t(
                      "Independent approval required. You cannot change your own access or remove the last administrator.",
                      "स्वतंत्र स्वीकृति आवश्यक। अपनी पहुँच या अंतिम प्रशासक नहीं बदल सकते।",
                      "स्वतंत्र मंजुरी आवश्यक. स्वतःचा प्रवेश किंवा शेवटचा प्रशासक बदलता येत नाही.",
                    )}
                  </small>
                )}
                {allRoles.map((role) => {
                  const grant = m.grants[role];
                  const revoke = grant === "approved";
                  const locked =
                    self ||
                    (m.verified && !m.active) ||
                    m.suspended ||
                    m.ended ||
                    grant === "pending" ||
                    grant === "suspended" ||
                    (revoke &&
                      (role === "admin" || (role === "doctor" && busy(m))));
                  const action = revoke
                    ? t("Revoke", "रद्द करें", "रद्द करा")
                    : grant === "pending"
                      ? status.pending
                      : t("Request", "अनुरोध", "विनंती");
                  return (
                    <div className="admin-line grant" key={role}>
                      <div>
                        <strong>
                          {roles[role]} · {grant ? status[grant] : "—"}
                        </strong>
                        <small>
                          {role === "admin"
                            ? t(
                                "Platform approval required",
                                "मंच स्वीकृति आवश्यक",
                                "मंच मंजुरी आवश्यक",
                              )
                            : role === "doctor"
                              ? t(
                                  "Professional verification and assignment required",
                                  "पेशेवर सत्यापन और नियुक्ति आवश्यक",
                                  "व्यावसायिक पडताळणी व नेमणूक आवश्यक",
                                )
                              : t(
                                  "Cash requires separate authorization",
                                  "नकद हेतु अलग अनुमति",
                                  "रोख रकमेसाठी स्वतंत्र परवानगी",
                                )}
                        </small>
                      </div>
                      <form
                        className="stack"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (locked) return;
                          const next = revoke ? "revoked" : "pending";
                          const evidence = Object.fromEntries(
                            new FormData(event.currentTarget),
                          );
                          save(
                            {
                              ...m,
                              ...evidence,
                              grants: { ...m.grants, [role]: next },
                            },
                            roles[role] + " · " + status[next],
                          );
                        }}
                      >
                        {!locked &&
                          !revoke &&
                          role === "doctor" &&
                          !professionalVerified && (
                            <div className="admin-grid">
                              {professional.slice(0, 5).map(([key, label]) => (
                                <label key={key}>
                                  {label}
                                  <input required pattern=".*\S.*" name={key} />
                                </label>
                              ))}
                              <label>
                                {t("Department", "विभाग", "विभाग")}
                                <select name="department" required>
                                  {departments
                                    .filter((x) => x.active)
                                    .map((x) => (
                                      <option key={x.id} value={x.id}>
                                        {x.name}
                                      </option>
                                    ))}
                                </select>
                              </label>
                            </div>
                          )}
                        <button disabled={locked}>
                          {action + " " + roles[role]}
                        </button>
                      </form>
                    </div>
                  );
                })}
                {m.grants.doctor && (
                  <>
                    <p>
                      {m.qualifications} · {m.authority} · {m.registration}
                      <br />
                      {m.specialty ??
                        departments.find((x) => x.id === m.department)?.name}
                    </p>
                    <small>
                      {professionalVerified
                        ? t(
                            "Professional evidence verified",
                            "पेशेवर प्रमाण सत्यापित",
                            "व्यावसायिक पुरावा पडताळला",
                          )
                        : t(
                            "Submitted · verification pending",
                            "प्रस्तुत · सत्यापन बाकी",
                            "सादर · पडताळणी बाकी",
                          )}{" "}
                      ·{" "}
                      {m.experience && m.languages?.trim()
                        ? professionalVerified &&
                          m.grants.doctor === "approved" &&
                          m.active &&
                          !m.suspended
                          ? t(
                              "Publication ready",
                              "प्रकाशन के लिए तैयार",
                              "प्रकाशनासाठी तयार",
                            )
                          : t(
                              "Publication restricted",
                              "प्रकाशन प्रतिबंधित",
                              "प्रकाशन मर्यादित",
                            )
                        : t(
                            "Experience and languages required",
                            "अनुभव और भाषाएँ आवश्यक",
                            "अनुभव व भाषा आवश्यक",
                          )}
                    </small>
                    <details>
                      <summary>
                        {t(
                          "Professional profile",
                          "पेशेवर विवरण",
                          "व्यावसायिक माहिती",
                        )}
                      </summary>
                      {professionalVerified ? (
                        <p>
                          {m.experience} {t("years", "वर्ष", "वर्षे")} ·{" "}
                          {m.languages} ·{" "}
                          {t("Approved evidence", "स्वीकृत प्रमाण", "मंजूर पुरावा")}
                        </p>
                      ) : (
                        <form
                          className="stack"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const d = new FormData(e.currentTarget);
                            save(
                              {
                                ...m,
                                experience: String(d.get("experience")),
                                languages: String(d.get("languages")).trim(),
                              },
                              t(
                                "Profile submitted",
                                "विवरण जमा",
                                "माहिती सादर",
                              ),
                            );
                          }}
                        >
                          <label>
                            {t(
                              "Experience (years)",
                              "अनुभव (वर्ष)",
                              "अनुभव (वर्षे)",
                            )}
                            <input
                              type="number"
                              min="0"
                              name="experience"
                              defaultValue={m.experience}
                              required
                            />
                          </label>
                          <label>
                            {t(
                              "Consultation languages",
                              "परामर्श की भाषाएँ",
                              "तपासणीच्या भाषा",
                            )}
                            <input
                              name="languages"
                              defaultValue={m.languages}
                              required
                              pattern=".*\S.*"
                            />
                          </label>
                          <button>
                            {t(
                              "Submit profile",
                              "विवरण जमा करें",
                              "माहिती सादर करा",
                            )}
                          </button>
                        </form>
                      )}
                    </details>
                  </>
                )}
                <div className="row">
                  {m.verified && (
                    <button
                      disabled={
                        protectedMember ||
                        m.ended ||
                        m.suspended ||
                        (!m.active &&
                          m.grants.doctor === "approved" &&
                          !departments.some(
                            (x) => x.id === m.department && x.active,
                          ))
                      }
                      onClick={() =>
                        save(
                          { ...m, active: !m.active },
                          m.active
                            ? t("Deactivated", "निष्क्रिय", "निष्क्रिय")
                            : t("Reactivated", "पुनः सक्रिय", "पुन्हा सक्रिय"),
                        )
                      }
                    >
                      {m.active
                        ? t("Deactivate", "निष्क्रिय करें", "निष्क्रिय करा")
                        : t("Reactivate", "सक्रिय करें", "सक्रिय करा")}
                    </button>
                  )}
                  {busy(m) && (
                    <small>
                      {t(
                        "Resolve active visits first",
                        "पहले सक्रिय मुलाकातें संभालें",
                        "आधी सक्रिय भेटी हाताळा",
                      )}
                    </small>
                  )}
                  {m.verified && (
                    <>
                      <button
                        disabled={protectedMember || m.ended || m.suspended}
                        onClick={() =>
                          save({ ...m, suspended: true }, status.suspended)
                        }
                      >
                        {t(
                          "Simulate identity suspension",
                          "पहचान निलंबन का नमूना",
                          "ओळख निलंबनाचा नमुना",
                        )}
                      </button>
                      <button
                        disabled={protectedMember || m.ended || m.suspended}
                        onClick={() =>
                          save(
                            { ...m, active: false, ended: true },
                            t("Employment ended", "सेवा समाप्त", "सेवा संपली"),
                          )
                        }
                      >
                        {t("End employment", "सेवा समाप्त करें", "सेवा समाप्त करा")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
