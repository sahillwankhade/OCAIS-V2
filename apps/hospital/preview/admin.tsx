import { useState } from "react";
import { type Facility } from "./overview";
import { useLabels, active, type Visit } from "./visits";
import { clock, queueProjection, useReasons } from "./operations";
import { project } from "./projection";
import { doctorShift } from "./shift";
import {
  minutes,
  defaults,
  effective,
  today,
  type Member,
} from "./configuration";
import { Staff, Settings, ScheduleForm } from "./admin-forms";
import { OperationControls } from "./schedule";
import "./admin.css";

import { Clinic, useClinicRecord, type StaffContext } from "./clinic";
import { useContext } from "react";
type Props = StaffContext & {
  facility: Facility;
  page: string;
  offline: boolean;
  finance: boolean;
  setup: boolean;
};
export function Administrator({
  facility: f,
  members,
  setMembers,
  viewer,
  page,
  offline,
  finance,
  setup,
}: Props) {
  const { t, states, cabin } = useLabels();
  const reasons = useReasons();
  const dayStore = useContext(Clinic);
  const own = viewer.assignment === 0;
  const [settings, configure] = useClinicRecord("settings", () => defaults);
  const [rooms, setRooms] = useClinicRecord("rooms", () => [
    ...f.doctors.map((d) => ({ number: d.cabin, active: true })),
    { number: 12, active: false },
  ]);
  const labels = [
    t("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक"),
    t("Dermatology", "त्वचा रोग", "त्वचारोग"),
    t("Ophthalmology", "नेत्र रोग", "नेत्र रोग"),
    t("Cardiology", "हृदय रोग", "हृदयरोग"),
    t("Pediatrics", "बाल रोग", "बालरोग"),
  ];
  const [units, setDepartments] = useClinicRecord("units", () =>
    f.doctors.map((d) => ({
      id: String(d.specialty),
      name: labels[d.specialty],
      active: true,
    })),
  );
  const departments = units.map((x) => ({
    ...x,
    name: labels[Number(x.id)] ?? x.name,
  }));
  const [log, audit] = useClinicRecord("audit", () => []);
  const [draft, submit] = useClinicRecord("profile", () => ({}));
  const [display, setDisplay] = useClinicRecord("display", () =>
    own ? "offline" : "expired",
  );
  const [station, setStation] = useClinicRecord("station", () =>
    own ? "offline" : "online",
  );
  const [example, sample] = useState("open");
  const [, setOperationVersion] = useState(0);
  const second = dayStore.work[f.doctors[1]?.id];
  const [approved, approve] = useClinicRecord("approved", () => false, second);
  const [fixtureLeave, decide] = useClinicRecord("leave", () => "pending");
  const submissions = f.doctors.flatMap((d, i) =>
    (dayStore.work[d.id].leaveRequests ?? [])
      .filter((x) => x.submitted)
      .map((x) => ({ x, d, m: members.find((m) => m.assignment === i)! })),
  );
  const linked = submissions.find(
    ({ x, d }) => d.id === f.doctors[0].id && x.date === "2026-12-14",
  );
  const leave = linked?.x.state ?? fixtureLeave;
  const [periodLeave, reviewPeriod] = useClinicRecord(
    "periodLeave",
    () => "pending",
  );
  const [request, raise] = useState(false);
  const [selected, select] = useState(own ? viewer.id : "D01");
  const [stale, freeze] = useState(false);
  const [dirty, mark] = useState(false);
  const [message, notify] = useState("");
  const currentView = page + t("en", "hi", "mr");
  const [view, remember] = useState(currentView);
  if (view !== currentView) {
    if (!view.startsWith(page)) mark(false);
    remember(currentView);
    notify("");
  }
  const readonly = offline || stale;
  const visits = dayStore.visits;
  const doctors = members.filter(
    (m) => m.assignment !== undefined || m.grants.doctor === "pending",
  );
  const first = doctors.find((m) => m.assignment === 0)!;
  const busy = (m: Member) =>
    visits.some(
      (v) =>
        v.assignment === f.doctors[m.assignment ?? -1]?.id &&
        active(v) &&
        m.verified,
    );
  const record = (text: string) => {
    if (readonly) return;
    notify(text);
    audit((old) => [text, ...old]);
  };
  function save(m: Member, event: string) {
    if (readonly) return;

    mark(false);
    setMembers((old) =>
      [...old.filter((x) => x.id !== m.id), m].sort((a, b) =>
        a.id.localeCompare(b.id),
      ),
    );
    record(m.id + " · " + event);
  }
  const props = { members, save, rooms, departments, settings, busy };
  const verified = t("Verified present", "उपस्थिति सत्यापित", "हजेरी पडताळली");
  const unknown = t("Unverified", "अपुष्ट", "अपुष्ट");
  const last = t(
    "Last known · read only",
    "पिछली स्थिति · केवल देखें",
    "मागील स्थिती · फक्त पाहा",
  );

  const dept = (m: Member) => departments.find((x) => x.id === m.department);
  const rows = doctors.map((m) => {
    const doc =
      m.assignment === undefined ? undefined : f.doctors[m.assignment];
    const queue = queueProjection(visits, doc?.id ?? "");
    const w = doc ? dayStore.work[doc.id] : undefined;
    const override = m === first && example !== "open";
    const view =
      doc && w && !setup
        ? project(
            {
              ...dayStore,
              settings,
              units: departments,
              work: {
                ...dayStore.work,
                [doc.id]: {
                  ...w,
                  approved: m.assignment === 1 ? approved : w.approved,
                  ...(override
                    ? {
                        scenario: ["timed", "indefinite", "stopped"].includes(
                          example,
                        )
                          ? "open"
                          : example,
                        stopped: example === "stopped",
                        pause: ["timed", "indefinite"].includes(example)
                          ? {
                              start: dayStore.now,
                              duration: example === "timed" ? 10 : undefined,
                            }
                          : undefined,
                      }
                    : {}),
                },
              },
            },
            { ...doc, cabin: m.cabin },
          )
        : undefined;
    const config =
      view?.config ?? effective(settings, m.schedule, dayStore.now);
    const presence = view?.presence ?? "attendance";
    const shift =
      view?.shift ??
      doctorShift(
        { ...f.doctors[0], name: m.name, paused: false },
        [],
        dayStore.now,
        "inactive",
        false,
        undefined,
        config,
      );
    return {
      m,
      queue,
      shift,
      config,
      presence: setup
        ? unknown
        : config.outside
          ? reasons.schedule
          : presence === "open"
            ? verified
            : (reasons[presence] ?? unknown),
    };
  });
  const sum = (get: (row: (typeof rows)[number]) => number) =>
    rows.reduce((n, r) => n + get(r), 0);
  const total = sum((r) => r.shift.today);
  const capacity = sum((r) =>
    r.m.active && !r.m.suspended && r.m.grants.doctor === "approved"
      ? r.shift.limit
      : 0,
  );
  const occupied = sum((r) => r.queue.counts.current);
  const metrics: [string, string | number][] = [
    [t("Confirmed today", "आज पुष्ट", "आज निश्चित"), total],
    [states.consulting, occupied],
    [states.waiting, sum((r) => r.shift.waiting)],
    [states.held, sum((r) => r.shift.held)],
    [states.missed, sum((r) => r.queue.counts.missed)],
    [states.completed, sum((r) => r.shift.completed)],
  ];
  const activeLabel = t("Active", "सक्रिय", "सक्रिय"),
    inactive = t("Inactive", "निष्क्रिय", "निष्क्रिय");
  const pending = t("Pending", "लंबित", "प्रलंबित"),
    ok = t("Approved", "स्वीकृत", "मंजूर"),
    rejected = t("Rejected", "अस्वीकृत", "नामंजूर");
  const locked = t(
    "Independent reviewer required",
    "स्वतंत्र समीक्षा आवश्यक",
    "स्वतंत्र पुनरावलोकन आवश्यक",
  );
  const resolve = t(
    "Resolve active assignments first",
    "पहले सक्रिय नियुक्तियाँ संभालें",
    "आधी सक्रिय नेमणुका हाताळा",
  );
  const member = doctors.find((m) => m.id === selected)!;
  const day = rows.find((r) => r.m === member)!;
  const schedule = member.schedule;
  const recommended =
    day.config.closed ||
    schedule.exception === today ||
    !schedule.days.includes("0") ||
    schedule.start > today
      ? 0
      : [
          [schedule.open, schedule.close],
          [schedule.second, schedule.end],
        ].reduce(
          (total, [start, end]) =>
            !start
              ? total
              : total +
                Math.max(
                  0,
                  Math.floor(
                    (Math.min(day.config.hospitalClose, minutes(end)) -
                      Math.max(minutes(settings.open), minutes(start))) /
                      day.shift.average,
                  ),
                ),
          0,
        );
  const formKey = JSON.stringify([member.schedule, member.cabin, log.length]);
  const current = t("Current / next", "वर्तमान / अगला", "सध्याचा / पुढील");
  const coverage = t("Capacity used", "क्षमता उपयोग", "वापरलेली क्षमता");
  const availability = t("Bookings", "बुकिंग", "नोंदणी");
  const operationalDoctors = rows.flatMap(({ m, shift }) => {
    const doctor = f.doctors[m.assignment ?? -1];
    return doctor
      ? [
          {
            id: doctor.id,
            name: doctor.name,
            booking: shift.booking,
          },
        ]
      : [];
  });
  const stats = (items: typeof metrics) => (
    <dl className="metrics">
      {items.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
  const operations = (
    <section className="panel stack">
      <div className="admin-line">
        <h2>{t("Doctor operations", "डॉक्टर संचालन", "डॉक्टर कामकाज")}</h2>
        <small>
          {readonly ? last : t("Sample snapshot", "नमूना स्थिति", "नमुना स्थिती")} ·
          {clock(dayStore.now)} IST
        </small>
      </div>
      {rows.map(({ m, queue, shift: s, presence }) => (
        <article key={m.id} className="admin-table">
          <div>
            <strong>
              {m.name} · {cabin} {m.cabin || "—"}
            </strong>
            <small>
              {dept(m)?.name} · {m.id}
            </small>
            <small>{presence}</small>
          </div>
          <div>
            <small>{current}</small>
            <b>
              {s.current ?? "—"} /{" "}
              {s.blocked ? "—" : (queue.next?.token ?? "—")}
            </b>
          </div>
          <div>
            <small>{availability}</small>
            <strong
              className={
                s.booking === "open" && !readonly ? "accepting" : "paused"
              }
            >
              {readonly ? last : reasons[s.booking]}
            </strong>
            <small>
              {readonly
                ? last
                : s.blocked
                  ? s.reason === s.booking
                    ? null
                    : reasons[s.reason]
                  : t("Consultations open", "परामर्श जारी", "तपासणी सुरू")}
            </small>
          </div>
          <div>
            <small>{coverage}</small>
            <strong>
              {s.today}/{s.limit}
            </strong>
            <small>
              {s.left} {t("left", "शेष", "बाकी")} ·{" "}
              {clock(effective(settings, m.schedule, dayStore.now).cutoff)}
              {s.breakLeft > 0 &&
                " · " +
                  s.breakLeft +
                  " " +
                  t("min remaining", "मिनट शेष", "मिनिटे शिल्लक")}
            </small>
          </div>
          {page === "operations" && (
            <div className="wide">
              {states.waiting} {s.waiting} · {states.held} {s.held} ·{" "}
              {states.completed} {s.completed} ·{" "}
              {t("Clearance", "अनुमानित समय", "अंदाजित वेळ")}{" "}
              {readonly || !s.waiting || s.estimate === null
                ? "—"
                : s.estimate +
                  "–" +
                  (s.estimate + 15) +
                  " " +
                  t("min", "मिनट", "मिनिटे")}
            </div>
          )}
        </article>
      ))}
    </section>
  );
  return (
    <div className="administrator stack">
      <div className="admin-line">
        <strong>
          {f.name} · {f.admin} ·{" "}
          {setup ? t("Setup only", "केवल सेटअप", "फक्त सेटअप") : activeLabel}
        </strong>
        <label className="row">
          <input
            type="checkbox"
            disabled={offline}
            checked={stale}
            onChange={(e) => freeze(e.target.checked)}
          />
          {t("Stale snapshot", "पुरानी स्थिति", "जुनी स्थिती")}
        </label>
      </div>
      {readonly && <div className="exception">{last}</div>}
      {message && (
        <p aria-live="polite" className="notice">
          {message}
        </p>
      )}
      <fieldset
        onInput={() => notify("")}
        className="admin-body stack"
        disabled={readonly}
        key={page}
      >
        {page === "overview" && (
          <>
            {stats(metrics)}
            <section className="panel stack">
              <h2>{t("Needs attention", "ध्यान आवश्यक", "लक्ष आवश्यक")}</h2>
              <div className="admin-grid">
                <a href="#attendance">
                  {t("Attendance exceptions", "उपस्थिति अपवाद", "हजेरी अपवाद")} ·{" "}
                  {rows.filter((r) => r.presence !== verified).length} ·{" "}
                  {t("Leave pending", "लंबित छुट्टी", "प्रलंबित रजा")}{" "}
                  {submissions.filter(({ x }) => x.state === "pending").length +
                    Number(!linked && leave === "pending") +
                    Number(!own && periodLeave === "pending") +
                    1}
                </a>
                <a href="#operations">
                  {t("Paused admissions", "रुके प्रवेश", "थांबलेले प्रवेश")} ·{" "}
                  {rows.filter((r) => r.shift.blocked).length}
                </a>
                <a href="#capacity">
                  {coverage} · {total}/{capacity}
                </a>
                <a href="#staff">
                  {t("Staff", "कर्मचारी", "कर्मचारी")} · {members.length} ·{" "}
                  {pending} {members.filter((m) => !m.verified).length}
                </a>
                <a href="#devices">
                  {cabin} · {occupied}/{rooms.filter((x) => x.active).length} ·
                  Scan{" "}
                  {
                    {
                      online: t("Online", "ऑनलाइन", "ऑनलाइन"),
                      offline: t("Offline", "ऑफलाइन", "ऑफलाइन"),
                      expired: t("Expired", "समाप्त", "मुदत संपली"),
                      revoked: t("Revoked", "रद्द", "रद्द"),
                    }[station]
                  }
                </a>
                {finance && !setup && (
                  <a href="#reports">
                    {t("Service fees", "सेवा शुल्क", "सेवा शुल्क")} · ₹
                    {visits.filter((v) => v.method !== "regular").length * 20}
                  </a>
                )}
              </div>
            </section>
            {operations}
          </>
        )}
        {page === "operations" && (
          <>
            <OperationControls
              doctors={operationalDoctors}
              now={dayStore.now}
              disabled={readonly}
              onChange={() => setOperationVersion((value) => value + 1)}
              protectHeld={(assignments) => {
                dayStore.visits = visits.map((visit) =>
                  assignments.includes(visit.assignment) &&
                  visit.state === "held"
                    ? { ...visit, review: true }
                    : visit,
                );
              }}
            />
            <label>
              {first.name} · {t("Sample condition", "नमूना स्थिति", "नमुना स्थिती")}
              <select value={example} onChange={(e) => sample(e.target.value)}>
                {[
                  "open",
                  "stopped",
                  "timed",
                  "indefinite",
                  "attendance",
                  "delay",
                  "absent",
                  "leave",
                ].map((x) => (
                  <option key={x} value={x}>
                    {reasons[x]}
                  </option>
                ))}
              </select>
            </label>
            {operations}
          </>
        )}
        {page === "staff" && <Staff {...props} viewer={viewer} />}
        {page === "settings" && (
          <Settings
            setup={setup}
            name={f.name}
            settings={settings}
            apply={(x) => {
              configure(x);
              record(t("Defaults saved", "मानक सहेजे", "मानक जतन केले"));
            }}
            draft={draft}
            submit={(x) => {
              submit(x);
              record(pending);
            }}
          />
        )}
        {page === "capacity" && (
          <>
            <label>
              {t("Doctor assignment", "डॉक्टर नियुक्ति", "डॉक्टर नेमणूक")}
              <select
                value={selected}
                onChange={(e) => {
                  if (
                    !dirty ||
                    window.confirm(
                      t(
                        "Discard unsaved schedule changes?",
                        "बिना सहेजे बदलाव हटाएँ?",
                        "जतन न केलेले बदल हटवायचे?",
                      ),
                    )
                  ) {
                    mark(false);
                    select(e.target.value);
                  }
                }}
              >
                {doctors.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.id}
                  </option>
                ))}
              </select>
            </label>
            <div className="admin-line">
              <strong>
                {coverage} · {day.shift.today}/{day.shift.limit} ·{" "}
                {readonly ? last : reasons[day.shift.booking]}
              </strong>
              <small>
                {t(
                  "Suggested daily limit at observed or fallback pace",
                  "औसत या मानक समय से सुझाई दैनिक सीमा",
                  "सरासरी किंवा मानक वेळेनुसार सुचवलेली दैनिक मर्यादा",
                )}{" "}
                · {recommended} ({day.shift.average} min)
              </small>
            </div>
            <small>
              {t("Walk-in protection", "वॉक-इन सुरक्षा", "प्रत्यक्ष नोंदणी राखीव")} ·{" "}
              {settings.reserve}% · {t("Call grace", "बुलावा अवधि", "पुकारा वेळ")}{" "}
              · {settings.grace} min
            </small>
            {day.shift.today > day.shift.limit && (
              <p className="exception">
                {t(
                  "Existing visits retained. Intake closed.",
                  "मौजूदा मुलाकातें सुरक्षित। बुकिंग बंद।",
                  "आधीच्या भेटी कायम. नोंदणी बंद.",
                )}
              </p>
            )}
            {member === first && (
              <small>
                2026-12-14 ·{" "}
                {leave === "pending"
                  ? pending
                  : leave === "approved"
                    ? ok
                    : rejected}{" "}
                ·{" "}
                {["pending", "approved"].includes(leave)
                  ? t(
                      "Bookings suppressed for this date",
                      "इस तारीख पर बुकिंग बंद",
                      "या तारखेला नोंदणी बंद",
                    )
                  : t(
                      "Recheck eligibility",
                      "पात्रता फिर जाँचें",
                      "पात्रता पुन्हा तपासा",
                    )}
              </small>
            )}
            {member.assignment === 1 && (
              <small>
                2026-12-16 · 9:00 AM–12:00 PM ·{" "}
                {periodLeave === "pending"
                  ? pending
                  : periodLeave === "approved"
                    ? ok
                    : rejected}{" "}
                ·{" "}
                {periodLeave !== "rejected"
                  ? t(
                      "Bookings suppressed for this period",
                      "इस अवधि में बुकिंग बंद",
                      "या वेळेत नोंदणी बंद",
                    )
                  : t(
                      "Recheck eligibility",
                      "पात्रता फिर जाँचें",
                      "पात्रता पुन्हा तपासा",
                    )}
              </small>
            )}
            <ScheduleForm
              now={dayStore.now}
              demand={day.shift.today}
              changed={() => mark(true)}
              key={formKey + selected}
              {...props}
              member={member}
            />
          </>
        )}

        {page === "departments" && (
          <>
            <form
              className="panel row"
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                if (
                  !name ||
                  departments.some(
                    (x) => x.name.toLowerCase() === name.toLowerCase(),
                  )
                )
                  return notify(
                    t(
                      "Enter a unique department",
                      "अलग विभाग दर्ज करें",
                      "वेगळा विभाग द्या",
                    ),
                  );
                setDepartments([
                  ...departments,
                  { id: "new" + departments.length, name, active: true },
                ]);
                record(name + " · " + activeLabel);
                e.currentTarget.reset();
              }}
            >
              <label>
                {t(
                  "Department or specialty",
                  "विभाग या विशेषता",
                  "विभाग किंवा विशेषता",
                )}
                <input name="name" required maxLength={60} />
              </label>
              <button className="primary">
                {t("Add department", "विभाग जोड़ें", "विभाग जोडा")}
              </button>
            </form>
            {departments.map((x) => {
              const assigned = doctors.filter((m) => m.department === x.id);
              const blocked = assigned.some((m) => m.active || busy(m));
              return (
                <div key={x.id} className="panel admin-line">
                  <div>
                    <strong>
                      {x.name} · {assigned.length}
                    </strong>
                    <small>
                      {blocked ? resolve : x.active ? activeLabel : inactive}
                    </small>
                  </div>
                  <button
                    disabled={blocked}
                    onClick={() => {
                      setDepartments(
                        departments.map((y) =>
                          y === x ? { ...x, active: !x.active } : y,
                        ),
                      );
                      record(
                        x.name + " · " + (x.active ? inactive : activeLabel),
                      );
                    }}
                  >
                    {x.active
                      ? t("Deactivate", "निष्क्रिय करें", "निष्क्रिय करा")
                      : t("Activate", "सक्रिय करें", "सक्रिय करा")}
                  </button>
                </div>
              );
            })}
            {doctors.map((m) => (
              <label key={m.id}>
                {m.name} · {t("Department", "विभाग", "विभाग")}
                <select
                  disabled={busy(m)}
                  value={m.department}
                  onChange={(e) =>
                    save(
                      { ...m, department: e.target.value },
                      t("Assignment updated", "नियुक्ति बदली", "नेमणूक बदलली"),
                    )
                  }
                >
                  {departments
                    .filter((x) => x.active || x.id === m.department)
                    .map((x) => (
                      <option key={x.id} disabled={!x.active} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </label>
            ))}
          </>
        )}
        {page === "attendance" && (
          <>
            <section className="panel stack">
              <h2>{t("Attendance evidence", "उपस्थिति प्रमाण", "हजेरी पुरावा")}</h2>
              {rows.map((r) => (
                <div key={r.m.id} className="admin-line">
                  <strong>
                    {r.m.name} · {r.presence}
                  </strong>
                  {r.m.assignment === 1 && (
                    <div>
                      {approved
                        ? ok
                        : t(
                            "Manual evidence · correction requested",
                            "मैनुअल प्रमाण · सुधार अनुरोध",
                            "प्रत्यक्ष पुरावा · दुरुस्ती विनंती",
                          )}{" "}
                      {!approved && viewer.identity !== r.m.identity && (
                        <button
                          onClick={() => {
                            if (viewer.identity === r.m.identity || readonly)
                              return;
                            approve(true);
                            record(r.m.id + " · " + ok);
                          }}
                        >
                          {t(
                            "Approve correction",
                            "सुधार स्वीकारें",
                            "दुरुस्ती मंजूर करा",
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <p>
                {f.admin} · {locked}
              </p>
              <button disabled>
                {t(
                  "Approve own correction",
                  "अपना सुधार स्वीकारें",
                  "स्वतःची दुरुस्ती मंजूर करा",
                )}
              </button>
            </section>
            <section className="panel stack">
              <h2>{t("Leave review", "छुट्टी समीक्षा", "रजा पुनरावलोकन")}</h2>
              {submissions.map(({ x, d, m }, i) => (
                <div className="stack" key={i}>
                  <strong>
                    {m.name} · {x.date} ·{" "}
                    {x.period
                      ? t("Scheduled period", "निर्धारित अवधि", "नियोजित सत्र")
                      : t("Whole day", "पूरा दिन", "पूर्ण दिवस")}
                  </strong>
                  <small>
                    {x.state === "withdrawn"
                      ? t("Withdrawn", "वापस लिया", "मागे घेतले")
                      : x.state === "approved"
                        ? ok
                        : x.state === "pending"
                          ? pending
                          : rejected}{" "}
                    ·{" "}
                    {["pending", "approved"].includes(x.state)
                      ? t("Bookings suppressed", "बुकिंग बंद", "नोंदणी बंद")
                      : t("Recheck eligibility", "पात्रता जाँचें", "पात्रता तपासा")}
                  </small>
                  {x.state === "pending" &&
                    (m.identity === viewer.identity ? (
                      <small>
                        {locked} ·{" "}
                        {t(
                          "External review required",
                          "बाहरी समीक्षा आवश्यक",
                          "बाह्य पुनरावलोकन आवश्यक",
                        )}
                      </small>
                    ) : (
                      <div className="row">
                        {(["approved", "rejected"] as const).map((decision) => (
                          <button
                            key={decision}
                            onClick={() => {
                              if (
                                readonly ||
                                m.identity === viewer.identity ||
                                x.state !== "pending"
                              )
                                return;
                              const w = dayStore.work[d.id];
                              w.leaveRequests = w.leaveRequests?.map((l) =>
                                l === x ? { ...x, state: decision } : l,
                              );
                              record(
                                m.id +
                                  " · " +
                                  x.date +
                                  " · " +
                                  (decision === "approved" ? ok : rejected),
                              );
                            }}
                          >
                            {decision === "approved"
                              ? t("Approve leave", "छुट्टी स्वीकारें", "रजा मंजूर करा")
                              : t("Reject leave", "छुट्टी अस्वीकारें", "रजा नाकारा")}
                          </button>
                        ))}
                      </div>
                    ))}
                </div>
              ))}
              {!linked && (
                <>
                  <strong>
                    {first.name} · 2026-12-14 ·{" "}
                    {t("Whole day", "पूरा दिन", "पूर्ण दिवस")} ·{" "}
                    {clock(minutes(first.schedule.open))}–
                    {clock(minutes(first.schedule.close))}
                    {first.schedule.second &&
                      " · " +
                        clock(minutes(first.schedule.second)) +
                        "–" +
                        clock(minutes(first.schedule.end))}
                  </strong>
                  <p>
                    {leave === "pending"
                      ? pending
                      : leave === "approved"
                        ? ok
                        : rejected}{" "}
                    ·{" "}
                    {leave === "rejected"
                      ? t(
                          "Recheck eligibility",
                          "पात्रता फिर जाँचें",
                          "पात्रता पुन्हा तपासा",
                        )
                      : t(
                          "Bookings suppressed for this date",
                          "इस तिथि की बुकिंग रुकी",
                          "या दिवसाची नोंदणी थांबली",
                        )}
                  </p>
                  <small>
                    {t(
                      "Review affected patients with reception. Existing visits stay assigned.",
                      "प्रभावित रोगियों की रिसेप्शन के साथ समीक्षा करें। मौजूदा नियुक्तियाँ बनी रहेंगी।",
                      "प्रभावित रुग्णांचा स्वागत कक्षासह आढावा घ्या. भेटी कायम राहतील.",
                    )}
                  </small>
                  {leave === "pending" && (
                    <div className="row">
                      {own && <small>{locked}</small>}
                      <button
                        disabled={own}
                        className="primary"
                        onClick={() => {
                          if (own) return;
                          decide("approved");
                          record(first.id + " · " + ok);
                        }}
                      >
                        {t("Approve leave", "छुट्टी स्वीकारें", "रजा मंजूर करा")}
                      </button>
                      <button
                        disabled={own}
                        onClick={() => {
                          if (own) return;
                          decide("rejected");
                          record(first.id + " · " + rejected);
                        }}
                      >
                        {t("Reject leave", "छुट्टी अस्वीकारें", "रजा नाकारा")}
                      </button>
                    </div>
                  )}
                </>
              )}
              {doctors.some((m) => m.assignment === 1) && (
                <div className="stack">
                  <strong>
                    {doctors.find((m) => m.assignment === 1)?.name} · 2026-12-16
                    · 9:00 AM–12:00 PM
                  </strong>
                  <small>
                    {periodLeave === "pending"
                      ? pending
                      : periodLeave === "approved"
                        ? ok
                        : rejected}{" "}
                    ·{" "}
                    {periodLeave !== "rejected"
                      ? t(
                          "Bookings suppressed for this period",
                          "इस अवधि में बुकिंग बंद",
                          "या वेळेत नोंदणी बंद",
                        )
                      : t(
                          "Recheck eligibility",
                          "पात्रता फिर जाँचें",
                          "पात्रता पुन्हा तपासा",
                        )}
                  </small>
                  {periodLeave === "pending" && (
                    <div className="row">
                      {["approved", "rejected"].map((decision, i) => (
                        <button
                          key={decision}
                          disabled={viewer.assignment === 1}
                          onClick={() => {
                            if (readonly || viewer.assignment === 1) return;
                            reviewPeriod(decision);
                            record("D02 · 16 Dec · " + (i ? rejected : ok));
                          }}
                        >
                          {i
                            ? t(
                                "Reject period",
                                "अवधि अस्वीकारें",
                                "कालावधी नाकारा",
                              )
                            : t(
                                "Approve period",
                                "अवधि स्वीकारें",
                                "कालावधी मंजूर करा",
                              )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <p>
                {f.admin} · 2026-12-15 · 9:00 AM–12:00 PM · {pending} · {locked}
              </p>
              <button disabled>
                {t(
                  "Approve own leave",
                  "अपनी छुट्टी स्वीकारें",
                  "स्वतःची रजा मंजूर करा",
                )}
              </button>
              <small>
                {first.name} · 2026-12-17 ·{" "}
                {t("Withdrawn", "वापस लिया", "मागे घेतली")} · 2026-12-18 ·{" "}
                {states.cancelled}
              </small>
            </section>
          </>
        )}
        {page === "devices" && (
          <>
            <section className="panel stack">
              <h2>{cabin}</h2>
              {rooms.map((room) => {
                const owner = rows.find((r) => r.m.cabin === room.number);
                return (
                  <div className="admin-line" key={room.number}>
                    <strong>
                      {cabin} {room.number} · {owner?.m.name ?? "—"} ·{" "}
                      {owner?.shift.current ?? "—"}
                    </strong>
                    {owner ? (
                      <a href="#capacity" onClick={() => select(owner.m.id)}>
                        {t(
                          "Manage assignment",
                          "नियुक्ति प्रबंधन",
                          "नेमणूक व्यवस्थापन",
                        )}
                      </a>
                    ) : (
                      <button
                        onClick={() => {
                          setRooms(
                            rooms.map((x) =>
                              x === room ? { ...x, active: !x.active } : x,
                            ),
                          );
                          record(
                            cabin +
                              " " +
                              room.number +
                              " · " +
                              (room.active ? inactive : activeLabel),
                          );
                        }}
                      >
                        {room.active
                          ? t("Deactivate", "निष्क्रिय करें", "निष्क्रिय करा")
                          : t("Activate", "सक्रिय करें", "सक्रिय करा")}
                      </button>
                    )}
                  </div>
                );
              })}
              <form
                className="row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const number = Number(
                    new FormData(e.currentTarget).get("room"),
                  );
                  if (rooms.some((x) => x.number === number))
                    return notify(
                      t("Cabin already exists", "कक्ष पहले से है", "कक्ष आधीच आहे"),
                    );
                  setRooms([...rooms, { number, active: true }]);
                  record(cabin + " " + number + " · " + activeLabel);
                  e.currentTarget.reset();
                }}
              >
                <label>
                  {t("Cabin number", "कक्ष क्रमांक", "कक्ष क्रमांक")}
                  <input name="room" type="number" min="1" required />
                </label>
                <button>{t("Register cabin", "कक्ष जोड़ें", "कक्ष जोडा")}</button>
              </form>
            </section>
            <section className="panel stack">
              <h2>{t("Optional stations", "वैकल्पिक स्टेशन", "ऐच्छिक केंद्रे")}</h2>
              {["Scan", "Display"].map((device) => (
                <div key={device}>
                  <label>
                    {device} · {t("Sample lease", "नमूना अनुमति", "नमुना परवानगी")}
                    <select
                      value={device === "Scan" ? station : display}
                      onChange={(e) =>
                        (device === "Scan" ? setStation : setDisplay)(
                          e.target.value,
                        )
                      }
                    >
                      {["online", "offline", "expired", "revoked"].map(
                        (x, i) => (
                          <option key={x} value={x}>
                            {
                              [
                                t("Online", "ऑनलाइन", "ऑनलाइन"),
                                t("Offline", "ऑफ़लाइन", "ऑफलाइन"),
                                t("Expired", "समाप्त", "मुदत संपली"),
                                t("Revoked", "निरस्त", "रद्द"),
                              ][i]
                            }
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                  <p>
                    {t("Last heartbeat", "पिछला संकेत", "शेवटचा संकेत")} ·{" "}
                    {(device === "Scan" ? station : display) === "online"
                      ? "10:10 AM"
                      : device === "Scan"
                        ? "9:00 AM"
                        : "8:45 AM"}
                  </p>
                </div>
              ))}
              <small>
                {t(
                  "Pair each station with a separate approved lease. Manual arrival and token announcements remain available.",
                  "हर स्टेशन को अलग अनुमति दें। मैनुअल उपस्थिति व टोकन घोषणा उपलब्ध हैं।",
                  "प्रत्येक केंद्राला स्वतंत्र परवानगी द्या. प्रत्यक्ष हजेरी व टोकन घोषणा उपलब्ध आहेत.",
                )}
              </small>
            </section>
          </>
        )}
        {page === "reports" && (
          <Reports
            {...{
              visits,
              metrics,
              finance: finance && !setup,
              request,
              occupied,
              capacity,
              breakMinutes: Object.values(dayStore.work).reduce(
                (sum, w) => sum + (w.breakMinutes ?? 0),
                0,
              ),
              leave:
                leave === "pending"
                  ? pending
                  : leave === "approved"
                    ? ok
                    : rejected,
              raise,
              rows,
            }}
          />
        )}
      </fieldset>
      {log.length > 0 && (
        <details className="panel">
          <summary>
            {t("Change history", "बदलाव इतिहास", "बदल इतिहास")} · {log.length}
          </summary>
          {log.map((x, i) => (
            <p key={i}>
              {f.admin} · {x}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

function Reports({
  visits,
  metrics,
  finance,
  request,
  occupied,
  capacity,
  breakMinutes,
  leave,
  raise,
  rows,
}: {
  visits: Visit[];
  metrics: [string, string | number][];
  finance: boolean;
  request: boolean;
  occupied: number;
  capacity: number;
  breakMinutes: number;
  leave: string;
  raise: (v: boolean) => void;
  rows: { presence: string; shift: ReturnType<typeof doctorShift> }[];
}) {
  const { t } = useLabels();
  const [period, choose] = useState("day");
  const [start, from] = useState(today),
    [end, to] = useState(today);
  const [format, preview] = useState("");
  const cash = visits.filter((x) => x.method === "cash");
  const online = visits.filter((x) => x.method === "upi").length;
  const remitted = cash.filter((x) => x.remitted).length;
  const durations = visits.flatMap((x) =>
    x.elapsed === undefined ? [] : [x.elapsed],
  );

  const waits = rows.flatMap(({ shift }) =>
    shift.estimate === null
      ? []
      : Array.from({ length: shift.waiting }, (_, i) =>
          Math.max(0, shift.estimate! - (shift.waiting - i) * shift.average),
        ),
  );
  const range = waits.length
    ? Math.min(...waits) + "–" + (Math.max(...waits) + 15)
    : "—";
  const facts = [
    ...metrics,
    [
      t("Mean duration (min)", "औसत अवधि (मिनट)", "सरासरी वेळ (मिनिटे)"),
      durations.length
        ? (durations.reduce((a, b) => a + b, 0) / durations.length).toFixed(1)
        : "—",
    ],
    [
      t("Estimated waits (min)", "कतार अनुमान (मिनट)", "रांग अंदाज (मिनिटे)"),
      range,
    ],
    [
      t(
        "Waiting ≤15 / >15 min",
        "प्रतीक्षा ≤15 / >15 मिनट",
        "प्रतीक्षा ≤15 / >15 मिनिटे",
      ),
      waits.filter((n) => n <= 15).length +
        " / " +
        waits.filter((n) => n > 15).length,
    ],
    [
      t("Largest waiting queue", "सबसे बड़ी कतार", "सर्वात मोठी रांग"),
      Math.max(0, ...rows.map((r) => r.shift.waiting)),
    ],
    [
      t("Cancelled", "रद्द", "रद्द"),
      visits.filter((v) => v.state === "cancelled").length,
    ],
    [
      t("Recalls", "पुनर्बुलावे", "पुन्हा पुकारे"),
      visits.reduce((n, v) => n + (v.recalls ?? 0), 0),
    ],
    [
      t("Visits / capacity", "मुलाकात / क्षमता", "भेटी / क्षमता"),
      metrics[0][1] + "/" + capacity,
    ],
    [t("Occupied cabins", "व्यस्त कक्ष", "व्यस्त कक्ष"), occupied],
    [
      t("Admissions paused", "प्रवेश रुके", "प्रवेश थांबले"),
      rows.filter((r) => r.shift.blocked).length,
    ],
    [
      t("Attendance", "उपस्थिति", "हजेरी"),
      rows.map((r) => r.presence).join(" · "),
    ],
    [t("Leave · 14 Dec", "छुट्टी · 14 दिसंबर", "रजा · १४ डिसेंबर"), leave],
    [t("Break (min)", "विराम (मिनट)", "विश्रांती (मिनिटे)"), breakMinutes],
    [
      t("Tracking linked", "ट्रैकिंग जुड़ी", "ट्रॅकिंग जोडले"),
      visits.filter(
        (v) => v.person.link === "verified" && v.method !== "regular",
      ).length,
    ],
  ];
  return (
    <section className="panel stack">
      <label>
        {t("Report period", "रिपोर्ट अवधि", "अहवाल कालावधी")}
        <select value={period} onChange={(e) => choose(e.target.value)}>
          {["day", "week", "month", "custom"].map((key, i) => (
            <option key={key} value={key}>
              {
                [
                  t("Daily", "दैनिक", "दैनिक"),
                  t("Weekly", "साप्ताहिक", "साप्ताहिक"),
                  t("Monthly", "मासिक", "मासिक"),
                  t("Custom", "अन्य", "इतर"),
                ][i]
              }
            </option>
          ))}
        </select>
      </label>
      {period === "custom" && (
        <div className="row">
          <label>
            {t("From", "से", "पासून")}
            <input
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </label>
          <label>
            {t("To", "तक", "पर्यंत")}
            <input
              type="date"
              value={end}
              onChange={(e) => to(e.target.value)}
            />
          </label>
        </div>
      )}
      <small>
        {t(
          "Sample coverage · 13 Dec only",
          "नमूना केवल 13 दिसंबर",
          "नमुना फक्त १३ डिसेंबर",
        )}
      </small>
      {period === "custom" && (!start || start > today || end < today) ? (
        <p>
          {t(
            "No records in range",
            "इस अवधि में कोई डेटा नहीं",
            "या कालावधीत नोंदी नाहीत",
          )}
        </p>
      ) : (
        <>
          <dl className="admin-grid">
            {facts.map(([key, v]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <div className="row">
            {["PDF", "Excel", "CSV"].map((x) => (
              <button key={x} onClick={() => preview(x)}>
                {x}
              </button>
            ))}
          </div>
          {format && (
            <div className="notice">
              {format} · {t("Export preview", "निर्यात नमूना", "निर्यात नमुना")} ·{" "}
              {today} · {facts.length}{" "}
              {t("aggregate fields", "समेकित फ़ील्ड", "एकत्रित घटक")}
            </div>
          )}
          {finance && (
            <section className="stack notice">
              <h2>
                {t("OCAIS service fees", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")} · ₹
                {20 * (cash.length + online)}
              </h2>
              <p>
                {t(
                  "Regular ₹0 · Tracking ₹20 · Online",
                  "सामान्य ₹0 · ट्रैकिंग ₹20 · ऑनलाइन",
                  "सामान्य ₹0 · ट्रॅकिंग ₹20 · ऑनलाइन",
                )}{" "}
                ₹{20 * online} · {t("Cash", "नकद", "रोख")} ₹{20 * cash.length}
              </p>
              <p>
                R01 · {t("Remitted", "जमा", "जमा")} ₹{remitted * 20} ·{" "}
                {t("Outstanding", "बकाया", "बाकी")} ₹
                {20 * (cash.length - remitted)}
              </p>
              <button disabled={request} onClick={() => raise(true)}>
                {request
                  ? t(
                      "Independent review pending",
                      "स्वतंत्र समीक्षा लंबित",
                      "स्वतंत्र पुनरावलोकन बाकी",
                    )
                  : t(
                      "Request reconciliation",
                      "मिलान का अनुरोध",
                      "ताळमेळ विनंती",
                    )}
              </button>
            </section>
          )}
        </>
      )}
    </section>
  );
}
