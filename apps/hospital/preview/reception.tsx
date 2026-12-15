import { Clinic, useClinicRecord } from "./clinic";
import { project, advanceDay } from "./projection";

import {
  transition,
  actionReason,
  useReasons,
  type Action,
} from "./operations";
import { useContext, useEffect, useRef, useState } from "react";
import { Icon } from "@ocaise/ui/src/icons";
import { Overview, type Facility } from "./overview";
import { Identify } from "./identify";
import { Payment } from "./payment";
import { Records, Ticket, Documents } from "./records";
import { OperationControls } from "./schedule";
import {
  active,
  eligible,
  reference,
  tokenText,
  useLabels,
  type Person,
  type Visit,
} from "./visits";

export function Reception({
  actor,
  page,
  facility,
  offline,
}: {
  actor: string;
  page: string;
  facility: Facility;
  offline: boolean;
}) {
  const {
    t,
    links,
    doctor,
    cabin,
    upgrade,
    offline: offlineText,
  } = useLabels();
  const day = useContext(Clinic);
  const [raw, setVisits] = useClinicRecord("visits", () => day.visits);
  const visits = raw.map((v) => ({
    ...v,
    own: v.creator === actor,
    documented: !!day.work[v.assignment].chart?.[v.id]?.final,
    checkedHere: v.checkedBy === actor,
  }));
  useEffect(() => {
    function outage() {
      setVisits((list) =>
        list.map((v) => (v.state === "held" ? { ...v, review: true } : v)),
      );
    }
    window.addEventListener("offline", outage);
    return () => window.removeEventListener("offline", outage);
  }, []);
  const pending = day.checkout?.actor === actor ? day.checkout : undefined;
  const foreign = !!day.checkout && !pending;
  const [person, select] = useState<Person | undefined>(pending?.person);
  const [assignment, setAssignment] = useState(
    pending?.assignment ?? facility.doctors.find((d) => !d.paused)!.id,
  );
  const [verified, verify] = useState(!!pending),
    [paid, setPaid] = useState(!!pending),
    [locked, lock] = useState(!!pending);
  const [target, setTarget] = useState(pending?.target ?? ""),
    [selected, setSelected] = useState(""),
    [confirmed, setConfirmed] = useState("");
  const [lost, setLost] = useState(false),
    [attempt, setAttempt] = useClinicRecord("attempt", () => 1);
  const [now, setNow] = useClinicRecord("now", () => 0);
  const [feedback, setFeedback] = useState("");
  const reasons = useReasons();
  const [deadline, setDeadline] = useState<number | undefined>(
    pending?.deadline,
  );
  function checkout(value: boolean, response = "") {
    if (day) {
      if (value && person)
        day.checkout = {
          actor,
          assignment,
          person,
          target,
          deadline: deadline ?? now + 5,
          response,
        };
      else if (!foreign) delete day.checkout;
    }
    lock(value);
    setDeadline(value ? (deadline ?? now + 5) : undefined);
  }

  const fulfilled = useRef(false);
  const intent =
    "DEMO-" + facility.name.slice(-1) + "-" + String(attempt).padStart(3, "0");
  const current = visits.find((v) => v.id === target);
  const result = visits.find((v) => v.id === confirmed);
  const cash = visits.filter((v) => v.own && v.method === "cash");
  const doctors = facility.doctors.map(
    (doc) => project(day, doc, visits, now, actor).shift,
  );
  const d = doctors.find((doc) => doc.id === assignment)!;
  const condition = d.scenario;
  function simulate(name: string, reason: string) {
    if (offline) return;
    const affected =
      reason === "closed" ? facility.doctors.map((x) => x.id) : [name];
    const w = day.work[name];
    if (reason === "closed") day.closed = true;
    else if (reason === "stopped") w.stopped = true;
    else if (reason === "open" && day.closed) day.closed = false;
    else if (reason === "open" && w.stopped) w.stopped = false;
    else {
      w.scenario = ["timed", "indefinite"].includes(reason) ? "open" : reason;
      if (reason === "timed" || reason === "indefinite")
        w.pause = { start: now, duration: reason === "timed" ? 10 : undefined };
      else if (reason === "open") w.pause = undefined;
    }
    setFeedback("");
    setVisits((list) => list.slice());
    if (!["open", "stopped", "full", "reduced", "cutoff"].includes(reason))
      setVisits((list) =>
        list.map((v) =>
          affected.includes(v.assignment) && v.state === "held"
            ? { ...v, review: true }
            : v,
        ),
      );
  }
  function advance(minutes: number) {
    if (offline) return;
    setVisits(advanceDay(day, minutes));
    setNow(now + minutes);
  }
  function act(id: string, action: Action) {
    if (offline || (locked && target === id)) return;
    const row = visits.find((v) => v.id === id);
    const doc = doctors.find((x) => x.id === row?.assignment);
    if (!row || !doc || doc.unavailable || day.checkout?.target === id) return;
    if (actionReason(visits, id, action, now, doc.blocked) !== "allowed") {
      setFeedback(
        t(
          "Action unavailable. The queue changed; review the patient state.",
          "कार्रवाई उपलब्ध नहीं। कतार बदल गई; रोगी की स्थिति फिर जाँचें।",
          "कृती उपलब्ध नाही. रांग बदलली; रुग्णाची स्थिती पुन्हा तपासा.",
        ),
      );
      return;
    }
    const w = day.work[doc.id];
    if (action === "finish" && w.pause && w.pause.start === undefined)
      w.pause = { ...w.pause, start: now };
    setVisits((list) =>
      transition(list, id, action, now, doc.blocked, doc.grace, actor).map(
        (v) =>
          v.assignment === doc.id && doc.blocked && v.state === "held"
            ? { ...v, review: true }
            : v,
      ),
    );
    const messages: Record<Action, string> = {
      arrive: t(
        "Arrival recorded. The visit keeps its original token and payment.",
        "उपस्थिति दर्ज हुई। मुलाकात का मूल टोकन और भुगतान सुरक्षित है।",
        "हजेरी नोंदली. भेटीचे मूळ टोकन व भरणा जपले आहे.",
      ),
      recall: t(
        "Presence verified. The missed visit is restored by verified return order.",
        "उपस्थिति सत्यापित। छूटी मुलाकात सत्यापित वापसी क्रम में बहाल है।",
        "हजेरी पडताळली. चुकलेली भेट पडताळलेल्या परतीच्या क्रमाने पुन्हा सुरू आहे.",
      ),
      call: t(
        "Call started. Grace ends automatically.",
        "बुलावा शुरू। प्रतीक्षा अपने आप समाप्त होगी।",
        "पुकारा सुरू. प्रतीक्षा स्वतः संपेल.",
      ),
      miss: t(
        "Patient marked missed. Verified recall remains available.",
        "रोगी बारी छूटी के रूप में दर्ज। सत्यापित पुनर्बुलावा उपलब्ध है।",
        "रुग्ण क्रम चुकलेला नोंदवला. पडताळलेला पुन्हा पुकारा उपलब्ध आहे.",
      ),
      hold: t(
        "Patient placed on Hold.",
        "रोगी होल्ड पर रखा गया।",
        "रुग्ण होल्डवर ठेवला.",
      ),
      defer: t(
        "Patient deferral placed on Hold.",
        "रोगी की प्रतीक्षा होल्ड पर रखी गई।",
        "रुग्णाची विनंती होल्डवर ठेवली.",
      ),
      return: t(
        "Return verified. The patient is ready in verified return order.",
        "वापसी सत्यापित। रोगी सत्यापित वापसी क्रम में तैयार है।",
        "परत येणे पडताळले. रुग्ण पडताळलेल्या परतीच्या क्रमाने तयार आहे.",
      ),
      enter: t(
        "Entry confirmed. The cabin handover is complete.",
        "प्रवेश की पुष्टि। कक्ष हस्तांतरण पूर्ण।",
        "प्रवेश पुष्टी. कक्ष हस्तांतरण पूर्ण.",
      ),
      finish: t("Consultation finished.", "परामर्श समाप्त।", "तपासणी पूर्ण."),
    };
    setFeedback(row.token + " · " + messages[action]);
  }
  const duplicate = visits.some(
    (v) =>
      active(v) && v.person.id === person?.id && v.assignment === assignment,
  );

  const ok =
    !!person &&
    verified &&
    !offline &&
    !foreign &&
    !d.unavailable &&
    (current ? eligible(current) : !duplicate && d.booking === "open");
  const summary =
    (person?.name ?? "—") + " · " + d.name + " · " + cabin + " " + d.cabin;
  function start(p?: Person, visit?: Visit) {
    if (locked || foreign || (visit && !eligible(visit))) return;
    setAttempt((a) => a + 1);
    fulfilled.current = false;
    select(p);
    verify(false);
    setPaid(!!visit);
    setConfirmed("");
    setLost(false);
    setTarget(visit?.id ?? "");

    if (visit) setAssignment(visit.assignment);
    location.hash = "booking";
  }
  function commit(method: Visit["method"], lostResponse = false) {
    if (
      !ok ||
      !person ||
      fulfilled.current ||
      (method === "cash" && (!facility.collector || locked)) ||
      (method === "upi" &&
        (!locked || deadline === undefined || now >= deadline)) ||
      paid !== (method !== "regular")
    )
      return;
    fulfilled.current = true;
    const token =
      current?.token ??
      tokenText(
        1 +
          Math.max(
            0,
            ...visits
              .filter((v) => v.assignment === assignment)
              .map((v) => Number(v.token)),
          ),
      );
    const base: Visit = current ?? {
      id: reference(assignment, token),
      token,
      person,
      doctor: d.name,
      assignment,
      arrived: false,
      state: "waiting",
      method: "regular",
      own: true,
    };
    const next = {
      ...base,
      creator: actor,
      method,
      own: true,
      upgrade: !!current,
      intent,
      remitted: false,
    };
    setVisits((list) =>
      current
        ? list.map((v) => (v.id === current.id ? next : v))
        : [next, ...list],
    );
    setConfirmed(next.id);
    setSelected(next.id);
    setLost(lostResponse);
    checkout(false);
  }
  function arrive(id: string) {
    if (offline) return;
    act(id, "arrive");
  }
  const openDocument = (id: string) => {
    setSelected(id);
    location.hash = "slips";
  };
  const booking = page === "booking";
  const identify = (
    <Identify
      visits={visits}
      offline={offline || locked || foreign}
      choose={(p) => start(p)}
    />
  );
  const special = [
    t("General medicine", "सामान्य चिकित्सा", "सामान्य वैद्यक"),
    t("Dermatology", "त्वचा रोग", "त्वचारोग"),
    t("Ophthalmology", "नेत्र रोग", "नेत्ररोग"),
    t("Cardiology", "हृदय रोग", "हृदयरोग"),
    t("Pediatrics", "बाल रोग", "बालरोग"),
  ];
  return (
    <div className="desk stack">
      {foreign && (
        <p role="status">
          {t(
            "Another desk has an unresolved checkout. Resume with the original identity.",
            "दूसरे काउंटर पर भुगतान लंबित है।",
            "दुसऱ्या काउंटरवर पेमेंट प्रलंबित आहे.",
          )}
        </p>
      )}
      {offline && <p role="alert">{offlineText}</p>}
      {locked && !booking && (
        <a className="action secondary" href="#booking">
          {t(
            "Unresolved checkout · resume",
            "भुगतान अधूरा · फिर खोलें",
            "भरणा अपूर्ण · पुन्हा उघडा",
          )}{" "}
          · {intent}
        </a>
      )}
      {page === "overview" && (
        <Overview
          facility={{ ...facility, doctors }}
          role="receptionist"
          staff={facility.receptionist}
          collector={facility.collector}
          cashCount={cash.length}
          held={doctors.reduce((n, x) => n + x.held, 0)}
          availability={doctors.map((x) => ({
            open: !offline && x.booking === "open",
            label: offline
              ? reasons.stale
              : reasons[x.booking] + " · " + x.left + "/" + x.limit,
          }))}
          activity={visits.filter((v) => v.own || v.checkedHere).length}
        />
      )}
      {page === "lookup" && identify}
      {booking &&
        result &&
        (lost ? (
          <div className="panel stack">
            <h2>
              {t(
                "Response lost · do not collect again",
                "उत्तर खो गया · दोबारा न लें",
                "उत्तर हरवले · पुन्हा घेऊ नका",
              )}
            </h2>
            <button
              className="primary"
              disabled={offline}
              onClick={() => setLost(false)}
            >
              {t(
                "Recover existing result",
                "मौजूदा परिणाम देखें",
                "आधीचा निकाल पाहा",
              )}
            </button>
          </div>
        ) : (
          <>
            <Ticket visit={result} facility={facility} />
            <div className="shortcuts">
              <button
                className="primary"
                onClick={() => openDocument(result.id)}
              >
                <Icon name="receipt" />
                {t("Print documents", "दस्तावेज़ छापें", "दस्तऐवज छापा")}
              </button>
              <a className="action secondary" href="#visits">
                {t("Today’s visits", "आज की मुलाकातें", "आजच्या भेटी")}
              </a>
              <a className="action secondary" href="#queue">
                {t("View queue", "कतार देखें", "रांग पाहा")}
              </a>
              <button onClick={() => start()}>
                {t("Start another booking", "दूसरी बुकिंग", "पुढील नोंदणी")}
              </button>
            </div>
          </>
        ))}
      {!result && (booking || locked || person) && (
        <div hidden={!booking}>
          <div className="booking-grid">
            <div className="stack">
              {!person ? (
                identify
              ) : (
                <section className="panel stack">
                  <div className="bar">
                    <h2>
                      {person.name} · {person.id}
                    </h2>
                    <button
                      className="quiet"
                      disabled={locked}
                      onClick={() => start()}
                    >
                      {t("Change", "बदलें", "बदला")}
                    </button>
                  </div>
                  <span>{links[person.link]}</span>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={verified}
                      disabled={locked}
                      onChange={(e) => verify(e.target.checked)}
                    />
                    {t(
                      "Identity, consent and beneficiary authority checked in person",
                      "पहचान, सहमति और लाभार्थी अधिकार सामने जाँचे",
                      "ओळख, संमती व लाभार्थी अधिकार प्रत्यक्ष तपासले",
                    )}
                  </label>
                </section>
              )}
              {!current && (
                <section className="panel stack">
                  <h2>
                    {doctor} · {t("Today", "आज", "आज")}
                  </h2>
                  {doctors.map((item) => (
                    <label className="choice" key={item.name}>
                      <input
                        type="radio"
                        name="assignment"
                        checked={assignment === item.id}
                        disabled={locked || item.paused}
                        onChange={() => setAssignment(item.id)}
                      />
                      <span>
                        <strong>
                          {item.name} · {special[item.specialty]}
                        </strong>
                        <small>
                          {cabin} {item.cabin} · {item.waiting}{" "}
                          {t("waiting", "प्रतीक्षा में", "प्रतीक्षेत")}
                        </small>
                      </span>
                      <span
                        className={
                          item.booking !== "open" ? "paused" : "accepting"
                        }
                      >
                        {offline ? reasons.stale : reasons[item.booking]} ·{" "}
                        {item.left}/{item.limit} {t("left", "शेष", "बाकी")}
                        {item.delay > 0 && (
                          <small>{reasons[item.reason]}</small>
                        )}
                      </span>
                    </label>
                  ))}
                  <small>
                    {t("Sample estimate", "नमूना अनुमान", "नमुना अंदाज")} ·{" "}
                    {offline || d.estimate === null
                      ? "—"
                      : d.estimate + "–" + (15 + d.estimate)}{" "}
                    {t("min", "मिनट", "मिनिटे")}
                  </small>
                  <details>
                    <summary>
                      {t("Sample availability", "नमूना उपलब्धता", "नमुना उपलब्धता")}
                    </summary>
                    <select
                      aria-label={t("Availability", "उपलब्धता", "उपलब्धता")}
                      value={condition}
                      disabled={offline || locked}
                      onChange={(e) => simulate(assignment, e.target.value)}
                    >
                      {Object.entries(reasons)
                        .filter(([k]) => k !== "paused" && k !== "queued")
                        .map(([k, label]) => (
                          <option value={k} key={k}>
                            {label}
                          </option>
                        ))}
                    </select>
                  </details>
                </section>
              )}
            </div>
            <section className="panel stack review">
              <h2>
                {current
                  ? upgrade
                  : t("Walk-in booking", "वॉक-इन बुकिंग", "प्रत्यक्ष नोंदणी")}
              </h2>
              {current ? (
                <strong>
                  {current.id} · {current.token}
                </strong>
              ) : (
                <div className="methods">
                  <button
                    disabled={locked}
                    aria-pressed={!paid}
                    onClick={() => setPaid(false)}
                  >
                    {t("Regular", "सामान्य", "सामान्य")} · ₹0
                  </button>
                  <button
                    disabled={locked}
                    aria-pressed={paid}
                    onClick={() => setPaid(true)}
                  >
                    {t("Paid", "सशुल्क", "सशुल्क")} · ₹20
                  </button>
                </div>
              )}
              <p>
                {paid
                  ? t(
                      "Private tracking and alerts after verified association. Taxes included.",
                      "सत्यापित लिंक के बाद निजी ट्रैकिंग और अलर्ट। कर शामिल।",
                      "पडताळलेल्या जोडणीनंतर खाजगी ट्रॅकिंग व सूचना. कर समाविष्ट.",
                    )
                  : t(
                      "Token slip, manual arrival and public calls. No private tracking.",
                      "पर्ची, मैनुअल उपस्थिति और सार्वजनिक बुलावा। निजी ट्रैकिंग नहीं।",
                      "चिठ्ठी, प्रत्यक्ष हजेरी व जाहीर पुकारा. खाजगी ट्रॅकिंग नाही.",
                    )}
              </p>
              <small>
                {t(
                  "One fair queue. Payment never changes priority.",
                  "एक कतार। भुगतान से प्राथमिकता नहीं बदलती।",
                  "एकच रांग. शुल्काने प्राधान्य बदलत नाही.",
                )}
              </small>
              <div className="bar total">
                <strong>
                  {t("OCAIS service fee", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")}
                </strong>
                <b>{paid ? "₹20.00" : "₹0"}</b>
              </div>
              {paid && (
                <small>
                  {t(
                    "No refund for voluntary cancellation or no-show.",
                    "स्वैच्छिक रद्दीकरण या अनुपस्थिति पर वापसी नहीं।",
                    "स्वेच्छेने रद्द केल्यास किंवा गैरहजेरीत परतावा नाही.",
                  )}
                </small>
              )}
              {!ok && !locked ? (
                <p className="exception" role="status">
                  {offline
                    ? offlineText
                    : duplicate && !current
                      ? t(
                          "Active visit already exists",
                          "सक्रिय मुलाकात पहले से है",
                          "सक्रिय भेट आधीच आहे",
                        )
                      : d.booking !== "open"
                        ? t(
                            "Booking unavailable",
                            "बुकिंग उपलब्ध नहीं",
                            "नोंदणी उपलब्ध नाही",
                          )
                        : t(
                            "Select and verify the patient to continue.",
                            "आगे बढ़ने से पहले रोगी चुनें और जाँचें।",
                            "पुढे जाण्यासाठी रुग्ण निवडा व तपासा.",
                          )}
                </p>
              ) : paid ? (
                <Payment
                  key={intent + assignment}
                  pending={pending?.response}
                  {...{ intent, summary, commit, offline, lock: checkout }}
                  collector={facility.collector}
                  upgrade={!!current}
                  visible={booking}
                  unavailable={
                    !ok || (deadline !== undefined && now >= deadline)
                  }
                  expiry={deadline ?? now + 5}
                />
              ) : (
                <button
                  className="primary"
                  disabled={!ok}
                  onClick={() => commit("regular")}
                >
                  {t(
                    "Confirm sample booking",
                    "नमूना बुकिंग की पुष्टि",
                    "नमुना नोंदणी पुष्टी",
                  )}
                </button>
              )}
            </section>
          </div>
        </div>
      )}
      {page === "slips" && (
        <Documents
          visits={visits}
          facility={facility}
          selected={selected}
          select={setSelected}
          offline={offline}
        />
      )}
      {page === "queue" && (
        <OperationControls
          doctors={doctors.map(({ id, name, booking }) => ({
            id,
            name,
            booking,
          }))}
          now={now}
          disabled={offline || locked || foreign}
          onChange={() => setVisits((list) => list.slice())}
          protectHeld={(assignments) =>
            setVisits((list) =>
              list.map((visit) =>
                assignments.includes(visit.assignment) && visit.state === "held"
                  ? { ...visit, review: true }
                  : visit,
              ),
            )
          }
        />
      )}
      {["queue", "visits", "activity", "collections", "arrival"].includes(
        page,
      ) && (
        <Records
          key={page}
          pendingId={day.checkout?.target ?? ""}
          {...{
            page,
            visits,
            facility,
            arrive,
            offline,
            openDocument,
            locked: locked || foreign,
            doctors,
            now,
            advance,
            act,
            simulate,
            reasons,
            feedback,
          }}
          upgradeVisit={(v) => start(v.person, v)}
        />
      )}
    </div>
  );
}
