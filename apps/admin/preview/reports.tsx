import { useFormats, useText } from "./locale";
import { useState } from "react";
import { Choice, Table } from "./main";
import { totals, date, type Platform } from "./model";
import type { Props } from "./management";
const exceptions = [
  "Duplicate charge",
  "Failed debit",
  "Incorrect amount",
  "Undelivered service",
  "Late payment",
  "Unresolved payment",
  "Hospital disruption",
];
export function Reports({
  p,
  page,
  rows,
  update,
  range,
  from,
  to,
}: Props & {
  rows: Platform["visits"];
  range: (n: number) => boolean;
  from: string;
  to: string;
}) {
  const t = useText();
  const { money, stamp, time, dayLabel } = useFormats();
  const [scope, S] = useState("All"),
    [ref, R] = useState(""),
    [issue, I] = useState(exceptions[0]),
    [file, F] = useState(""),
    [receipt, B] = useState("");
  if (!p.can("Reports")) return <p>{t("Reporting permission required")}</p>;
  const h = p.h,
    vs = rows.filter((v) => scope === "All" || v.h === h.id),
    f = totals(vs),
    alerts = p.alerts.filter((a) => range(a.time)),
    cost = alerts.reduce((s, a) => s + a.cost, 0);
  const completed = vs.filter((v) => v.status === "Completed");
  const days = [...new Set(vs.map((v) => date(v.time)))].sort();
  const hours = vs.map((v) => new Date(v.time + 19800000).getUTCHours());
  const peak = hours.sort(
    (a, b) =>
      hours.filter((x) => x === b).length - hours.filter((x) => x === a).length,
  )[0];
  const peakLabel = vs.length
    ? time(Date.parse(date(p.now) + "T00:00:00+05:30") + peak * 3600000)
    : "—";
  const mean = (ns: number[]) =>
    ns.length > 1
      ? (ns.reduce((a, b) => a + b, 0) / ns.length).toFixed(1) + " " + t("min")
      : "Insufficient data";
  const stats = [
    ["Gross", money(f.gross)],
    ["UPI / cash", money(f.upi) + " / " + money(f.cash)],
    ["Settled & remitted", money(f.received)],
    [
      "Pending provider / cash",
      money(f.gross - f.received - f.outstanding) +
        " / " +
        money(f.outstanding),
    ],
    ...(scope === "All"
      ? [
          ["Estimated messaging", money(cost)],
          ["Net after estimated messaging", money(f.received - cost)],
        ]
      : []),
  ];
  function request(
    action: string,
    permission: string,
    apply: () => void,
    valid: () => boolean,
  ) {
    return () => {
      p.ask(
        action,
        "#" + h.id + " " + h.name,
        permission,
        action,
        ref,
        apply,
        valid,
        "",
        h,
      );
      update();
    };
  }
  return (
    <>
      <div className="bar">
        <Choice
          label="Report scope"
          value={scope}
          options={[
            "All",
            ...p.hospitals.map((x) => "#" + x.id + " " + x.name),
          ]}
          set={(s) => {
            if (s !== "All") p.selected = Number(s.split(" ")[0].slice(1));
            S(s);
            R("");
            B("");
            F("");
            update();
          }}
        />
        {["PDF", "Excel", "CSV"].map((x) => (
          <button key={x} onClick={() => F(x)}>
            {x}
          </button>
        ))}
      </div>
      {file && (
        <p>
          {file} {t("preview only ·")} {t(scope)} · {dayLabel(from)} –{" "}
          {dayLabel(to)} · {vs.length} {t("masked rows · no file issued")}
        </p>
      )}
      {!vs.length && <p>{t("No appointments in this period")}</p>}
      <Table heads="Reconciliation|Amount" rows={stats} />
      <Table
        heads="Day|Visits|Regular|Paid|Collected|Received"
        rows={days.map((d) => {
          const a = vs.filter((v) => date(v.time) === d),
            t = totals(a);
          return [
            d,
            a.length,
            a.filter((v) => v.mode === "Regular").length,
            a.filter((v) => v.paid).length,
            money(t.gross),
            money(t.received),
          ];
        })}
      />
      {page === 5 ? (
        <>
          <h2>{t("Operations")}</h2>
          <Table
            heads="Indicator|Result"
            rows={[
              ["Peak hour IST", peakLabel],
              [
                "Wait under 15 / 15–29 / 30+ min",
                [
                  completed.filter((v) => v.wait < 15),
                  completed.filter((v) => v.wait >= 15 && v.wait < 30),
                  completed.filter((v) => v.wait >= 30),
                ]
                  .map((a) => a.length)
                  .join(" / "),
              ],
              [
                "Capacity used (16 places per reporting day)",
                days.length
                  ? Math.round((vs.length * 100) / (days.length * 16)) + "%"
                  : "—",
              ],
              [
                "Disruptions",
                vs.filter((v) => v.status === "Disrupted").length,
              ],
              [
                "Held / recalled",
                vs.filter((v) => v.held).length +
                  " / " +
                  vs.filter((v) => v.recalled).length,
              ],
              ["Mean consultation", mean(completed.map((v) => v.duration))],
              [
                "Mean absolute prediction error",
                mean(completed.map((v) => v.error)),
              ],
              ["Branches with visits", new Set(vs.map((v) => v.h)).size],
              [
                "Support cases",
                p.cases.filter(
                  (c) => range(c.time) && (scope === "All" || c.h === h.id),
                ).length,
              ],
              ...(scope === "All"
                ? [
                    [
                      "Delivered / attempted jobs",
                      alerts.filter((a) => a.status === "Delivered").length +
                        " / " +
                        alerts.length,
                    ],
                  ]
                : []),
            ]}
          />
        </>
      ) : (
        <>
          <p>
            {t(
              "₹20 inclusive · ₹0 walk-ins · No priority, surcharge, consultation billing or revenue share. Ordinary cancellation and no-show do not qualify for corrections.",
            )}
          </p>
          {scope === "All" ? (
            <p>
              {t("Select a branch to review cash permissions and exceptions.")}
            </p>
          ) : (
            <article>
              <h2>
                {scope} {t("· Cash")} {t(h.cash ? "enabled" : "disabled")}
              </h2>
              <label>
                {t("Fictional evidence reference")}
                <input value={ref} onChange={(e) => R(e.target.value)} />
              </label>
              {!h.cash ? (
                <button
                  onClick={request(
                    "Accept cash",
                    "Cash acceptance",
                    () => (h.cash = true),
                    () => h.status === "Active",
                  )}
                >
                  {t("Authorize cash")}
                </button>
              ) : !h.collector ? (
                h.members
                  .filter(
                    (m) => m.role === "Receptionist" && m.status === "Approved",
                  )
                  .map((m) => (
                    <button
                      key={m.person}
                      onClick={request(
                        "Collector " + m.person,
                        "Collector",
                        () => (h.collector = m.person),
                        () => h.cash && h.status === "Active",
                      )}
                    >
                      {t("Authorize")} {m.person}
                    </button>
                  ))
              ) : (
                <p>
                  {t("Collector ·")} {h.collector}
                </p>
              )}
              <Choice
                label="Exception"
                value={issue}
                set={I}
                options={exceptions}
              />
            </article>
          )}
          {scope !== "All" && (
            <details>
              <summary>
                {t("Collection and remittance history ·")} {scope}
              </summary>
              <Table
                heads="Time|Operator|Activity|Branch|Reason|Outcome"
                rows={p.audit.filter(
                  (a) =>
                    a[3].startsWith("#" + h.id + " ") &&
                    /cash|collector|SIM-/i.test(a[2]),
                )}
              />
            </details>
          )}
          <label>
            {t("Find payment")}
            <input value={receipt} onChange={(e) => B(e.target.value)} />
          </label>
          <Table
            heads="Booking / receipt|Method|Gross|Status|Review"
            rows={vs
              .filter((v) => ("SIM-" + v.id).includes(receipt))
              .map((v) => {
                const id = "SIM-" + v.id;
                return [
                  <span key={id}>
                    #{v.h} · {id}
                    <br />
                    {stamp(v.time)}
                    {v.paid > 0 && (
                      <details>
                        <summary>{t("Receipt")}</summary>SIM-R{v.id} · #{v.h} ·{" "}
                        {money(v.paid)} {t("inclusive ·")} {t(v.mode)}
                      </details>
                    )}
                  </span>,
                  t(v.mode) + (v.upgrade ? " " + t("upgrade") : ""),
                  money(v.paid),
                  !v.paid
                    ? v.mode === "Regular"
                      ? "Free"
                      : "Unresolved"
                    : v.settled
                      ? v.mode === "Cash"
                        ? "Remitted"
                        : "Settled"
                      : "Outstanding",
                  scope !== "All" && (
                    <div key={id}>
                      {v.mode === "Regular" ? (
                        <button
                          onClick={() => {
                            if (!p.collect(v.id))
                              p.message =
                                "Check branch, permission and collector";
                            update();
                          }}
                        >
                          {t("Record upgrade")}
                        </button>
                      ) : (
                        <>
                          {!!v.paid && !v.settled && (
                            <button
                              onClick={request(
                                (v.mode === "Cash" ? "Remit " : "Settle ") + id,
                                "Reconciliation",
                                () => (v.settled = true),
                                () => !v.settled,
                              )}
                            >
                              {t("Reconcile")}
                            </button>
                          )}
                          {t(v.correction) || (
                            <button
                              onClick={request(
                                issue + " " + id,
                                "Correction",
                                () => (v.correction = "Pending reconciliation"),
                                () => !v.correction,
                              )}
                            >
                              {t("Request correction")}
                            </button>
                          )}
                          {v.correction === "Pending reconciliation" && (
                            <button
                              onClick={request(
                                "Close exception " + id,
                                "Reconciliation",
                                () => (v.correction = "Completed"),
                                () => v.correction === "Pending reconciliation",
                              )}
                            >
                              {t("Complete")}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  ),
                ];
              })}
          />
        </>
      )}
    </>
  );
}
