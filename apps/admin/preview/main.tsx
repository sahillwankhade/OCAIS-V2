import { ReadingControls } from "../../../packages/ui/src/reading";
import { Locale, useFormats, useText } from "./locale";
import { useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Brand } from "../../../packages/ui/src/components";

import "./platform.css";
import { Platform, date, day, totals, missing } from "./model";
const names = [
  "Overview|अवलोकन|आढावा",
  "Hospitals|अस्पताल|रुग्णालये",
  "Staff oversight|कर्मचारी निरीक्षण|कर्मचारी देखरेख",
  "Approvals|अनुमोदन|मंजुरी",
  "Finance|वित्त|वित्त",
  "Analytics|विश्लेषण|विश्लेषण",
  "Notifications|सूचनाएँ|सूचना",
  "Support|सहायता|मदत",
  "Maintenance|रखरखाव|देखभाल",
  "Audit and security|लेखा और सुरक्षा|लेखापरीक्षण आणि सुरक्षा",
  "Account settings|खाता सेटिंग|खाते सेटिंग्ज",
];
export function Table({ heads, rows }: { heads: string; rows: ReactNode[][] }) {
  const t = useText();
  const { stamp, dayLabel } = useFormats();
  return rows.length ? (
    <table>
      <thead>
        <tr>
          {heads.split("|").map((x) => (
            <th scope="col" key={x}>
              {t(x)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((x, j) => (
              <td key={j} data-title={t(heads.split("|")[j])}>
                {typeof x === "string" && !(heads === "Field|Value" && j === 1)
                  ? j === 0 &&
                    (heads.startsWith("IST|") || heads.startsWith("Time|")) &&
                    Number.isFinite(Date.parse(x))
                    ? stamp(Date.parse(x))
                    : j === 0 && heads.startsWith("Day|")
                      ? dayLabel(x)
                      : t(x)
                  : x}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <p>{t("No matching records")}</p>
  );
}
export function Choice({
  label,
  value,
  options,
  set,
  langs,
}: {
  label: string;
  value: string;
  options: string[];
  set: (v: string) => void;
  langs?: readonly string[];
}) {
  const t = useText();
  return (
    <label>
      {t(label)}
      <select value={value} onChange={(e) => set(e.target.value)}>
        {options.map((x, i) => (
          <option key={x} value={x} lang={langs?.[i]}>
            {t(x)}
          </option>
        ))}
      </select>
    </label>
  );
}
import { Operations } from "./operations";
import { Reports } from "./reports";
import { Management } from "./management";
function App() {
  const [, refresh] = useState(0);
  useEffect(() => {
    const id = setInterval(() => refresh((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);
  const update = () => refresh((n) => n + 1);
  const [p] = useState(() => new Platform()),
    [page, show] = useState(0),
    [lang, L] = useState(0),
    [period, P] = useState("Daily"),
    [start, S] = useState(date(p.now)),
    [end, E] = useState(date(p.now)),
    [menu, M] = useState(false);
  const t = useText(lang);
  const { money, stamp, dayLabel } = useFormats(lang);
  const nav = names.map((x) => x.split("|")[lang]);
  function go(i: number) {
    p.message = "";
    show(i);
    M(false);
    P(i === 4 ? "Monthly" : "Daily");
    requestAnimationFrame(() => document.querySelector("h1")?.focus());
  }
  const today = date(p.now),
    from =
      period === "Custom"
        ? start
        : period === "Monthly"
          ? today.slice(0, 7) + "-01"
          : period === "Yearly"
            ? today.slice(0, 4) + "-01-01"
            : period === "Weekly"
              ? date(p.now - 6 * day)
              : today,
    to = period === "Custom" ? end : today;
  const range = (time: number) =>
    !!from && !!to && date(time) >= from && date(time) <= to;
  const rows = p.visits.filter((v) => range(v.time)),
    prior = p.visits.filter((v) =>
      range(v.time + Date.parse(to) - Date.parse(from) + day),
    ),
    f = totals(rows);
  const links = (items: [string, ReactNode, number][]) => (
    <div className="tiles">
      {items.map(([label, value, i]) => (
        <button key={label} onClick={() => go(i)}>
          {t(label)}
          <strong>{value}</strong>
        </button>
      ))}
    </div>
  );
  return (
    <Locale.Provider value={lang}>
      <div className="oc platform">
        <aside
          onKeyDown={(e) => {
            if (e.key === "Escape" && menu) {
              M(false);
              e.currentTarget.querySelector("button")?.focus();
            }
          }}
        >
          <Brand />
          <button
            className="menu"
            aria-controls="destinations"
            aria-expanded={menu}
            onClick={() => M(!menu)}
          >
            {t("Menu")}
          </button>
          <nav
            id="destinations"
            aria-label={t("Navigation")}
            className={menu ? "open" : ""}
          >
            {nav.map((x, i) => (
              <button
                key={i}
                aria-current={i === page ? "page" : undefined}
                onClick={() => go(i)}
              >
                {x}
              </button>
            ))}
          </nav>
        </aside>
        <main>
          <header>
            <b>
              {
                [
                  "Super Admin · Synthetic preview",
                  "सुपर एडमिन · नमूना",
                  "सुपर ॲडमिन · नमुना",
                ][lang]
              }
            </b>
            <Choice
              label="Language"
              options={["English", "हिन्दी", "मराठी"]}
              langs={["en", "hi", "mr"]}
              value={["English", "हिन्दी", "मराठी"][lang]}
              set={(v) => {
                const i = ["English", "हिन्दी", "मराठी"].indexOf(v);
                L(i);
                document.documentElement.lang = ["en", "hi", "mr"][i];
              }}
            />
            <Choice
              label="Simulate operator"
              value={p.actor.name}
              options={p.operators
                .filter((o) => o.status === "Active")
                .map((o) => o.name)}
              set={(v) => {
                p.actor = p.operators.find((o) => o.name === v)!;
                p.fresh = 0;
                go(0);
                update();
              }}
            />
            <ReadingControls
              locale={lang === 0 ? "en" : lang === 1 ? "hi" : "mr"}
            />
          </header>
          <div role="status" className="feedback">
            {t(p.message)}
          </div>
          <h1 tabIndex={-1}>{nav[page]}</h1>
          {[0, 4, 5].includes(page) && (
            <section className="bar">
              <Choice
                label="Period"
                options={["Daily", "Weekly", "Monthly", "Yearly", "Custom"]}
                value={period}
                set={P}
              />
              {period === "Custom" ? (
                <>
                  {[start, end].map((v, i) => (
                    <label key={i}>
                      {t(i ? "Through" : "From")}
                      <input
                        type="date"
                        required
                        value={v}
                        onChange={(e) => (i ? E : S)(e.target.value)}
                      />
                    </label>
                  ))}
                  {(!from || !to || from > to) && (
                    <span role="alert">{t("Choose a valid interval")}</span>
                  )}
                </>
              ) : (
                <span>
                  {dayLabel(from)} – {dayLabel(to)} · IST
                </span>
              )}
            </section>
          )}
          {page === 0 && (
            <>
              <h2>
                {["Appointments", "अपॉइंटमेंट", "भेटी"][lang]} · {rows.length}
              </h2>
              <p>
                {prior.length
                  ? rows.length - prior.length + " " + t("vs previous period")
                  : t("Insufficient comparison data")}{" "}
                · {rows.filter((v) => v.mode === "Regular").length}{" "}
                {t("regular /")} {rows.filter((v) => v.paid).length}{" "}
                {t("paid /")}{" "}
                {rows.filter((v) => !v.paid && v.mode !== "Regular").length}{" "}
                {t("unresolved")}
              </p>
              {!rows.length ? (
                <p>{t("No appointments in this period")}</p>
              ) : (
                links(
                  ["Completed", "Waiting", "Disrupted"].map((x) => [
                    x,
                    rows.filter((v) => v.status === x).length,
                    5,
                  ]),
                )
              )}
              {p.can("Reports") &&
                links([
                  ["Booking revenue", money(f.gross), 4],
                  ["Cash collected", money(f.cash), 4],
                  ["Awaiting remittance", money(f.outstanding), 4],
                ])}
              <h2>
                {t("Platform status")} · {stamp(p.now)}
              </h2>
              {links([
                [
                  "Active / registered",
                  p.hospitals.filter((h) => h.status === "Active").length +
                    " / " +
                    p.hospitals.length,
                  1,
                ],
                [
                  "Awaiting verification",
                  p.hospitals.filter((h) => !h.verified).length,
                  1,
                ],
                [
                  "Active doctors",
                  p.hospitals
                    .filter((h) => h.status === "Active")
                    .flatMap((h) => h.members)
                    .filter(
                      (m) => m.role === "Doctor" && m.status === "Approved",
                    ).length,
                  2,
                ],
                ["Approvals", p.pending.length, 3],
                [
                  "Delivery failures",
                  p.alerts.filter((a) => a.status === "Failed").length,
                  6,
                ],
                [
                  "Open cases",
                  p.cases.filter((c) => c.status !== "Closed").length,
                  7,
                ],
              ])}
              <Table
                heads="Branch|Onboarding|Service health"
                rows={p.hospitals.map((h) => [
                  h.name + " · " + h.city,
                  7 - missing(h).length + " / 7",
                  h.status === "Active" ? h.health : h.status,
                ])}
              />
            </>
          )}
          {[1, 2, 3, 10].includes(page) && (
            <Management
              key={page + p.actor.name}
              {...{ p, page, go, update }}
            />
          )}
          {(page === 4 || page === 5) && (
            <Reports
              key={page}
              {...{ p, page, go, update, rows, range, from, to }}
            />
          )}
          {page >= 6 && page <= 9 && (
            <Operations key={page} {...{ p, page, go, update }} />
          )}
        </main>
      </div>
    </Locale.Provider>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
