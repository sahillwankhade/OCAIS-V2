import { Clinic, useClinicRecord } from "./clinic";
import { project, advanceDay } from "./projection";
import { useContext, useEffect, useState } from "react";
import type { Facility } from "./overview";
import { useLabels, type Visit } from "./visits";
import {
  clock,
  callDeadline,
  queueProjection,
  type Action,
} from "./operations";
import { type doctorShift, doctorAction } from "./shift";
import { BreakControl, Schedule, examples, useShiftLabels } from "./schedule";
import { Cabin, DoctorQueue } from "./doctor-queue";
import { Editor, PatientContext, VisitList } from "./care";

export function DoctorWorkspace({
  facility,
  page,
  offline,
}: {
  facility: Facility;
  page: string;
  offline: boolean;
}) {
  const doctor = facility.doctors[0];
  const day = useContext(Clinic);
  const work = day.work[doctor.id];
  const [all, setAll] = useClinicRecord("visits", () => day.visits);
  const visits = all.filter((v) => v.assignment === doctor.id);
  function update(change: React.SetStateAction<Visit[]>) {
    setAll((prev) => {
      const assigned = prev.filter((v) => v.assignment === doctor.id);
      const next = typeof change === "function" ? change(assigned) : change;
      return [...prev.filter((v) => v.assignment !== doctor.id), ...next];
    });
  }
  const [chart, record] = useClinicRecord("chart", () => ({}), work);
  useEffect(
    () => () => {
      if (work.chart)
        for (const entry of Object.values(work.chart)) delete entry.draft;
    },
    [work],
  );
  const [selected, select] = useState("");
  const [requests, leave] = useClinicRecord(
    "leaveRequests",
    () => examples,
    work,
  );
  const [scenario, simulate] = useClinicRecord("scenario", () => "open", work);
  const [now, tick] = useClinicRecord("now", () => 0);
  const [stopped, stop] = useClinicRecord("stopped", () => false, work);
  const [pause, setPause] = useClinicRecord("pause", () => undefined, work);
  const breakMinutes = work.breakMinutes ?? 0;
  const [feedback, notify] = useState<{ token: string; action: Action }>();
  const { t, states, cabin, offline: offlineText } = useLabels();
  const reasons = useShiftLabels();
  const { shift, config, presence } = project(
    {
      ...day,
      now,
      work: { ...day.work, [doctor.id]: { ...work, pause, stopped, scenario } },
    },
    doctor,
    visits,
    now,
  );
  const { current, counts, called } = queueProjection(visits, doctor.id);
  const disabled = offline || shift.unavailable;
  const lastKnown = t(
    "Last known · read only",
    "अंतिम जानकारी · केवल देखें",
    "शेवटची माहिती · फक्त पाहा",
  );
  const inaccessible = ["inactive", "unverified"].includes(shift.reason);
  const specialty =
    doctor.specialty === 1
      ? t("Dermatology", "त्वचा रोग", "त्वचारोग")
      : doctor.specialty === 2
        ? t("Ophthalmology", "नेत्र रोग", "नेत्र रोग")
        : doctor.specialty === 4
          ? t("Pediatrics", "बाल रोग", "बालरोग")
          : doctor.specialty === 0
            ? t("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक")
            : t("Cardiology", "हृदय रोग", "हृदयरोग");
  const pending = visits.filter(
    (v) => v.state === "completed" && !chart[v.id]?.final,
  );
  const follows = Object.values(chart).filter((v) => v.date);
  const attendance = [
    "attendance",
    "absent",
    "leave",
    "delay",
    "stale",
  ].includes(presence)
    ? reasons[presence]
    : t("Verified present", "उपस्थिति सत्यापित", "हजेरी पडताळली");
  const protect = () =>
    update((list) =>
      list.map((v) => (v.state === "held" ? { ...v, review: true } : v)),
    );
  useEffect(() => {
    if (offline) protect();
  }, [offline]);
  useEffect(() => {
    if (page !== "consultation") select("");
  }, [page]);
  function advance(n: number) {
    if (disabled) return;
    const next = advanceDay(day, n);
    setAll(next);
    setPause(work.pause);
    tick(now + n);
    const missed = called.find((v) =>
      next.some((x) => x.id === v.id && x.state === "missed"),
    );
    notify(missed ? { token: missed.token, action: "miss" } : undefined);
  }
  function act(v: Visit, action: Action) {
    if (disabled) return;
    const changed = doctorAction(
      visits,
      shift,
      v.id,
      action,
      now,
      current?.id ?? null,
      offline,
    );
    if (changed === visits) return;
    update(changed);
    if (shift.blocked && (action === "hold" || action === "defer")) protect();
    notify({ token: v.token, action });
    if (action === "finish" || action === "enter") {
      select("");
      if (pause && pause.start === undefined) {
        setPause({ ...pause, start: now });
        protect();
      }
    }
  }
  const props = { visits, shift, now, disabled, act };
  const event: Record<Action, string> = {
    finish: states.completed,
    enter: t(
      "Entry confirmed · cabin updated",
      "प्रवेश पुष्ट · कक्ष बदला",
      "प्रवेश निश्चित · कक्ष अद्ययावत",
    ),
    hold: states.held,
    defer: states.held,
    call: states.called,
    miss: states.missed,
    arrive: t("Present", "उपस्थित", "हजर"),
    recall: t(
      "Recalled · return verified",
      "पुनर्बुलावा · वापसी सत्यापित",
      "पुन्हा पुकारा · परतणे पडताळले",
    ),
    return: t("Return verified", "वापसी सत्यापित", "परत येणे पडताळले"),
  };
  const visit = visits.find((v) => v.id === selected) ?? current;
  function review(v: Visit) {
    select(v.id);
    location.hash = "consultation";
    window.scrollTo(0, 0);
  }
  const metrics = [
    [t("Confirmed today", "आज पुष्ट", "आज निश्चित"), shift.today],
    [states.completed, shift.completed],
    [states.waiting, counts.ready],
    [states.called, counts.called],
    [states.held, counts.held],
    [states.missed, counts.missed],
  ];
  const operating = ["overview", "assigned", "consultation"].includes(page);
  const limit = t("Capacity", "क्षमता", "क्षमता");
  const stoppedReason = project(
    {
      ...day,
      work: {
        ...day.work,
        [doctor.id]: { ...work, pause, stopped: false, scenario },
      },
    },
    doctor,
    visits,
    now,
  ).shift.booking;
  const canResume = stoppedReason === "open";
  const queued = pause && pause.start === undefined;
  const noForecast = offline || shift.estimate === null || !shift.waiting;
  const min = t("min", "मिनट", "मिनिटे");
  return (
    <div className="doctor stack">
      {page === "consultation" && !inaccessible && <Cabin {...props} />}
      <div className="doctor-line">
        <div>
          <strong>
            {doctor.name} · {specialty} · {cabin} {doctor.cabin}
          </strong>
          <small>
            {facility.name} ·{" "}
            {inaccessible
              ? reasons[shift.reason]
              : disabled
                ? lastKnown
                : attendance}{" "}
            · {clock(now)} IST
          </small>
        </div>
        <div className="row">
          <label>
            {t("Sample conditions", "नमूना स्थिति", "नमुना स्थिती")}
            <select
              disabled={offline}
              value={scenario}
              onChange={(e) => {
                const value = e.target.value;
                simulate(value);
                notify(undefined);
                select("");
                if (!["open", "full", "cutoff", "reduced"].includes(value))
                  protect();
              }}
            >
              {[
                "open",
                "attendance",
                "delay",
                "absent",
                "leave",
                "pending",
                "schedule",
                "closed",
                "restricted",
                "stale",
                "full",
                "reduced",
                "cutoff",
                "inactive",
                "unverified",
              ].map((x) => (
                <option key={x} value={x}>
                  {reasons[x]}
                </option>
              ))}
            </select>
          </label>
          {operating &&
            [1, 5, 30].map((n) => (
              <button
                key={n}
                disabled={disabled || now + n > config.hospitalClose}
                onClick={() => advance(n)}
              >
                +{n} {min}
              </button>
            ))}
        </div>
      </div>
      {inaccessible ? (
        <div className="exception">
          {reasons[shift.reason]} ·{" "}
          {t(
            "Contact hospital administration",
            "अस्पताल प्रशासन से संपर्क करें",
            "रुग्णालय प्रशासनाशी संपर्क करा",
          )}
          {stopped && (
            <button disabled>
              {t("Resume bookings", "बुकिंग फिर शुरू करें", "नोंदणी पुन्हा सुरू करा")}
            </button>
          )}
        </div>
      ) : (
        <>
          {offline && <p className="exception">{offlineText}</p>}
          {(operating || page === "schedule") && (
            <div className="panel doctor-line">
              <div>
                <strong>
                  {t("Bookings", "बुकिंग", "नोंदणी")} ·{" "}
                  {disabled ? lastKnown : reasons[shift.booking]}{" "}
                  {stopped &&
                    shift.booking !== "stopped" &&
                    " · " + reasons.stopped}
                </strong>
                <small>
                  {limit} · {Math.max(shift.today, shift.limit - shift.left)}/
                  {shift.limit} · {shift.left} {t("left", "शेष", "बाकी")} ·{" "}
                  {t("Cutoff", "सीमा", "मर्यादा")} {clock(config.cutoff)}
                </small>
                {day.hospitalPause && (
                  <small>
                    {t("Hospital break", "अस्पताल विराम", "रुग्णालय विश्रांती")} ·{" "}
                    {day.hospitalPause.start === undefined
                      ? t("After consultation", "परामर्श के बाद", "तपासणीनंतर")
                      : day.hospitalPause.duration === undefined
                        ? t(
                            "Indefinite break",
                            "अनिश्चित विराम",
                            "अनिश्चित विश्रांती",
                          )
                        : Math.max(
                            0,
                            day.hospitalPause.start +
                              day.hospitalPause.duration -
                              now,
                          ) +
                          " " +
                          t("min remaining", "मिनट बाकी", "मिनिटे बाकी")}
                  </small>
                )}
                {day.hospitalStopped && (
                  <small>
                    {t(
                      "Hospital-wide booking stop",
                      "अस्पताल-व्यापी बुकिंग रोक",
                      "रुग्णालय-व्यापी नोंदणी थांबवली",
                    )}
                  </small>
                )}
                {scenario === "full" && (
                  <small>
                    {t("Reserved", "आरक्षित", "राखीव")} ·{" "}
                    {Math.max(0, shift.limit - shift.today)}
                  </small>
                )}
              </div>
              <div className="row">
                <button
                  disabled={disabled || (stopped && !canResume)}
                  onClick={() => stop(!stopped)}
                >
                  {stopped
                    ? t(
                        "Resume bookings",
                        "बुकिंग फिर शुरू करें",
                        "नोंदणी पुन्हा सुरू करा",
                      )
                    : t("Stop bookings", "बुकिंग रोकें", "नोंदणी थांबवा")}
                </button>
                <BreakControl
                  pause={pause}
                  current={!!current}
                  disabled={disabled}
                  remaining={shift.breakLeft}
                  change={(p) => {
                    setPause(
                      p && p.start !== undefined ? { ...p, start: now } : p,
                    );
                    if (p && p.start !== undefined) protect();
                  }}
                />
              </div>
            </div>
          )}
          {operating && (
            <>
              <div className="doctor-line" role="status">
                <strong className={shift.blocked ? "exception" : "accepting"}>
                  {t("Admissions", "प्रवेश", "प्रवेश")} ·{" "}
                  {disabled
                    ? lastKnown
                    : queued
                      ? t("Break scheduled", "विराम तय", "विश्रांती नियोजित")
                      : shift.blocked || scenario === "delay"
                        ? reasons[shift.reason]
                        : reasons.open}
                </strong>
                {feedback && (
                  <span>
                    {feedback.token} · {event[feedback.action]}
                  </span>
                )}
                <small>
                  {t("Queue updated", "कतार अद्यतन", "रांग अद्ययावत")} ·{" "}
                  {clock(now)}
                </small>
              </div>
              {page !== "consultation" && <Cabin {...props} />}
              {queued && (
                <p className="paused">
                  {t(
                    "Finish the current visit to begin the break.",
                    "विराम के लिए वर्तमान मुलाकात समाप्त करें।",
                    "विश्रांतीसाठी सध्याची भेट संपवा.",
                  )}
                </p>
              )}
              {page !== "consultation" && (
                <>
                  <dl className="metrics">
                    {metrics.map(([label, n]) => (
                      <div key={label}>
                        <dt>{label}</dt>
                        <dd>{n}</dd>
                      </div>
                    ))}
                  </dl>
                  <div className="doctor-line">
                    <span>
                      {t(
                        "Estimated queue clearance",
                        "कतार समाप्ति का अनुमान",
                        "रांग संपण्याचा अंदाज",
                      )}{" "}
                      ·{" "}
                      {noForecast
                        ? "—"
                        : shift.estimate +
                          "–" +
                          (shift.estimate! + 15) +
                          " " +
                          min}
                    </span>
                    <a href="#consultation">
                      {t("Pending documentation", "लंबित दस्तावेज़", "प्रलंबित नोंदी")}{" "}
                      · {pending.length}
                    </a>
                    <a href="#followups">
                      {t("Follow-ups", "अगली मुलाकातें", "पुढील भेटी")} ·{" "}
                      {follows.filter((x) => !x.done).length}
                    </a>
                  </div>
                  {shift.active && (
                    <p>
                      {t(
                        "Tell waiting patients admissions will resume after the break.",
                        "रोगियों को बताएँ कि प्रवेश विराम के बाद शुरू होगा।",
                        "रुग्णांना सांगा की विश्रांतीनंतर प्रवेश सुरू होतील.",
                      )}
                    </p>
                  )}
                  {page === "assigned" ? (
                    <>
                      {!shift.blocked && called[0]?.called !== undefined && (
                        <button
                          disabled={disabled}
                          onClick={() => advance(callDeadline(called[0]) - now)}
                        >
                          {t(
                            "Advance sample clock to grace end and mark missed",
                            "नमूना समय प्रतीक्षा के अंत तक बढ़ाएँ और बारी छूटी दर्ज करें",
                            "नमुना वेळ प्रतीक्षा संपेपर्यंत वाढवा व क्रम चुकला नोंदवा",
                          )}{" "}
                          · {clock(callDeadline(called[0]))}
                        </button>
                      )}
                      <DoctorQueue {...props} />
                    </>
                  ) : (
                    <div className="panel doctor-line">
                      <div>
                        <strong>
                          {t("Queue review", "कतार समीक्षा", "रांग पुनरावलोकन")}
                        </strong>
                        {states.missed} · {counts.missed} · {states.held} ·{" "}
                        {counts.held}
                      </div>
                      <a className="action primary" href="#assigned">
                        {t(
                          "Manage my queue",
                          "मेरी कतार संभालें",
                          "माझी रांग हाताळा",
                        )}
                      </a>
                    </div>
                  )}
                </>
              )}
            </>
          )}
          {page === "consultation" && (
            <>
              {current && visit === current && (
                <PatientContext key={current.id} visit={current} />
              )}
              {selected && current && selected !== current.id && (
                <button onClick={() => select("")}>
                  {t(
                    "Return to current patient",
                    "वर्तमान रोगी पर लौटें",
                    "सध्याच्या रुग्णाकडे परत जा",
                  )}{" "}
                  · {current.token}
                </button>
              )}
              <div className="doctor-columns">
                {visit && (
                  <Editor
                    key={visit.id}
                    visit={visit}
                    entry={chart[visit.id] ?? {}}
                    disabled={disabled}
                    save={(patch) => {
                      if (!disabled)
                        record((old) => ({
                          ...old,
                          [visit.id]: { ...old[visit.id], ...patch },
                        }));
                    }}
                  />
                )}
                <VisitList
                  visits={visits}
                  chart={chart}
                  review={review}
                  mode="pending"
                />
              </div>
            </>
          )}
          {(page === "visits" || page === "followups") && (
            <VisitList
              key={page}
              visits={visits}
              chart={chart}
              review={review}
              mode={page}
            />
          )}
          {page === "schedule" && (
            <Schedule
              shift={shift}
              requests={requests}
              update={leave}
              disabled={disabled}
            />
          )}
          {page === "personal" && (
            <Reports
              {...{ visits, metrics, attendance, breakMinutes, shift }}
              followups={follows.length}
            />
          )}
          {page === "profile" && (
            <section className="panel stack">
              <h2>
                {t(
                  "Approved public profile",
                  "स्वीकृत सार्वजनिक प्रोफ़ाइल",
                  "मंजूर सार्वजनिक परिचय",
                )}
              </h2>
              <strong>
                {doctor.name} · {specialty} ·{" "}
                {doctor.specialty === 1
                  ? t("Dermatology", "त्वचा रोग", "त्वचारोग")
                  : doctor.specialty === 2
                    ? t("Ophthalmology", "नेत्र रोग", "नेत्र रोग")
                    : doctor.specialty === 4
                      ? t("Pediatrics", "बाल रोग", "बालरोग")
                      : doctor.specialty === 0
                        ? "MBBS, MD"
                        : "MBBS, DM"}
              </strong>
              <p>
                {t(
                  "Professionally verified · 12 years of experience",
                  "पेशेवर सत्यापित · 12 वर्ष अनुभव",
                  "व्यावसायिक पडताळणी पूर्ण · १२ वर्षांचा अनुभव",
                )}
              </p>
              <p>
                {t("Consultation languages", "परामर्श भाषाएँ", "तपासणी भाषा")} ·
                English, हिन्दी, मराठी
              </p>
              <p>
                {facility.name} · {cabin} {doctor.cabin}
              </p>
              <small>
                {t(
                  "Publication requires confirmed experience and languages. Contact administration to request changes.",
                  "प्रकाशन के लिए अनुभव और भाषाएँ सत्यापित हों। बदलाव के लिए प्रशासन से संपर्क करें।",
                  "प्रकाशनासाठी अनुभव आणि भाषा पडताळणे आवश्यक. बदलांसाठी प्रशासनाशी संपर्क करा.",
                )}
              </small>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function Reports({
  visits,
  metrics,
  attendance,
  breakMinutes,
  shift,
  followups,
}: {
  visits: Visit[];
  metrics: (string | number)[][];
  attendance: string;
  breakMinutes: number;
  shift: ReturnType<typeof doctorShift>;
  followups: number;
}) {
  const { t } = useLabels();
  const [date, pick] = useState("2026-12-13");
  const durations = visits
    .flatMap((v) => (v.elapsed === undefined ? [] : [v.elapsed]))
    .sort((a, b) => a - b);
  const length = durations.length;
  const median =
    (durations[Math.floor((length - 1) / 2)] +
      durations[Math.floor(length / 2)]) /
    2;
  const stats = [
    [
      t("Queue clearance (min)", "कतार समाप्ति (मिनट)", "रांग संपणे (मिनिटे)"),
      shift.estimate === null || !shift.waiting
        ? "—"
        : shift.estimate + "–" + (shift.estimate + 15),
    ],
    [
      t("Hold events", "होल्ड घटनाएँ", "होल्ड नोंदी"),
      visits.reduce((total, v) => total + (v.holdHistory?.length ?? 0), 0),
    ],
    [
      t("Recalls", "पुनर्बुलावे", "पुन्हा पुकारे"),
      visits.reduce((total, v) => total + (v.recalls ?? 0), 0),
    ],
    ...metrics,
    [
      t("Mean duration (min)", "औसत अवधि (मिनट)", "सरासरी वेळ (मिनिटे)"),
      length ? (durations.reduce((a, b) => a + b, 0) / length).toFixed(1) : "—",
    ],
    [
      t("Median duration (min)", "मध्य अवधि (मिनट)", "मध्य वेळ (मिनिटे)"),
      length ? median : "—",
    ],
    [
      t("Verified returns", "सत्यापित वापसी", "पडताळलेले पुनरागमन"),
      visits.reduce((n, v) => n + (v.returnHistory?.length ?? 0), 0),
    ],
    [
      t("No-shows", "अनुपस्थित", "गैरहजर"),
      visits.filter((v) => v.state === "cancelled" && v.hold !== undefined)
        .length,
    ],
    [
      t("Capacity", "क्षमता", "क्षमता"),
      Math.max(shift.today, shift.limit - shift.left) + "/" + shift.limit,
    ],
    [t("Break (min)", "विराम (मिनट)", "विश्रांती (मिनिटे)"), breakMinutes],
    [t("Follow-ups", "अगली मुलाकातें", "पुढील भेटी"), followups],
  ];
  return (
    <section className="panel stack">
      <label>
        {t("Report date", "रिपोर्ट तारीख", "अहवाल तारीख")}
        <input
          type="date"
          max="2026-12-13"
          value={date}
          onChange={(e) => pick(e.target.value)}
        />
      </label>
      {date === "2026-12-13" ? (
        <>
          <p>{attendance}</p>
          <dl className="facts">
            {stats.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <details>
            <summary>
              {t("Export preview", "निर्यात नमूना", "निर्यात नमुना")}
            </summary>
            <p>
              {date} · {shift.name}
            </p>
            {stats.map(([k, v]) => (
              <p key={k}>
                {k} · {v}
              </p>
            ))}
          </details>
        </>
      ) : (
        <p>
          {t(
            "No sample for this date",
            "इस दिन का नमूना नहीं",
            "या दिवसाचा नमुना नाही",
          )}
        </p>
      )}
    </section>
  );
}
