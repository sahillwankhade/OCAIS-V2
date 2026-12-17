import {
  callDeadline,
  actionReason,
  clock,
  canHold,
  order,
  queueProjection,
  type DeskDoctor,
  type Action,
} from "./operations";
import { Fragment, useRef, useState } from "react";
import { Brand } from "@ocaise/ui";
import type { Facility } from "./overview";
import {
  eligible,
  fee,
  linked,
  matches,
  useLabels,
  type Visit,
} from "./visits";

type Detail = { visit: Visit; facility: Facility };
export function Ticket({ visit: v, facility }: Detail) {
  const { t, links, methods, arrival, token, cabin, upgrade } = useLabels();
  return (
    <section className="pass stack">
      <div className="bar">
        <h2>{t("Sample confirmation", "नमूना पुष्टि", "नमुना पुष्टी")}</h2>
        <span>13 Dec 2026</span>
      </div>
      <div className="bar">
        <div>
          <strong>
            {v.person.name} · {v.doctor}
          </strong>
          <p>
            {facility.name} · {cabin}{" "}
            {facility.doctors.find((d) => d.id === v.assignment)?.cabin}
          </p>
          <p>
            {v.state === "cancelled"
              ? t("Cancelled · no-show", "रद्द · अनुपस्थित", "रद्द · गैरहजर")
              : arrival(v)}
          </p>
        </div>
        <div className="number-block">
          {token}
          <b>{v.token}</b>
        </div>
      </div>
      <div>
        {v.upgrade
          ? upgrade
          : v.method === "regular"
            ? methods.regular
            : t("Paid walk-in", "सशुल्क वॉक-इन", "सशुल्क भेट")}{" "}
        · {v.method === "regular" ? "₹0" : methods[v.method] + " ₹20.00"} ·{" "}
        {links[v.person.link]}
      </div>
      <small>{v.id}</small>
    </section>
  );
}
export function Documents({
  visits,
  facility,
  selected,
  select,
  offline,
}: {
  visits: Visit[];
  facility: Facility;
  selected: string;
  select: (id: string) => void;
  offline: boolean;
}) {
  const { t, links, methods, token, cabin, blocked, upgrade } = useLabels();
  const [query, search] = useState(selected || visits[0].id),
    [paper, size] = useState("80"),
    [receipt, privateCopy] = useState(false);
  const v = visits.find((r) => r.id === query.toUpperCase().trim());
  const [scenario, example] = useState("current");
  const slip = t("Token slip", "टोकन पर्ची", "टोकन चिठ्ठी"),
    money = t("Payment receipt", "भुगतान रसीद", "भरणा पावती");
  return (
    <div className="booking-grid">
      <section className="panel stack">
        <label>
          {t(
            "Visit or receipt reference",
            "मुलाकात या रसीद संदर्भ",
            "भेट किंवा पावती संदर्भ",
          )}
          <input
            type="search"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              select(e.target.value);
              privateCopy(false);
              example("current");
            }}
          />
        </label>
        <a href="#visits">
          {t(
            "Find in today’s visits",
            "आज की मुलाकातों में खोजें",
            "आजच्या भेटींमध्ये शोधा",
          )}
        </a>
        {!v || (v.state === "cancelled" && v.hold === undefined) ? (
          <p role="alert">{blocked}</p>
        ) : (
          <>
            <Ticket visit={v} facility={facility} />
            <div className="methods">
              <button
                aria-pressed={!receipt}
                onClick={() => privateCopy(false)}
              >
                {slip}
              </button>
              <button
                aria-pressed={receipt}
                disabled={v.method === "regular"}
                onClick={() => privateCopy(true)}
              >
                {money}
              </button>
            </div>
            <label>
              {t("Paper", "कागज़", "कागद")}
              <select value={paper} onChange={(e) => size(e.target.value)}>
                <option value="58">58 mm</option>
                <option value="80">80 mm</option>
                <option value="ordinary">A4 / Letter</option>
              </select>
            </label>
            <button
              className="primary"
              disabled={offline || (v.state === "cancelled" && !receipt)}
              onClick={() => window.print()}
            >
              {t("Print sample", "नमूना छापें", "नमुना छापा")}
            </button>
            <details>
              <summary>
                {t("Account linkage", "खाता जोड़ना", "खाते जोडणी")}
              </summary>
              <p>
                {t(
                  "Use Link Walk-in Booking after sign-in. A receipt is only a locator. Staff and an independent same-hospital reviewer must verify ownership.",
                  "साइन इन करके वॉक-इन बुकिंग जोड़ें। रसीद केवल संदर्भ है। कर्मचारी और उसी अस्पताल का स्वतंत्र समीक्षक स्वामित्व जाँचें।",
                  "साइन इन करून प्रत्यक्ष भेट जोडा. पावती फक्त संदर्भ आहे. कर्मचारी व त्याच रुग्णालयातील स्वतंत्र परीक्षकाने मालकी तपासावी.",
                )}
              </p>
              <label>
                {t(
                  "Sample ownership check",
                  "नमूना स्वामित्व जाँच",
                  "नमुना मालकी तपासणी",
                )}
                <select
                  value={scenario}
                  onChange={(e) => example(e.target.value)}
                >
                  <option value="current">{links[v.person.link]}</option>
                  <option value="pending">{links.pending}</option>
                  <option value="already">
                    {t("Already linked", "पहले से जुड़ा", "आधीच जोडलेले")}
                  </option>
                  <option value="conflict">{links.conflict}</option>
                  <option value="denied">
                    {t(
                      "Unauthorized beneficiary",
                      "अनधिकृत लाभार्थी",
                      "अनधिकृत लाभार्थी",
                    )}
                  </option>
                </select>
              </label>
              <p role="status">
                {scenario === "denied" || scenario === "conflict"
                  ? blocked
                  : scenario === "pending"
                    ? links.pending
                    : scenario === "already"
                      ? t(
                          "Already linked · no change",
                          "पहले से जुड़ा · बदलाव नहीं",
                          "आधीच जोडलेले · बदल नाही",
                        )
                      : links[v.person.link]}
              </p>
            </details>
          </>
        )}
      </section>
      {v && (v.state !== "cancelled" || (v.hold !== undefined && receipt)) && (
        <article className="printout" data-paper={paper}>
          <Brand />
          <strong>SAMPLE — NOT VALID</strong>
          <h2>{receipt ? money : slip}</h2>
          <p>{facility.name} · 13 Dec 2026</p>
          <b>
            {token} {v.token}
          </b>
          <p>
            {v.doctor} · {cabin}{" "}
            {facility.doctors.find((d) => d.id === v.assignment)?.cabin}
          </p>
          {receipt && (
            <>
              <p>
                {v.upgrade
                  ? upgrade
                  : t("OCAIS service fee", "OCAIS सेवा शुल्क", "OCAIS सेवा शुल्क")}
              </p>
              <strong>{methods[v.method]} · ₹20.00</strong>
              <small>
                {t(
                  "Tax included · private copy",
                  "कर सहित · निजी प्रति",
                  "करासह · खाजगी प्रत",
                )}
              </small>
            </>
          )}
          <p>{v.id}</p>
          <small>
            {!receipt
              ? t(
                  "Watch the display or listen for your token. Keep this reference private.",
                  "स्क्रीन देखें या अपने टोकन का बुलावा सुनें। संदर्भ निजी रखें।",
                  "फलक पाहा किंवा तुमच्या टोकनचा पुकारा ऐका. संदर्भ गोपनीय ठेवा.",
                )
              : linked(v.person)
                ? t(
                    "Private tracking linked",
                    "निजी ट्रैकिंग जुड़ी",
                    "खाजगी ट्रॅकिंग जोडले",
                  )
                : t(
                    "Ask reception to verify ownership for tracking.",
                    "ट्रैकिंग के लिए रिसेप्शन पर स्वामित्व सत्यापन कराएँ।",
                    "ट्रॅकिंगसाठी स्वागत कक्षात मालकी पडताळा.",
                  )}
          </small>
        </article>
      )}
    </div>
  );
}

