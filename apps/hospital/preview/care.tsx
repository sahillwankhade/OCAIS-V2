import { useState } from "react";
import { clock } from "./operations";
import { useLabels, type Visit } from "./visits";

export type RecordEntry = {
  draft?: string;
  text?: string;
  final?: boolean;
  history?: string[];
  date?: string;
  reminder?: boolean;
  done?: boolean;
};
export type Chart = Record<string, RecordEntry>;
export function PatientContext({ visit }: { visit: Visit }) {
  const { t } = useLabels();
  const unknown = t("Unknown", "अज्ञात", "अज्ञात");
  return (
    <details className="panel">
      <summary>
        {t(
          "Patient-reported information",
          "रोगी द्वारा दी गई जानकारी",
          "रुग्णाने दिलेली माहिती",
        )}{" "}
        · {visit.token}
      </summary>
      <small>
        {t(
          "Current care only · unverified sample",
          "केवल वर्तमान देखभाल · अपुष्ट नमूना",
          "फक्त सध्याची काळजी · अप्रमाणित नमुना",
        )}
      </small>
      {visit.token === "042" ? (
        <dl className="facts">
          {[
            [t("Blood group", "रक्त समूह", "रक्तगट"), "O+"],
            [t("Allergies", "एलर्जी", "अॅलर्जी"), unknown],
            [t("Conditions", "स्वास्थ्य स्थितियाँ", "आरोग्य स्थिती"), unknown],
            [t("Current medicines", "वर्तमान दवाएँ", "चालू औषधे"), unknown],
            [
              t("Previous surgeries", "पूर्व सर्जरी", "पूर्वीच्या शस्त्रक्रिया"),
              unknown,
            ],
            [
              t("History", "इतिहास", "इतिहास"),
              t("Previous visit", "पिछली मुलाकात", "पूर्वीची भेट"),
            ],
            [t("Height / weight", "ऊँचाई / वजन", "उंची / वजन"), "168 cm / 64 kg"],
            [
              t("Assistance", "सहायता", "मदत"),
              t("Step-free access", "बिना सीढ़ी प्रवेश", "पायरीविना प्रवेश"),
            ],
          ].map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>
          {t(
            "No information shared. Allergy status unknown.",
            "जानकारी साझा नहीं की गई। एलर्जी अज्ञात।",
            "माहिती दिलेली नाही. अॅलर्जी अज्ञात.",
          )}
        </p>
      )}
    </details>
  );
}
export function Editor({
  visit,
  entry,
  save,
  disabled,
}: {
  visit: Visit;
  entry: RecordEntry;
  save: (patch: RecordEntry) => void;
  disabled: boolean;
}) {
  const { t, token } = useLabels();
  const [value, edit] = useState(entry.draft ?? entry.text ?? "");
  const [correction, correct] = useState(
    Boolean(entry.final && entry.draft !== undefined),
  );
  const [date, pick] = useState(entry.date ?? "");
  const [reminder, prefer] = useState(entry.reminder ?? false);
  const changed = value.trim() !== entry.text;
  return (
    <section className="panel stack note">
      <h2>
        {token} {visit.token} · {visit.person.name} · {visit.person.id}
      </h2>
      <small>
        {t(
          "Restricted to treating Doctor",
          "केवल उपचार करने वाले डॉक्टर",
          "फक्त उपचार करणारे डॉक्टर",
        )}{" "}
        · {visit.started !== undefined && clock(visit.started)}{" "}
        {visit.elapsed !== undefined &&
          " – " + clock((visit.started ?? 0) + visit.elapsed)}
      </small>
      <strong role="status">
        {entry.final
          ? t("Finalized", "अंतिम", "अंतिम")
          : entry.text
            ? t(
                "Saved · finalization pending",
                "सहेजा · अंतिम रूप बाकी",
                "जतन केले · अंतिम करणे बाकी",
              )
            : t("Documentation pending", "दस्तावेज़ लंबित", "नोंद प्रलंबित")}
      </strong>
      {entry.final && !correction ? (
        <>
          <p>{entry.text}</p>
          <button disabled={disabled} onClick={() => correct(true)}>
            {t("Correct note", "नोट सुधारें", "नोंद सुधारा")}
          </button>
        </>
      ) : (
        <>
          <label>
            {t("Short note", "संक्षिप्त नोट", "संक्षिप्त नोंद")}
            <textarea
              rows={3}
              maxLength={300}
              value={value}
              disabled={disabled}
              onChange={(e) => {
                edit(e.target.value);
                save({ draft: e.target.value });
              }}
            />
          </label>
          <div className="row">
            <button
              disabled={disabled || !value.trim() || !changed}
              onClick={() => {
                save({
                  text: value.trim(),
                  draft: undefined,
                  ...(correction && entry.text
                    ? { history: [...(entry.history ?? []), entry.text] }
                    : {}),
                });
                correct(false);
              }}
            >
              {correction
                ? t("Save correction", "सुधार सहेजें", "दुरुस्ती जतन करा")
                : t("Save note", "नोट सहेजें", "नोंद जतन करा")}
            </button>
            {correction ? (
              <button
                onClick={() => {
                  correct(false);
                  edit(entry.text ?? "");
                  save({ draft: undefined });
                }}
              >
                {t("Cancel", "रद्द करें", "रद्द करा")}
              </button>
            ) : (
              <button
                disabled={disabled || !entry.text || changed}
                className="primary"
                onClick={() => save({ final: true })}
              >
                {t("Finalize note", "नोट अंतिम करें", "नोंद अंतिम करा")}
              </button>
            )}
          </div>
        </>
      )}
      {entry.history?.length ? (
        <details>
          <summary>
            {t("Correction history", "सुधार इतिहास", "दुरुस्ती इतिहास")}
          </summary>
          {entry.history.map((x, i) => (
            <p key={i}>
              {i + 1} · {visit.doctor} · {x}
            </p>
          ))}
        </details>
      ) : null}
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled && date > "2026-12-13")
            save({ date, reminder, done: false });
        }}
      >
        <label>
          {t("Recommended date", "सुझाई तारीख", "सुचवलेली तारीख")}
          <input
            type="date"
            required
            min="2026-12-14"
            value={date}
            onChange={(e) => pick(e.target.value)}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={reminder}
            onChange={(e) => prefer(e.target.checked)}
          />
          {t(
            "Patient requested reminders",
            "रोगी ने अनुस्मारक माँगा",
            "रुग्णाने स्मरणपत्र मागितले",
          )}
        </label>
        <button
          disabled={
            disabled ||
            !date ||
            (date === entry.date && reminder === entry.reminder)
          }
        >
          {t("Recommend follow-up", "अगली मुलाकात सुझाएँ", "पुढील भेट सुचवा")}
        </button>
        <small role="status">
          {entry.date && entry.date + " · "}
          {t(
            "Recommendation only. Book on the day. No token or message issued.",
            "केवल सुझाव। उसी दिन बुक करें। टोकन या संदेश जारी नहीं।",
            "फक्त शिफारस. त्याच दिवशी नोंदणी करा. टोकन किंवा संदेश दिलेला नाही.",
          )}
        </small>
      </form>
    </section>
  );
}

