import { useText } from "./locale";
import { useState } from "react";
import type { Props } from "./management";
import { Table, Choice } from "./main";
import { useFormats } from "./locale";
const health = [
  "Recovery verified",
  "Device disconnected",
  "Hospital connectivity uncertain",
  "Operations unavailable",
  "Reconnecting",
  "Reconciliation pending",
];
export function Operations({ p, page, go, update }: Props) {
  const t = useText();
  const { money, stamp } = useFormats();
  const [q, Q] = useState(""),
    [body, B] = useState(""),
    [audience, A] = useState("Patient"),
    [scope, S] = useState("Platform"),
    [start, T] = useState(""),
    [end, E] = useState(""),
    [filter, F] = useState("All");
  const search = (
    <label>
      {t("Search")}
      <input value={q} onChange={(e) => Q(e.target.value)} />
    </label>
  );
  const matches = (values: string[]) =>
    [...values, ...values.map(t)]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase());
  function log(action: string, scope: string, status: string, reason: string) {
    p.log(action, scope, status, reason);
    update();
  }
  if (page === 9 && !p.can("Restricted access"))
    return <p>{t("Security permission required")}</p>;
  if (page === 9)
    return (
      <>
        <p>
          {t(
            "Append-only sample history · No clinical browsing. Restricted review covers one masked incident field for 15 minutes at most. No data released.",
          )}
        </p>
        <div className="fields">
          <label>
            {t("Incident and minimum field")}
            <input value={scope} onChange={(e) => S(e.target.value)} />
          </label>
          <label>
            {t("Justification")}
            <input value={body} onChange={(e) => B(e.target.value)} />
          </label>
        </div>
        <button
          onClick={() => {
            p.ask(
              "Restricted review",
              scope,
              "Restricted access",
              body,
              "Masked incident · 15 minutes",
              () => {},
              () => scope !== "Platform" && !!scope.trim(),
            );
            update();
          }}
        >
          {t("Request restricted review")}
        </button>
        {search}
        <Table
          heads="IST|Actor|Action|Scope|Reason|Outcome"
          rows={p.audit.filter(matches)}
        />
      </>
    );
  if (!p.can("Operations") && !(page === 8 && p.can("Publisher")))
    return <p role="alert">{t("Operations permission required")}</p>;
  if (page === 6)
    return (
      <>
        <p>
          {t(
            "Routine · In-app and Web Push first. Essential · MSG91 WhatsApp and SMS. Provider sample degraded. Only consented transient failures qualify for up to three retries per job before expiry.",
          )}
        </p>
        <Table
          heads="Job / locale|Channel|Status|Estimate|Retry|Action"
          rows={p.alerts.map((a, i) => {
            function transition(s: string) {
              if (s === "Retried") a.retries++;
              a.status = s;
              log("Delivery", "Job " + (i + 1), s, a.channel);
            }
            return [
              i + 1 + " · " + ["EN", "HI", "MR"][i % 3],
              a.channel,
              a.status,
              money(a.cost),
              a.retries,
              <div key={i}>
                {a.status === "Failed" && a.retries < 3 && (
                  <button onClick={() => transition("Retried")}>
                    {t("Retry")}
                  </button>
                )}
                {["Retried", "Queued"].includes(a.status) && (
                  <>
                    <button onClick={() => transition("Delivered")}>
                      {t("Deliver")}
                    </button>
                    <button onClick={() => transition("Failed")}>
                      {t("Transient failure")}
                    </button>
                  </>
                )}
                {["Retried", "Queued", "Failed"].includes(a.status) && (
                  <button onClick={() => transition("Expired")}>
                    {t("Expire")}
                  </button>
                )}
              </div>,
            ];
          })}
        />
      </>
    );
  if (page === 7)
    return (
      <>
        {search}
        <Choice
          label="Status"
          options={["All", "Open", "Escalated", "Closed"]}
          value={filter}
          set={F}
        />
        {p.cases
          .filter(
            (c) =>
              matches([c.owner, c.category, c.priority, String(c.h)]) &&
              (filter === "All" || filter === c.status),
          )
          .map((c) => {
            function change(value: string) {
              c.history.push(p.actor.name + " · " + value);
              log("Support", "#" + c.h + " " + c.category, value, c.priority);
            }
            return (
              <article key={t(c.category)}>
                <b>
                  {t(c.category)} · {t(c.priority)} · {t(c.status)}
                </b>
                <p>
                  {t(c.owner)} · {c.history.map(t).join(" → ")}
                </p>
                <button
                  onClick={() => {
                    p.selected = c.h;
                    go(2);
                  }}
                >
                  {t("Branch #")}
                  {c.h}
                </button>
                {c.status !== "Closed" && (
                  <>
                    <button
                      onClick={() => {
                        c.owner = p.actor.name;
                        change("Assigned");
                      }}
                    >
                      {t("Assign to me")}
                    </button>
                    <button
                      onClick={() => {
                        c.priority = "High";
                        c.status = "Escalated";
                        change(c.status);
                      }}
                    >
                      {t("Escalate")}
                    </button>
                    <button
                      onClick={() => {
                        c.status = "Closed";
                        change(c.status);
                      }}
                    >
                      {t("Close")}
                    </button>
                  </>
                )}
              </article>
            );
          })}
        <p>
          {t(
            "Recovery and corrections require separate reviews. No medical records attached.",
          )}
        </p>
      </>
    );
  return (
    <>
      <h2>{t("Informational notices")}</h2>
      <p>
        {t(
          "No publication outside this preview. Notices never close a branch or cancel appointments.",
        )}
      </p>
      {p.can("Publisher") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const a = Date.parse(start + "+05:30"),
              b = Date.parse(end + "+05:30");
            if (!(a < b) || !body.trim() || !q.trim()) {
              p.message = "Check message and expiry after start";
              update();
              return;
            }
            p.notices.push({
              title: q,
              body,
              audience,
              scope,
              start: a,
              end: b,
              status: "Draft",
            });
            log("Notice", scope, "Draft", q);
            Q("");
            B("");
          }}
        >
          <div className="fields">
            <label>
              {t("Title")}
              <input required value={q} onChange={(e) => Q(e.target.value)} />
            </label>
            <label>
              {t("Message")}
              <textarea
                required
                value={body}
                onChange={(e) => B(e.target.value)}
              />
            </label>
            <Choice
              label="Audience"
              options={[
                "Patient",
                "Hospital",
                "Display",
                "Scan",
                "Super Admin",
              ]}
              value={audience}
              set={A}
            />
            <Choice
              label="Scope"
              options={[
                "Platform",
                ...p.hospitals.map((h) => "#" + h.id + " " + h.name),
              ]}
              value={scope}
              set={S}
            />
            <label>
              {t("Start IST")}
              <input
                required
                type="datetime-local"
                value={start}
                onChange={(e) => T(e.target.value)}
              />
            </label>
            <label>
              {t("Expiry IST")}
              <input
                required
                type="datetime-local"
                value={end}
                onChange={(e) => E(e.target.value)}
              />
            </label>
          </div>
          <button>{t("Save notice")}</button>
        </form>
      )}
      {p.notices.map((n, i) => (
        <article key={i}>
          <b>
            {n.title} · {t(n.audience)} · {t(n.scope)}
          </b>
          <p>{n.body}</p>
          {stamp(n.start)} – {stamp(n.end)} ·{" "}
          {Date.now() >= n.end
            ? t("Expired")
            : n.status === "Published" && Date.now() < n.start
              ? t("Scheduled")
              : t(n.status)}
          {n.status === "Draft" && Date.now() < n.end && (
            <button
              onClick={() => {
                p.ask(
                  "Publish " + n.title,
                  n.scope,
                  "Publisher",
                  n.body,
                  n.audience + " " + stamp(n.start) + " – " + stamp(n.end),
                  () => (n.status = "Published"),
                  () => Date.now() < n.end && n.status === "Draft",
                );
                update();
              }}
            >
              {t("Review audience")}
            </button>
          )}
        </article>
      ))}
      <h2>{t("Connectivity · Central service degradation exercise")}</h2>
      <p>
        {t(
          "Preserve confirmed bookings. No independent offline tokens or wrongful no-shows. Revalidate sessions, retrieve server state and reconcile once before recovery. A single device disconnect does not suspend a branch.",
        )}
      </p>
      {p.can("Operations") &&
        p.hospitals
          .filter((h) => h.status === "Active")
          .map((h) => (
            <article key={h.id}>
              <b>
                #{h.id} {h.name} · {h.city}
              </b>
              <p>
                {t("Last check")} {stamp(h.updated)} · {t(h.health)}
              </p>
              <Choice
                label="Operational restriction"
                options={[
                  "None",
                  "Hospital break",
                  "Doctor break",
                  "Manual booking stop",
                ]}
                value={h.stop}
                set={(s) => {
                  h.stop = s;
                  p.touch(h);
                  log(
                    "Restriction",
                    "#" + h.id + " " + h.name,
                    s,
                    "Simulation",
                  );
                }}
              />
              <button
                onClick={() => {
                  h.health =
                    health[(health.indexOf(h.health) + 1) % health.length];
                  p.touch(h);
                  log(
                    "Connectivity",
                    "#" + h.id + " " + h.name,
                    h.health,
                    "Recovery exercise",
                  );
                }}
              >
                {t("Next connectivity state")}
              </button>
            </article>
          ))}
    </>
  );
}