type Props = {
  pendingId: string;
  doctors: DeskDoctor[];
  now: number;
  advance: (n: number) => void;
  act: (id: string, a: Action) => void;
  simulate: (name: string, reason: string) => void;
  reasons: Record<string, string>;
  page: string;
  facility: Facility;
  visits: Visit[];
  feedback: string;
  offline: boolean;
  locked: boolean;
  arrive: (id: string) => void;
  openDocument: (id: string) => void;
  upgradeVisit: (v: Visit) => void;
};
export function Records({
  pendingId,
  doctors,
  now,
  advance,
  act,
  simulate,
  reasons,
  page,
  facility,
  visits,
  feedback,
  offline: disconnected,
  locked,
  arrive,
  openDocument,
  upgradeVisit,
}: Props) {
  const {
    t,
    states,
    methods,
    arrival,
    doctor,
    patient,
    all,
    token,
    cabin,
    paid,
    upgrade,
    blocked,
  } = useLabels();
  const queue = page === "queue",
    check = page === "arrival",
    collections = page === "collections",
    activity = page === "activity",
    own = collections || activity;
  const [query, setQuery] = useState(""),
    [name, choose] = useState(queue ? facility.doctors[0].id : ""),
    [kind, type] = useState(""),
    [arrived, status] = useState(""),
    [stage, filter] = useState(""),
    [date, day] = useState("2026-12-13");
  const [pending, setPending] = useState<{
    kind: "hold" | "recall" | "unhold";
    visit: Visit;
  }>();
  const [presenceVerified, verifyPresence] = useState(false);
  const d = doctors.find((doc) => doc.id === name);
  const offline = disconnected || !!d?.unavailable;
  const min = t("min", "मिनट", "मिनिटे");
  const dialog = useRef<HTMLDialogElement>(null);
  const absence = t("Verified absence", "अनुपस्थिति की पुष्टि", "गैरहजेरीची खात्री");
  const request = t(
    "Patient requested deferral",
    "रोगी ने प्रतीक्षा मांगी",
    "रुग्णाने थांबण्याची विनंती केली",
  );
  const unhold = t("Unhold", "होल्ड हटाएँ", "होल्ड काढा");
  const held = queue
    ? visits
        .filter(
          (v) =>
            v.assignment === name &&
            (v.state === "held" ||
              (v.state === "cancelled" && v.hold !== undefined)),
        )
        .sort(
          (a, b) =>
            Number(a.state === "cancelled") - Number(b.state === "cancelled") ||
            a.hold! - b.hold!,
        )
    : [];
  function confirmHold(action: "hold" | "defer") {
    if (pending?.visit.assignment === name) act(pending.visit.id, action);
    dialog.current?.close();
  }
  function openAction(kind: "hold" | "recall" | "unhold", visit: Visit) {
    setPending({ kind, visit });
    verifyPresence(false);
    dialog.current?.showModal();
  }
  function confirmPresence() {
    if (!pending || pending.visit.assignment !== name || !presenceVerified)
      return;
    const action: Action = pending.kind === "unhold" ? "return" : "recall";
    act(pending.visit.id, action);
    dialog.current?.close();
  }
  const rows = visits.filter(
    (v) =>
      (!name || name === v.assignment) &&
      (!own || date === "2026-12-13") &&
      (!activity || v.own || v.checkedHere) &&
      (!collections || (v.own && v.method !== "regular")) &&
      (!queue ||
        v.state === "consulting" ||
        v.state === "waiting" ||
        v.state === "called" ||
        v.state === "missed") &&
      (!query.trim()
        ? !check
        : matches(v, query) ||
          (!check &&
            v.person.name
              .toLowerCase()
              .includes(query.trim().toLowerCase()))) &&
      (!kind || (v.method === "regular" ? "regular" : "paid") === kind) &&
      (!arrived || String(v.arrived) === arrived) &&
      (!stage || stage === v.state),
  );
  const queueGroupRank = (v: Visit) =>
    v.state === "consulting"
      ? 0
      : v.state === "called"
        ? 1
        : v.state === "waiting"
          ? 2
          : v.state === "missed"
            ? 3
            : 4;
  if (queue)
    rows.sort((a, b) => queueGroupRank(a) - queueGroupRank(b) || order(a, b));
  const projection = queueProjection(visits, name);
  const { queue: allQueue, next, ready, called, missed } = projection;
  const nextReason = next
    ? actionReason(allQueue, next.id, "enter", now, Boolean(d?.blocked))
    : undefined;
  function holdTime(v: Visit) {
    return (
      v.hold !== undefined && (
        <small className="hold-time">
          {clock(v.hold)} – {clock(v.hold + 30)} ·{" "}
          {v.state === "cancelled"
            ? t("Expired · no-show", "समाप्त · अनुपस्थित", "मुदत संपली · गैरहजर")
            : v.review && now >= v.hold + 30
              ? t("Review required", "समीक्षा आवश्यक", "पुनरावलोकन आवश्यक")
              : v.hold + 30 - now + " " + min}
        </small>
      )
    );
  }
  const first = facility.doctors[0];
  const qrVisit = visits.find((v) => !v.arrived && v.state === "waiting");
  const cash = rows.filter((v) => v.method === "cash"),
    sum = (a: Visit[]) => "₹" + (a.length * fee) / 100;
  const arrivalLabel = t("Arrival", "आगमन", "आगमन");
  const details = t("Slips & receipts", "पर्ची और रसीद", "चिठ्ठ्या व पावत्या");
  const groupName = (v: Visit) =>
    v.state === "consulting"
      ? t("In consultation", "परामर्श जारी", "तपासणी सुरू")
      : v.state === "called"
        ? states.called
        : v.state === "missed"
          ? states.missed
          : t("Ready queue", "तैयार कतार", "तयार रांग");
  return (
    <>
      {own ? (
        <div className="bar">
          <label>
            {t("Activity date", "कार्य तिथि", "कामाची तारीख")}
            <input
              type="date"
              value={date}
              max="2026-12-13"
              onChange={(e) => day(e.target.value)}
            />
          </label>
          <details>
            <summary>
              {t("Export preview", "निर्यात नमूना", "निर्यात नमुना")}
            </summary>
            <p>
              {t(
                "Own entries only · secure export unavailable in preview",
                "केवल अपने कार्य · निर्यात उपलब्ध नहीं",
                "फक्त स्वतःच्या नोंदी · निर्यात उपलब्ध नाही",
              )}{" "}
              · {rows.length}
            </p>
            <p>
              {t("Reference", "संदर्भ", "संदर्भ")} · {token} ·{" "}
              {collections ? t("Payment", "भुगतान", "भरणा") : arrivalLabel}
            </p>
            {rows.slice(0, 3).map((v) => (
              <small key={v.id}>
                {v.id} · {v.token} ·{" "}
                {collections ? methods[v.method] + " ₹20" : arrival(v)}
              </small>
            ))}
          </details>
        </div>
      ) : (
        <div className="filters" data-task={page}>
          <label>
            {doctor}
            <select
              value={name}
              onChange={(e) => {
                choose(e.target.value);
              }}
            >
              {!queue && <option value="">{all}</option>}
              {facility.doctors.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name}
                </option>
              ))}
            </select>
          </label>
          {queue && d && (
            <>
              <strong>
                {cabin} {d.cabin}
              </strong>{" "}
              <div className="examples">
                <strong>
                  {t("Sample clock", "नमूना समय", "नमुना वेळ")} · {clock(now)}
                </strong>
                {[1, 5, 30].map((n) => (
                  <button key={n} disabled={offline} onClick={() => advance(n)}>
                    +{n} {min}
                  </button>
                ))}
              </div>
            </>
          )}
          {!queue && (
            <label>
              {check
                ? t(
                    "Token, patient ID or sample QR",
                    "टोकन, रोगी ID या नमूना QR",
                    "टोकन, रुग्ण ID किंवा नमुना QR",
                  )
                : t("Search visits", "मुलाकात खोजें", "भेट शोधा")}
              <input
                type="search"
                maxLength={48}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={first.next}
              />
            </label>
          )}
          {page === "visits" && (
            <>
              <label>
                {t("Booking", "बुकिंग", "नोंदणी")}
                <select value={kind} onChange={(e) => type(e.target.value)}>
                  <option value="">{all}</option>
                  <option value="regular">{methods.regular}</option>
                  <option value="paid">{paid}</option>
                </select>
              </label>
              <label>
                {arrivalLabel}
                <select
                  value={arrived}
                  onChange={(e) => status(e.target.value)}
                >
                  <option value="">{all}</option>
                  <option value="true">
                    {t("Checked in", "उपस्थित", "हजर")}
                  </option>
                  <option value="false">
                    {t("Not arrived", "नहीं आए", "आले नाहीत")}
                  </option>
                </select>
              </label>
              <label>
                {t("Visit state", "स्थिति", "स्थिती")}
                <select value={stage} onChange={(e) => filter(e.target.value)}>
                  <option value="">{all}</option>
                  {Object.entries(states).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
        </div>
      )}
      {collections && (
        <>
          <p>
            {t(
              "My OCAIS service fees · UPI is separate from cash due",
              "मेरे OCAIS सेवा शुल्क · UPI नकद देय से अलग है",
              "माझे OCAIS सेवा शुल्क · UPI रोख देयापासून वेगळे",
            )}
          </p>
          <dl className="metrics queue-metrics">
            {[
              [methods.cash, sum(cash)],
              ["UPI", sum(rows.filter((v) => v.method === "upi"))],
              [
                t("Remitted", "जमा", "जमा"),
                sum(cash.filter((v) => v.remitted)),
              ],
              [
                t("Outstanding", "बकाया", "बाकी"),
                sum(cash.filter((v) => !v.remitted)),
              ],
            ].map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {check && (
        <section className="panel stack">
          <p>
            {t(
              "Optional arrival record. Verify the patient, facility and visit in person.",
              "आगमन दर्ज करना वैकल्पिक है। रोगी, अस्पताल और मुलाकात की प्रत्यक्ष जाँच करें।",
              "आगमन नोंद ऐच्छिक आहे. रुग्ण, रुग्णालय व भेट प्रत्यक्ष तपासा.",
            )}
          </p>
          <details>
            <summary>
              {t(
                "Sample QR and exceptions",
                "नमूना QR और अपवाद",
                "नमुना QR व अपवाद",
              )}
            </summary>
            <div className="examples">
              {[
                ...(qrVisit ? ["QR-" + qrVisit.id] : []),
                "EXPIRED",
                "WRONG-SITE",
                "WRONG-VISIT",
                visits.find((v) => v.state === "cancelled")?.id,
              ].map((x) => (
                <button key={x} onClick={() => setQuery(x ?? "")}>
                  {x}
                </button>
              ))}
            </div>
          </details>
          {query.startsWith("QR-") && (
            <small>
              {t(
                "Authorized sample QR check · no camera",
                "अधिकृत नमूना QR · कैमरा नहीं",
                "अधिकृत नमुना QR · कॅमेरा नाही",
              )}
            </small>
          )}
        </section>
      )}
      {queue && d && (
        <>
          <dl className="metrics">
            {[
              [
                t("Current token", "वर्तमान टोकन", "सध्याचा टोकन"),
                d.current ?? "—",
              ],
              [
                t("Next eligible", "अगला पात्र", "पुढील पात्र"),
                d.blocked ? "—" : (next?.token ?? "—"),
              ],
              [t("Ready", "तैयार", "तयार"), ready.length],
              [states.called, called.length],
              [states.missed, missed.length],
              [states.held, d.held],
            ].map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
          <p
            className={
              d.blocked || (next && nextReason !== "allowed")
                ? "exception queue-feedback"
                : "queue-feedback"
            }
            role="status"
            aria-live="polite"
          >
            {feedback ||
              (d.blocked
                ? reasons[d.reason]
                : next
                  ? nextReason === "allowed"
                    ? t(
                        "Verified returns stay ahead of ordinary waiting visits; valid calls stay first.",
                        "सत्यापित वापसी सामान्य प्रतीक्षारत रोगियों से पहले रहती है; वैध बुलावा सबसे पहले है।",
                        "पडताळलेली परती सामान्य प्रतीक्षार्थींपुढे असते; वैध पुकारा पहिला असतो.",
                      )
                    : t(
                        "The next patient is not currently eligible for entry.",
                        "अगला रोगी अभी प्रवेश के योग्य नहीं है।",
                        "पुढील रुग्ण सध्या प्रवेशास पात्र नाही.",
                      )
                  : t(
                      "No patient is currently eligible. Use verified recall or Unhold when the patient is present.",
                      "कोई रोगी अभी पात्र नहीं। रोगी उपस्थित हो तो सत्यापित पुनर्बुलावा या होल्ड हटाएँ।",
                      "सध्या कोणताही रुग्ण पात्र नाही. रुग्ण हजर असल्यास पडताळलेला पुन्हा पुकारा किंवा होल्ड काढा.",
                    ))}
          </p>
          <div className="bar shift-status">
            <div aria-live="polite">
              <strong>
                {t("Bookings", "बुकिंग", "नोंदणी")} ·{" "}
                {offline ? reasons.stale : reasons[d.booking]} · {d.left}/
                {d.limit} {t("left", "शेष", "बाकी")}
              </strong>
              <p className={d.blocked ? "exception" : "accepting"}>
                {offline
                  ? reasons.stale
                  : d.blocked || d.reason === "delay"
                    ? reasons[d.reason]
                    : t("Admissions open", "प्रवेश खुला", "प्रवेश सुरू")}{" "}
                {d.breakLeft > 0 &&
                  " · " +
                    d.breakLeft +
                    " " +
                    min +
                    " " +
                    t("remaining", "शेष", "बाकी")}{" "}
                {d.current &&
                  " · " +
                    t("Elapsed", "बीता समय", "झालेला वेळ") +
                    " " +
                    d.minutes +
                    " " +
                    min}
              </p>
              <small>
                {t(
                  "Confirm entry only when the correct patient is entering the cabin. This finishes the previous consultation.",
                  "सही रोगी के कक्ष में प्रवेश करते समय ही पुष्टि करें। इससे पिछला परामर्श समाप्त होता है।",
                  "योग्य रुग्ण कक्षात प्रवेश करत असेल तेव्हाच पुष्टी करा. याने मागील तपासणी संपते.",
                )}
              </small>
            </div>
            <label>
              {t("Sample disruption", "नमूना बाधा", "नमुना अडथळा")}
              <select
                disabled={disconnected || d.paused}
                value={d.scenario}
                onChange={(e) => simulate(d.id, e.target.value)}
              >
                {Object.entries(reasons).map(([k, label]) => (
                  <option
                    key={k}
                    value={k}
                    disabled={k === "paused" || k === "queued"}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {!rows.length && (!check || query) && (
        <p role="status" className={queue ? "queue-empty" : "exception"}>
          {check
            ? query === "EXPIRED"
              ? t(
                  "Expired identifier · use manual lookup",
                  "समय समाप्त · मैनुअल खोजें",
                  "मुदत संपली · स्वतः शोधा",
                )
              : query === "WRONG-VISIT"
                ? t(
                    "Visit mismatch · verify the appointment",
                    "मुलाकात मेल नहीं खाती",
                    "भेट जुळत नाही",
                  )
                : blocked
            : queue
              ? t(
                  "No active queue entries. Held patients remain in the amber section.",
                  "सक्रिय कतार में कोई प्रविष्टि नहीं। होल्ड पर मौजूद रोगी नीचे अलग दिखते हैं।",
                  "सक्रिय रांगेत नोंद नाही. होल्डवरील रुग्ण खाली केसरी विभागात दिसतात.",
                )
              : t("No matching visits", "कोई मिलान नहीं", "नोंद नाही")}
        </p>
      )}
      {rows.length > 0 && (
        <div
          className="visit-list"
          data-task={page}
          role="table"
          aria-label={t("Visit records", "मुलाकातें", "भेटी")}
        >
          <div className="visit-row headings" role="row">
            {[
              token + " / " + doctor,
              own ? t("Reference", "संदर्भ", "संदर्भ") : patient,
              arrivalLabel + " / " + t("Visit", "मुलाकात", "भेट"),
              t("Payment", "भुगतान", "भरणा"),
              t("Actions", "कार्य", "कृती"),
            ].map((x) => (
              <strong role="columnheader" key={x}>
                {x}
              </strong>
            ))}
          </div>
          {rows.map((v, index) => {
            const doc = facility.doctors.find((d) => d.id === v.assignment)!;
            const group = groupName(v);
            const previousGroup =
              index > 0 ? groupName(rows[index - 1]) : undefined;
            const groupCount = rows.filter(
              (row) => groupName(row) === group,
            ).length;
            const rowQueue = visits.filter(
              (visit) => visit.assignment === v.assignment,
            );
            const rowDoctor = doctors.find(
              (doctor) => doctor.id === v.assignment,
            );
            const offline =
              disconnected || !!rowDoctor?.unavailable || pendingId === v.id;
            const enterReason = actionReason(
              rowQueue,
              v.id,
              "enter",
              now,
              Boolean(rowDoctor?.blocked),
            );
            const callReason = actionReason(
              rowQueue,
              v.id,
              "call",
              now,
              Boolean(rowDoctor?.blocked),
            );
            const recallReason = actionReason(
              rowQueue,
              v.id,
              "recall",
              now,
              Boolean(rowDoctor?.blocked),
            );
            const arrivalReason = actionReason(
              rowQueue,
              v.id,
              "arrive",
              now,
              Boolean(rowDoctor?.blocked),
            );
            const readyPosition =
              ready.findIndex((visit) => visit.id === v.id) + 1;
            const holdExpired =
              v.returned !== undefined &&
              v.hold !== undefined &&
              now >= v.hold + 30;
            return (
              <Fragment key={v.id}>
                {queue && group !== previousGroup && (
                  <div
                    className="visit-row queue-group-row"
                    role="row"
                    data-group={v.state}
                  >
                    <strong role="cell">
                      {group} · {groupCount}
                    </strong>
                  </div>
                )}
                <div className="visit-row" role="row">
                  <div role="cell">
                    <strong>
                      {token} {v.token}
                    </strong>
                    <small>
                      {v.doctor} · {cabin} {doc.cabin}
                    </small>
                  </div>
                  <div role="cell">
                    {!own && (
                      <strong>
                        {v.person.name} · {v.person.id}
                      </strong>
                    )}
                    <small>{v.id}</small>
                    {activity && (
                      <small>
                        {[
                          v.own
                            ? v.upgrade
                              ? upgrade
                              : t(
                                  "Assisted booking",
                                  "सहायता बुकिंग",
                                  "सहाय्याने नोंदणी",
                                )
                            : "",
                          v.checkedHere ? arrivalLabel : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    )}
                  </div>
                  <div role="cell">
                    <b
                      className={
                        v.state === "cancelled" ||
                        v.state === "missed" ||
                        v.state === "held"
                          ? "paused"
                          : "accepting"
                      }
                    >
                      {states[v.state]}
                    </b>
                    {v.state !== "held" && <small>{arrival(v)}</small>}
                    {v.elapsed !== undefined && (
                      <small>
                        {v.elapsed} {min} ·{" "}
                        {v.documented
                          ? t("Documentation complete", "दस्तावेज़ पूर्ण", "नोंद पूर्ण")
                          : t(
                              "Documentation pending",
                              "दस्तावेज़ लंबित",
                              "नोंद प्रलंबित",
                            )}
                      </small>
                    )}
                    {v.returned !== undefined && (
                      <small className="returned">
                        {t("Return verified", "वापसी सत्यापित", "परत येणे पडताळले")}
                      </small>
                    )}
                    {!queue && v.returned === undefined && holdTime(v)}
                  </div>
                  <div role="cell">
                    {v.method === "regular"
                      ? methods.regular + " · ₹0"
                      : paid + " · " + methods[v.method] + " ₹20"}
                    {!own && !queue && v.method !== "regular" && (
                      <small>
                        {linked(v.person)
                          ? t("Tracking linked", "ट्रैकिंग जुड़ी", "ट्रॅकिंग जोडले")
                          : t(
                              "Tracking needs verification",
                              "ट्रैकिंग हेतु सत्यापन ज़रूरी",
                              "ट्रॅकिंगसाठी पडताळणी हवी",
                            )}
                      </small>
                    )}
                    {collections && v.method === "cash" && (
                      <small>
                        {v.remitted
                          ? t("Remitted", "जमा", "जमा")
                          : t("Outstanding", "बकाया", "बाकी")}
                      </small>
                    )}
                  </div>
                  <div role="cell" className="row">
                    {check &&
                      !v.arrived &&
                      (v.state === "waiting" || v.state === "called") && (
                        <button
                          disabled={
                            offline ||
                            rows.length !== 1 ||
                            arrivalReason !== "allowed"
                          }
                          className="primary"
                          onClick={() => arrive(v.id)}
                        >
                          {t("Record arrival", "उपस्थिति दर्ज करें", "हजेरी नोंदवा")}
                        </button>
                      )}
                    {check && v.arrived && (
                      <strong>
                        {t("Already checked in", "पहले से उपस्थित", "आधीच हजर")}
                      </strong>
                    )}
                    {queue && d && (
                      <>
                        {v.state === "consulting" && (
                          <button
                            disabled={offline}
                            onClick={() => act(v.id, "finish")}
                          >
                            {t(
                              "Finish Consultation",
                              "परामर्श समाप्त करें",
                              "तपासणी संपवा",
                            )}
                          </button>
                        )}
                        {v === next &&
                          (v.state === "waiting" || v.state === "called") && (
                            <>
                              <button
                                className="primary"
                                disabled={
                                  offline ||
                                  pendingId === v.id ||
                                  enterReason !== "allowed"
                                }
                                title={
                                  enterReason === "allowed"
                                    ? undefined
                                    : reasons[d.reason]
                                }
                                onClick={(e) => {
                                  if (e.detail <= 1) act(v.id, "enter");
                                }}
                              >
                                {t(
                                  "Confirm entry",
                                  "प्रवेश की पुष्टि",
                                  "प्रवेश पुष्टी",
                                )}{" "}
                                · {v.token}
                              </button>
                              {v.state === "waiting" && (
                                <button
                                  disabled={
                                    offline ||
                                    pendingId === v.id ||
                                    callReason !== "allowed"
                                  }
                                  title={
                                    callReason === "allowed"
                                      ? undefined
                                      : callReason === "admissions-blocked"
                                        ? reasons[d.reason]
                                        : t(
                                            "Call unavailable while another valid call is outstanding.",
                                            "दूसरा वैध बुलावा सक्रिय होने पर बुलावा उपलब्ध नहीं।",
                                            "दुसरा वैध पुकारा सुरू असताना पुकारा उपलब्ध नाही.",
                                          )
                                  }
                                  onClick={() => act(v.id, "call")}
                                >
                                  {t("Call token", "टोकन बुलाएँ", "टोकन पुकारा")}
                                </button>
                              )}
                              {v.state === "waiting" && (
                                <small>
                                  {t(
                                    "Next eligible when admissions are open.",
                                    "प्रवेश खुला होने पर अगला पात्र।",
                                    "प्रवेश सुरू असल्यास पुढील पात्र.",
                                  )}
                                </small>
                              )}
                            </>
                          )}
                        {v !== next &&
                          v.state === "waiting" &&
                          readyPosition > 0 && (
                            <small className="queue-guidance">
                              {t(
                                "Next after current and valid calls",
                                "वर्तमान और वैध बुलावे के बाद अगला",
                                "चालू व वैध पुकार्यानंतर पुढील",
                              )}{" "}
                              · {readyPosition}
                            </small>
                          )}
                        {v.state === "called" &&
                          v.called !== undefined &&
                          now < callDeadline(v) && (
                            <small>
                              {t("Grace until", "प्रतीक्षा तक", "प्रतीक्षा पर्यंत")}{" "}
                              {clock(callDeadline(v))}
                            </small>
                          )}
                        {v.state === "called" &&
                          v.called !== undefined &&
                          now >= callDeadline(v) && (
                            <button onClick={() => act(v.id, "miss")}>
                              {t(
                                "Mark missed",
                                "बारी छूटी दर्ज करें",
                                "क्रम चुकला नोंदवा",
                              )}
                            </button>
                          )}
                        {canHold(v, now) && (
                          <button
                            className="hold-button"
                            disabled={offline || pendingId === v.id}
                            onClick={() => {
                              openAction("hold", v);
                            }}
                          >
                            {t("Hold", "होल्ड करें", "होल्ड करा")}
                          </button>
                        )}
                        {holdExpired && (
                          <small className="exception">
                            {t(
                              "Original hold deadline expired · authorized exception review required",
                              "मूल होल्ड समय समाप्त · अधिकृत अपवाद समीक्षा आवश्यक",
                              "मूळ होल्ड मुदत संपली · अधिकृत अपवाद पुनरावलोकन आवश्यक",
                            )}
                          </small>
                        )}
                      </>
                    )}
                    {queue && v.state === "missed" && (
                      <button
                        className="primary"
                        disabled={offline || recallReason !== "allowed"}
                        title={
                          recallReason === "review-required"
                            ? t(
                                "Resolve the disruption review before recall.",
                                "पुनर्बुलावे से पहले बाधा समीक्षा पूरी करें।",
                                "पुन्हा पुकारण्यापूर्वी अडथळा पुनरावलोकन पूर्ण करा.",
                              )
                            : undefined
                        }
                        onClick={() => openAction("recall", v)}
                      >
                        {t(
                          "Verify & recall",
                          "जाँचें और पुनर्बुलाएँ",
                          "तपासा व पुन्हा पुकारा",
                        )}{" "}
                        · {v.token}
                      </button>
                    )}
                    {!check &&
                      !queue &&
                      (v.state !== "cancelled" ||
                        (v.hold !== undefined && v.method !== "regular")) && (
                        <button onClick={() => openDocument(v.id)}>
                          {details}
                        </button>
                      )}
                    {page === "visits" && eligible(v) && (
                      <button
                        disabled={offline || locked}
                        className="secondary"
                        onClick={() => upgradeVisit(v)}
                      >
                        {upgrade}
                      </button>
                    )}
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
      )}
      {queue && d && (
        <>
          <section className="holds stack" aria-labelledby="held-heading">
            <div className="bar">
              <h2 id="held-heading" aria-live="polite">
                {states.held} · {d.held}
              </h2>
              <small>
                {t(
                  "Unhold only after verifying return in person.",
                  "वापसी प्रत्यक्ष जाँचकर ही होल्ड हटाएँ।",
                  "प्रत्यक्ष परत आल्याची खात्री करूनच होल्ड काढा.",
                )}
              </small>
            </div>
            {held.length > 0 && (
              <div role="table" aria-labelledby="held-heading">
                {held.map((v) => (
                  <div className="held-row" role="row" key={v.id}>
                    <div role="cell">
                      <strong>
                        {token} {v.token} · {v.person.name}
                      </strong>
                      <small>
                        {v.holdReason === "request" ? request : absence}
                      </small>
                    </div>
                    <div role="cell">{holdTime(v)}</div>
                    <div role="cell">
                      {v.state === "held" &&
                        v.hold !== undefined &&
                        now < v.hold + 30 && (
                          <button
                            className="secondary"
                            disabled={offline}
                            onClick={() => openAction("unhold", v)}
                          >
                            {unhold} · {v.token}
                          </button>
                        )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <dialog
            className="upi"
            onClose={() => {
              setPending(undefined);
              verifyPresence(false);
            }}
            ref={dialog}
            aria-labelledby="queue-action-title"
          >
            <div className="stack">
              <h2 id="queue-action-title">
                {pending?.kind === "hold"
                  ? t("Hold", "होल्ड करें", "होल्ड करा")
                  : pending?.kind === "recall"
                    ? t("Verify recall", "पुनर्बुलावा जाँचें", "पुन्हा पुकारा तपासा")
                    : t("Verify return", "वापसी जाँचें", "परत येणे तपासा")}{" "}
                · {token} {pending?.visit.token}
              </h2>
              <p>
                {pending?.visit.person.name} · {d.name} · {clock(now)}
              </p>
              {pending?.kind === "hold" ? (
                <>
                  <p>
                    {t(
                      "Confirm the reason for a 30-minute hold. Travel alone is not a reason.",
                      "30 मिनट के होल्ड का कारण जाँचें। केवल यात्रा के कारण होल्ड न करें।",
                      "30 मिनिटांच्या होल्डचे कारण तपासा. केवळ प्रवासामुळे होल्ड करू नका.",
                    )}
                  </p>
                  <button onClick={() => dialog.current?.close()}>
                    {t("Cancel", "रद्द करें", "रद्द करा")}
                  </button>
                  <button
                    className="hold-button"
                    disabled={offline}
                    onClick={() => confirmHold("hold")}
                  >
                    {absence}
                  </button>
                  <button
                    className="secondary"
                    disabled={offline}
                    onClick={() => confirmHold("defer")}
                  >
                    {request}
                  </button>
                </>
              ) : (
                <>
                  <p>
                    {pending?.kind === "recall"
                      ? t(
                          "The check-in flag is historical. Confirm the patient is physically present and ready now. The original visit, token and payment stay unchanged.",
                          "पहले की उपस्थिति पुरानी जानकारी है। पुष्टि करें कि रोगी अभी प्रत्यक्ष उपस्थित और तैयार है। मूल मुलाकात, टोकन और भुगतान वही रहेंगे।",
                          "पूर्वीची हजेरी जुनी माहिती आहे. रुग्ण आता प्रत्यक्ष हजर व तयार असल्याची खात्री करा. मूळ भेट, टोकन व भरणा बदलणार नाहीत.",
                        )
                      : t(
                          "Confirm the patient has returned in person and is ready. The original hold deadline remains in force and is not extended.",
                          "पुष्टि करें कि रोगी प्रत्यक्ष वापस आया और तैयार है। मूल होल्ड समय बढ़ाया नहीं जाएगा।",
                          "रुग्ण प्रत्यक्ष परत आला व तयार असल्याची खात्री करा. मूळ होल्ड मुदत वाढवली जाणार नाही.",
                        )}
                  </p>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={presenceVerified}
                      disabled={offline}
                      onChange={(event) => verifyPresence(event.target.checked)}
                    />
                    {pending?.kind === "recall"
                      ? t(
                          "Patient is physically present and ready now",
                          "रोगी अभी प्रत्यक्ष उपस्थित और तैयार है",
                          "रुग्ण आता प्रत्यक्ष हजर व तयार आहे",
                        )
                      : t(
                          "Patient has returned and is ready now",
                          "रोगी अभी वापस आया और तैयार है",
                          "रुग्ण आता परत आला व तयार आहे",
                        )}
                  </label>
                  <button onClick={() => dialog.current?.close()}>
                    {t("Cancel", "रद्द करें", "रद्द करा")}
                  </button>
                  <button
                    className="primary"
                    disabled={offline || !presenceVerified}
                    onClick={confirmPresence}
                  >
                    {pending?.kind === "recall"
                      ? t(
                          "Confirm verified recall",
                          "सत्यापित पुनर्बुलावा पुष्ट",
                          "पडताळलेला पुन्हा पुकारा निश्चित करा",
                        )
                      : t(
                          "Confirm return",
                          "वापसी पुष्ट करें",
                          "परत येणे निश्चित करा",
                        )}
                  </button>
                </>
              )}
            </div>
          </dialog>
        </>
      )}
      {check && rows.length > 1 && (
        <p role="alert">
          {t(
            "Select the correct doctor or use a visit reference.",
            "सही डॉक्टर चुनें या संदर्भ दें।",
            "योग्य डॉक्टर निवडा किंवा संदर्भ द्या.",
          )}
        </p>
      )}
    </>
  );
}
