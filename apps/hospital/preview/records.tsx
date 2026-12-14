import {
  clock,
  canHold,
  inQueue,
  nextVisit,
  order,
  type DeskDoctor,
  type Action,
} from "./operations";
import { useRef, useState } from "react";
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
            {facility.doctors.find((d) => d.name === v.doctor)?.cabin}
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
            {facility.doctors.find((d) => d.name === v.doctor)?.cabin}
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
                  "Check in at reception. Watch the display or listen for calls. Keep this reference private.",
                  "रिसेप्शन पर उपस्थिति दें। स्क्रीन देखें या बुलावा सुनें। संदर्भ निजी रखें।",
                  "स्वागत कक्षात हजेरी द्या. फलक पाहा किंवा पुकारा ऐका. संदर्भ गोपनीय ठेवा.",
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
  offline,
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
    [name, choose] = useState(queue ? facility.doctors[0].name : ""),
    [kind, type] = useState(""),
    [arrived, status] = useState(""),
    [stage, filter] = useState(""),
    [date, day] = useState("2026-12-13");
  const [recall, assist] = useState("");
  const d = doctors.find((doc) => doc.name === name);
  const min = t("min", "मिनट", "मिनिटे");
  const [candidate, setCandidate] = useState<Visit>();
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
            v.doctor === name &&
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
    if (candidate && candidate.doctor === name) act(candidate.id, action);
    dialog.current?.close();
  }
  const rows = visits.filter(
    (v) =>
      (!name || name === v.doctor) &&
      (!own || date === "2026-12-13") &&
      (!activity || v.own || v.checkedHere) &&
      (!collections || (v.own && v.method !== "regular")) &&
      (!queue || v.state === "consulting" || inQueue(v)) &&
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
  if (queue) rows.sort(order);
  const assigned = rows.filter(inQueue);
  const next = nextVisit(assigned);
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
  const qrVisit = visits.find((v) => v.state === "booked");
  const cash = rows.filter((v) => v.method === "cash"),
    sum = (a: Visit[]) => "₹" + (a.length * fee) / 100;
  const arrivalLabel = t("Arrival", "आगमन", "आगमन");
  const details = t("Slips & receipts", "पर्ची और रसीद", "चिठ्ठ्या व पावत्या");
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
                <option key={doc.name}>{doc.name}</option>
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
          <dl className="metrics">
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
              "Verify the patient, facility and visit before arrival. GPS and payment are not proof.",
              "आगमन से पहले रोगी, अस्पताल और मुलाकात जाँचें। GPS या भुगतान प्रमाण नहीं।",
              "आगमनापूर्वी रुग्ण, रुग्णालय व भेट तपासा. GPS किंवा भरणा पुरावा नाही.",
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
              [states.waiting, assigned.length],
              [
                t("Arrived / pending", "आए / बाकी", "हजर / बाकी"),
                assigned.filter((v) => v.arrived).length +
                  " / " +
                  assigned.filter((v) => !v.arrived).length,
              ],
            ].map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>
          <div className="bar shift-status">
            <div aria-live="polite">
              <strong>
                {t("Bookings", "बुकिंग", "नोंदणी")} · {reasons[d.booking]} ·{" "}
                {d.left}/{d.limit} {t("left", "शेष", "बाकी")}
              </strong>
              <p className={d.blocked ? "exception" : "accepting"}>
                {d.blocked || d.reason === "delay"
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
                  "Confirm entry hands over the cabin. Verify the reason before holding.",
                  "प्रवेश की पुष्टि से कक्ष बदलता है। होल्ड का कारण जाँचें।",
                  "प्रवेश पुष्टीने कक्ष बदलतो. होल्डचे कारण तपासा.",
                )}
              </small>
            </div>
            <label>
              {t("Sample disruption", "नमूना बाधा", "नमुना अडथळा")}
              <select
                disabled={offline || d.paused}
                value={d.scenario}
                onChange={(e) => simulate(d.name, e.target.value)}
              >
                {Object.entries(reasons).map(([k, label]) => (
                  <option key={k} value={k} disabled={k === "paused"}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {!rows.length && (!check || query) && (
        <p role="status" className="exception">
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
          {rows.map((v) => {
            const doc = facility.doctors.find((d) => d.name === v.doctor)!;
            return (
              <div className="visit-row" role="row" key={v.id}>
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
                      {t("Documentation pending", "दस्तावेज़ लंबित", "नोंद प्रलंबित")}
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
                  {check && v.state === "booked" && !v.arrived && (
                    <button
                      disabled={offline || rows.length !== 1}
                      className="primary"
                      onClick={() => arrive(v.id)}
                    >
                      {t("Confirm arrival", "उपस्थिति दर्ज करें", "हजेरी नोंदवा")}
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
                      {v === next && !d.blocked && (
                        <>
                          <button
                            className="primary"
                            disabled={offline || pendingId === v.id}
                            onClick={(e) => {
                              if (e.detail <= 1) act(v.id, "enter");
                            }}
                          >
                            {t("Confirm entry", "प्रवेश की पुष्टि", "प्रवेश पुष्टी")} ·{" "}
                            {v.token}
                          </button>
                          {v.state === "waiting" && v.hold === undefined && (
                            <button
                              disabled={offline || pendingId === v.id}
                              onClick={() => act(v.id, "call")}
                            >
                              {t("Call token", "टोकन बुलाएँ", "टोकन पुकारा")}
                            </button>
                          )}
                        </>
                      )}
                      {v.state === "called" &&
                        v.called !== undefined &&
                        now < v.called + 5 && (
                          <small>
                            {t("Grace until", "प्रतीक्षा तक", "प्रतीक्षा पर्यंत")}{" "}
                            {clock(v.called + 5)}
                          </small>
                        )}
                      {!d.blocked && canHold(v, now) && (
                        <button
                          className="hold-button"
                          disabled={offline || pendingId === v.id}
                          onClick={() => {
                            setCandidate(v);
                            dialog.current?.showModal();
                          }}
                        >
                          {t("Hold", "होल्ड करें", "होल्ड करा")}
                        </button>
                      )}
                    </>
                  )}
                  {queue && v.state === "missed" && v.hold === undefined && (
                    <button disabled={offline} onClick={() => assist(v.id)}>
                      {t(
                        "Recall assistance",
                        "दोबारा बुलाने में सहायता",
                        "पुन्हा बोलावण्यास मदत",
                      )}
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
                {recall === v.id && (
                  <p role="cell" className="exception">
                    {t(
                      "Verify return with the doctor. First verified recall follows active consultation and valid calls. No reordering.",
                      "डॉक्टर से वापसी जाँचें। पहले सत्यापित पुनर्बुलावे की बारी वर्तमान परामर्श और वैध बुलावे के बाद है।",
                      "डॉक्टरांकडून परत येणे तपासा. प्रथम पडताळलेला पुकारा चालू तपासणी व वैध पुकार्यानंतर येतो.",
                    )}
                  </p>
                )}
              </div>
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
                            onClick={() => act(v.id, "return")}
                          >
                            {unhold}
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
            onClose={() => setCandidate(undefined)}
            ref={dialog}
            aria-labelledby="hold-title"
          >
            <div className="stack">
              <h2 id="hold-title">
                {t("Hold", "होल्ड करें", "होल्ड करा")} · {token} {candidate?.token}
              </h2>
              <p>
                {candidate?.person.name} · {d.name} · {clock(now)} –{" "}
                {clock(now + 30)}
              </p>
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
              {candidate?.state !== "booked" && (
                <button
                  className="hold-button"
                  disabled={offline}
                  onClick={() => confirmHold("hold")}
                >
                  {absence}
                </button>
              )}
              <button
                className="secondary"
                disabled={offline}
                onClick={() => confirmHold("defer")}
              >
                {request}
              </button>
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
