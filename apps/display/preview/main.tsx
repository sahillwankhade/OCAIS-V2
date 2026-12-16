import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { useStation } from "../../shared/preview/controls";
import { time } from "../../shared/preview/station";
import {
  accept,
  assignments,
  call,
  calledSnapshot,
  phrase,
  project,
  recall,
  snapshot,
  type Call,
} from "./board";
import "./board.css";
const languages = ["en-IN", "hi-IN", "mr-IN"];
const eventKey = "ocais:display:sample:Hospital-A:3";
function previous() {
  try {
    const id = sessionStorage.getItem(eventKey);
    return id === call.id || id === recall.id ? id : "";
  } catch {
    return "";
  }
}
function remember(id: string) {
  try {
    sessionStorage.setItem(eventKey, id);
  } catch {
    /* No persistence required for a silent snapshot. */
  }
}
function Display() {
  const { s, t, lang, live, header, refresh, controls, status } =
    useStation("display");
  const [scope, S] = useState("all"),
    [restriction, R] = useState(0),
    [until, U] = useState(0),
    [rows, setRows] = useState(() =>
      previous() ? calledSnapshot() : snapshot(),
    ),
    [sound, enable] = useState(false),
    [volume, V] = useState(80),
    [fallback, F] = useState(false),
    [eventId, E] = useState(previous);
  const seen = useRef(new Set<string>(eventId ? [call.id, eventId] : []));
  const channels = project(s, rows, scope);
  const cabin = t("Cabin", "कक्ष", "कक्ष");
  const departments = [
    t("General medicine", "सामान्य चिकित्सा", "सामान्य औषधोपचार"),
    t("Paediatrics", "बाल चिकित्सा", "बालरोग"),
    t("Orthopaedics", "अस्थि रोग", "अस्थिरोग"),
  ];
  const conditions = [
    t("Normal service", "सामान्य सेवा", "नियमित सेवा"),
    t("Doctor break", "डॉक्टर का विराम", "डॉक्टरांची विश्रांती"),
    t("Hospital break", "अस्पताल का विराम", "रुग्णालयाची विश्रांती"),
    t("Indefinite break", "अनिश्चित विराम", "अनिश्चित विश्रांती"),
    t("Bookings stopped", "बुकिंग बंद", "नोंदणी थांबली"),
    t("Doctor absent", "डॉक्टर अनुपस्थित", "डॉक्टर अनुपस्थित"),
    t("Hospital closed", "अस्पताल बंद", "रुग्णालय बंद"),
  ];
  const paused = (a: string) =>
    [2, 3, 6].includes(restriction) ||
    (a === "A" && [1, 5].includes(restriction));
  const visible = channels.some((a) => a.assignment === "A") && !paused("A");
  useEffect(() => {
    if (restriction !== 1 && restriction !== 2) return;
    const timer = setTimeout(() => R(0), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [restriction, until]);
  useEffect(
    () => () => window.speechSynthesis?.cancel(),
    [sound, scope, lang, s.revision, restriction],
  );
  function receive(event: Call) {
    if (!visible || !live) return;
    const next = calledSnapshot();
    const channel = accept(s, next, scope, event, seen.current);
    if (!channel) return;
    setRows(next);
    remember(event.id);
    E(event.id);
    if (!sound) return;
    F(true);
    try {
      const voice = window.speechSynthesis
        .getVoices()
        .find(
          (v) =>
            v.localService &&
            v.lang.split(/[-_]/)[0] === languages[lang].slice(0, 2),
        );
      if (!voice) {
        F(true);
        return;
      }
      const speech = new SpeechSynthesisUtterance(
        phrase(lang, event.token, channel.cabin),
      );
      speech.voice = voice;
      speech.lang = languages[lang];
      speech.volume = volume / 100;
      speech.onerror = () => F(true);
      speech.onstart = () => F(false);
      window.speechSynthesis.speak(speech);
    } catch {
      F(true);
    }
  }
  const labels = [
    t("Consulting", "परामर्श जारी", "तपासणी सुरू"),
    t("Called", "बुलाया गया", "पुकारले"),
    t("Up next", "आगामी", "पुढील क्रमांक"),
  ];
  const options = [
    [
      "solo",
      t("Single-doctor clinic", "एक डॉक्टर का क्लिनिक", "एक डॉक्टर असलेला दवाखाना"),
    ],
    ["all", t("Entire hospital", "पूरा अस्पताल", "संपूर्ण रुग्णालय")],
    ...assignments.flatMap((a) => [
      [a.assignment, a.doctor],
      ["dept" + a.department, departments[a.department]],
      ["cabin" + a.cabin, cabin + " " + a.cabin],
    ]),
  ];
  const scenario =
    restriction === 1 || restriction === 2
      ? conditions[restriction] +
        " · " +
        t("Until", "तक", "पर्यंत") +
        " " +
        time(until)
      : conditions[restriction];
  return (
    <div className="oc kiosk display">
      {header}
      <main>
        <div className="title">
          <h1>{t("Waiting room", "प्रतीक्षालय", "प्रतीक्षा कक्ष")}</h1>
          <span>{t("Synthetic preview", "नमूना", "नमुना")}</span>
        </div>
        {!live ? (
          <div className="notice" role="alert">
            <h2>{status}</h2>
            <p>
              {t(
                "Calls hidden. Please check with reception.",
                "बुलावे छिपे हैं। रिसेप्शन से पूछें।",
                "क्रमांक लपवले आहेत. स्वागत कक्षात विचारा.",
              )}
            </p>
            {s.status === "active" && (
              <button
                onClick={() => {
                  if (!navigator.onLine) return;
                  setRows(calledSnapshot());
                  seen.current.add(call.id);
                  remember(seen.current.has(recall.id) ? recall.id : call.id);
                  E(seen.current.has(recall.id) ? recall.id : call.id);
                  refresh();
                }}
              >
                {t(
                  "Reconnect and refresh",
                  "फिर जोड़ें और अपडेट करें",
                  "पुन्हा जोडा आणि अद्ययावत करा",
                )}
              </button>
            )}
          </div>
        ) : (
          <section
            className={"board " + (channels.length === 1 ? "single" : "")}
            aria-label={t("Public queue", "सार्वजनिक कतार", "सार्वजनिक रांग")}
          >
            {channels.map((a) => (
              <article key={a.assignment}>
                <div className="identity">
                  <h2>
                    {cabin} {a.cabin}
                  </h2>
                  <b>{a.doctor}</b>
                  <p>{departments[a.department]}</p>
                </div>
                <div>
                  <span>{labels[0]}</span>
                  <strong>{a.current || "—"}</strong>
                </div>
                <div className="called" aria-live="polite" aria-atomic="true">
                  <span>{labels[1]}</span>
                  <strong>
                    {paused(a.assignment) ? "—" : a.called || "—"}
                  </strong>
                </div>
                <div className="next">
                  {paused(a.assignment) ? (
                    <b>{scenario}</b>
                  ) : (
                    <>
                      <span>{labels[2]}</span>
                      <div>
                        {a.upcoming.map((x) => (
                          <b key={x}>{x}</b>
                        ))}
                      </div>
                      {restriction === 4 && <small>{scenario}</small>}
                    </>
                  )}
                </div>
              </article>
            ))}
          </section>
        )}
        <div className="toolbar tools">
          <label>
            {t("View", "दृश्य", "दृश्य")}
            <select value={scope} onChange={(e) => S(e.target.value)}>
              {options.map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={!live && !sound}
            aria-pressed={sound}
            onClick={() => {
              enable(!sound);
              F(
                !sound &&
                  !window.speechSynthesis
                    ?.getVoices()
                    .some(
                      (v) =>
                        v.localService &&
                        v.lang.startsWith(languages[lang].slice(0, 2)),
                    ),
              );
            }}
          >
            {sound
              ? t("Disable sound", "ध्वनि बंद करें", "आवाज बंद करा")
              : t("Enable sound", "ध्वनि चालू करें", "आवाज सुरू करा")}
          </button>
          {sound && (
            <label>
              {t("Volume", "आवाज़", "आवाज")} {volume}%
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => V(+e.target.value)}
              />
            </label>
          )}
          {sound && fallback && (
            <span role="status">
              {t(
                "Audio unavailable · Follow the screen",
                "आवाज़ उपलब्ध नहीं · स्क्रीन देखें",
                "आवाज उपलब्ध नाही · पडदा पाहा",
              )}
            </span>
          )}
        </div>
        {controls(
          <>
            <div className="tools">
              <label>
                {t("Service scenario", "सेवा की स्थिति", "सेवेची स्थिती")}
                <select
                  disabled={!live}
                  value={restriction}
                  onChange={(e) => {
                    R(+e.target.value);
                    U(Date.now() + 900000);
                  }}
                >
                  {conditions.map((x, i) => (
                    <option key={i} value={i}>
                      {x}
                      {i === 1 || i === 5 ? " · Dr A" : ""}
                    </option>
                  ))}
                </select>
              </label>
              <button
                disabled={!visible || !!eventId}
                onClick={() => receive(call)}
              >
                {t("Receive new call", "नया बुलावा", "नवीन पुकारा")}
              </button>
              <button
                disabled={!visible || !eventId}
                onClick={() => receive(eventId === call.id ? call : recall)}
              >
                {t("Repeat event", "घटना दोहराएँ", "घटना पुन्हा दाखवा")}
              </button>
              <button
                disabled={!visible || eventId !== call.id}
                onClick={() => receive(recall)}
              >
                {t(
                  "Receive verified recall",
                  "सत्यापित पुनः बुलावा",
                  "पडताळलेला पुन्हा पुकारा",
                )}
              </button>
            </div>
            <p>
              {t(
                "Sample events for cabin 3. Sound follows the selected language and requires a local voice.",
                "कक्ष ३ के नमूने। ध्वनि के लिए चुनी भाषा की स्थानीय आवाज़ चाहिए।",
                "कक्ष ३ चे नमुने. आवाजासाठी निवडलेल्या भाषेतील स्थानिक आवाज हवा.",
              )}
            </p>
          </>,
        )}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Display />);