export function VisitList({
  visits,
  chart,
  review,
  mode,
}: {
  visits: Visit[];
  chart: Chart;
  review: (v: Visit) => void;
  mode: "pending" | "visits" | "followups";
}) {
  const { t, states, token } = useLabels();
  const [query, search] = useState("");
  const [state, filter] = useState("");
  const list = visits.filter((v) =>
    mode === "pending"
      ? v.state === "completed" && !chart[v.id]?.final
      : mode === "followups"
        ? chart[v.id]?.date
        : (!state || v.state === state) &&
          [v.token, v.person.id, v.person.name].some((x) =>
            x.toLowerCase().includes(query.trim().toLowerCase()),
          ),
  );
  return (
    <section className="stack panel">
      {mode === "pending" && (
        <h2>
          {t("Pending documentation", "लंबित दस्तावेज़", "प्रलंबित नोंदी")} ·{" "}
          {list.length}
        </h2>
      )}
      {mode === "visits" && (
        <div className="row">
          <label>
            {t("Search visits", "मुलाकात खोजें", "भेट शोधा")}
            <input
              type="search"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
          <label>
            {t("Visit state", "स्थिति", "स्थिती")}
            <select value={state} onChange={(e) => filter(e.target.value)}>
              <option value="">{t("All", "सभी", "सर्व")}</option>
              {Object.entries(states).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      {mode === "followups" && (
        <p>
          {t(
            "Recommendations only. Patients book on the day. Reminders follow consent the day before and at opening.",
            "केवल सुझाव। उसी दिन बुकिंग। सहमति पर एक दिन पहले और बुकिंग खुलने पर अनुस्मारक।",
            "फक्त शिफारसी. त्याच दिवशी नोंदणी. संमतीनुसार आदल्या दिवशी आणि नोंदणी सुरू होताना स्मरणपत्र.",
          )}
        </p>
      )}
      {!list.length && (
        <p>{t("No matching visits", "कोई मिलान नहीं", "नोंद नाही")}</p>
      )}
      {list.map((v) => {
        const entry = chart[v.id];
        const care = v.state === "completed" || v.state === "consulting";
        return (
          <div className="doctor-line" key={v.id}>
            <div>
              <strong>
                {token} {v.token} · {v.person.name}
              </strong>
              {states[v.state]} {v.started !== undefined && clock(v.started)}{" "}
              {v.started !== undefined &&
                v.elapsed !== undefined &&
                " – " +
                  clock(v.started + v.elapsed) +
                  " · " +
                  v.elapsed +
                  " " +
                  t("min", "मिनट", "मिनिटे")}
              {v.holdHistory && (
                <small>
                  {states.held} · {v.holdHistory.map(clock).join(", ")}
                </small>
              )}
              {v.returnHistory && (
                <small>
                  {t("Verified return", "सत्यापित वापसी", "पडताळलेले पुनरागमन")} ·{" "}
                  {v.returnHistory.map(clock).join(", ")}
                </small>
              )}
            </div>
            {mode === "followups" ? (
              <div>
                {entry.date} ·{" "}
                {entry.done ? states.completed : t("Pending", "लंबित", "प्रलंबित")}
                <small>
                  {entry.reminder
                    ? t("Reminders requested", "अनुस्मारक माँगा", "स्मरणपत्र मागितले")
                    : t("Reminders off", "अनुस्मारक बंद", "स्मरणपत्र बंद")}
                </small>
              </div>
            ) : care ? (
              <span>
                {entry?.final
                  ? t("Finalized", "अंतिम", "अंतिम")
                  : t("Documentation pending", "दस्तावेज़ लंबित", "नोंद प्रलंबित")}
              </span>
            ) : (
              <small>
                {t(
                  "Note access restricted",
                  "नोट पहुँच प्रतिबंधित",
                  "नोंद प्रवेश मर्यादित",
                )}
              </small>
            )}
            {care && (
              <button onClick={() => review(v)}>
                {t("Review", "समीक्षा", "पुनरावलोकन")} · {v.token}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
