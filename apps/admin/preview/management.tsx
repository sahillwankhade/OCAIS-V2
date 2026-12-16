import { useText } from "./locale";
import { samePerson } from "./model";
import { useState } from "react";
import {
  branch,
  checks,
  roles,
  missing,
  stamp,
  ready,
  canRemove,
  operational,
  permissions,
  type Platform,
  type Fields,
} from "./model";
import { Choice, Table } from "./main";
export type Props = {
  p: Platform;
  page: number;
  go: (i: number) => void;
  update: () => void;
};
const steps = [
  "Identity",
  "Contact",
  "Representative",
  "Evidence",
  "Profile",
  "Administrator",
  "Review",
];
const groups = [
  "Official name|Hospital type|Ownership type|?Parent organization",
  "Address line 1|Locality|City|District|State|PIN code|Country|Primary contact number|Official email|?Village or taluka|?Emergency contact",
  "Representative name|Designation|Phone|Representative email",
  "?Registration number|?Authority|?Issue date|?Expiry date|?Licence document|?Organization authorization",
  "-Display name|-Logo reference|-Photo references|-Establishment year|-Description|-Website|-Address line 2|-Landmark|-Secondary contact|-Reception|-Enquiry|-WhatsApp contact|-Map coordinates",
  "Full name|Administrator email|Employee ID|Administrator designation|Employment type|Joining date|Representative confirmation|?Mobile|-Alternate contact|-Photo|-Preferred language|-Theme|-End date|-Department|-Shift|-Primary designation|?Authorization evidence",
];
const operator =
  "Full name|Business email|Designation|Joining date|?Mobile|?Restricted recovery reference|-Preferred language|-Timezone";
function gaps(fields: string, data: Fields) {
  return fields
    .split("|")
    .filter(
      (x) =>
        !/^[-?]/.test(x) &&
        (!data[x]?.trim() ||
          (x.includes("email") && !/^\S+@\S+\.\S+$/.test(data[x]))),
    );
}
function Form({
  fields,
  data,
  update,
}: {
  fields: string;
  data: Fields;
  update: () => void;
}) {
  const t = useText();
  return (
    <>
      <p>
        * Required · ? If applicable · Other fields optional. Use fictional
        references only.
      </p>
      <div className="fields">
        {fields.split("|").map((x) => {
          const k = x.replace(/^[-?]/, "");
          return (
            <label key={k}>
              {t(k)}
              {x.startsWith("?") ? " ?" : x.startsWith("-") ? "" : " *"}
              <input
                required={!/^[-?]/.test(x)}
                type={
                  k.endsWith("date")
                    ? "date"
                    : k.includes("email")
                      ? "email"
                      : "text"
                }
                value={data[k] || ""}
                onChange={(e) => {
                  data[k] = e.target.value;
                  update();
                }}
              />
            </label>
          );
        })}
      </div>
    </>
  );
}
export function Management({ p, page, update }: Props) {
  const t = useText();
  const [q, Q] = useState(""),
    [change, C] = useState(""),
    [field, H] = useState("Official name"),
    [filter, F] = useState("All"),
    [detail, D] = useState(page === 2),
    [step, T] = useState(-1),
    [data, A] = useState<Fields>({ Timezone: "Asia/Kolkata" }),
    [person, N] = useState(""),
    [perm, K] = useState("Reports"),
    [reason, R] = useState(""),
    [evidence, V] = useState("");
  const h = p.h,
    scope = "#" + h.id + " " + h.name,
    profile = h.profile;
  const act = (fn: () => void) => () => {
    fn();
    update();
  };
  const proof = (
    <div className="fields">
      <label>
        {t("Reason")}
        <input value={reason} onChange={(e) => R(e.target.value)} />
      </label>
      <label>
        {t("Evidence reference")}
        <input value={evidence} onChange={(e) => V(e.target.value)} />
      </label>
    </div>
  );
  function ask(
    action: string,
    apply: () => void,
    valid = () => true,
    permission = "Onboarding",
    subject = "",
  ) {
    return act(() =>
      p.ask(
        action,
        scope,
        permission,
        reason,
        evidence,
        apply,
        valid,
        subject,
        h,
      ),
    );
  }
  if (page !== 3 && !p.can("Onboarding") && !p.can("Roles") && page !== 10)
    return <p>Branch oversight permission required</p>;
  if (page === 10 && !p.can("Operator appointment") && !p.can("Permissions"))
    return <p>Operator management permission required</p>;
  if (page === 3)
    return (
      <>
        <button
          onClick={act(() => {
            p.fresh = Date.now() + 120000;
            p.message = "Recent authentication simulated for two minutes";
          })}
        >
          Simulate recent authentication
        </button>
        {!p.requests.some(
          (r) => p.can(r.permission) || r.owner === p.actor.name,
        ) && <p>No requests yet</p>}
        {p.requests
          .filter((r) => p.can(r.permission) || r.owner === p.actor.name)
          .map((r, i) => (
            <article key={i}>
              <b>
                {r.action} · {r.scope} · {p.state(r)}
              </b>
              <p>
                Requested by {r.owner} · {r.permission} · Reviewer {r.reviewer}
              </p>
              <p>
                {r.reason} · Evidence {r.evidence} · Until {stamp(r.expires)}
              </p>
              {r.approvedUntil && r.action === "Restricted review" && (
                <p>
                  Review window{" "}
                  {Date.now() >= r.approvedUntil
                    ? "expired"
                    : "until " + stamp(r.approvedUntil)}{" "}
                  · No access issued
                </p>
              )}
              <details>
                <summary>Decision history</summary>
                <Table
                  heads="IST|Actor|Action|Scope|Reason|Result"
                  rows={p.reviewHistory(r)}
                />
              </details>
              {r.tenant &&
                r.action === "Verify" &&
                p.state(r) === "Pending" && (
                  <details>
                    <summary>Review branch submission</summary>
                    <Table
                      heads="Field|Value"
                      rows={Object.entries(r.tenant.profile)}
                    />
                  </details>
                )}
              {p.state(r) === "Pending" &&
                [
                  "Approved",
                  "Rejected",
                  ...(r.action === "Verify" ? ["Corrections requested"] : []),
                ].map((s, j) => (
                  <button key={s} onClick={act(() => p.decide(r, s))}>
                    {t(["Approve", "Reject", "Request corrections"][j])}
                  </button>
                ))}
            </article>
          ))}
      </>
    );
  if (page === 10)
    return (
      <>
        <p>
          OCAIS · Private identity and status managed by system. Contact email
          only. Password and TOTP required.
        </p>
        {proof}
        <Choice label="Permission" value={perm} set={K} options={permissions} />
        {p.operators.map((o) => {
          const version = o.version;
          function request(
            action: string,
            permission: string,
            apply: () => void,
            valid = () => true,
          ) {
            return act(() =>
              p.ask(
                action,
                o.name,
                permission,
                reason,
                evidence,
                () => {
                  apply();
                  o.version++;
                },
                () => version === o.version && valid(),
                o.name,
              ),
            );
          }
          return (
            <article key={o.name}>
              <b>
                {o.name} · {o.status}
              </b>
              <p>
                {o.profile.Designation} {o.profile["Business email"]}{" "}
                {o.profile["Joining date"]} ·{" "}
                {o.profile.Timezone || "Asia/Kolkata"}
              </p>
              <p>{o.permissions.join(", ") || "No delegations"}</p>
              {o.status === "Active" ? (
                <>
                  <button
                    onClick={request(
                      "Suspend operator",
                      "Operator appointment",
                      () => (o.status = "Suspended"),
                      () =>
                        !o.permissions.includes("Operator appointment") ||
                        operational(p) > 1,
                    )}
                  >
                    Suspend
                  </button>
                  {!o.permissions.includes(perm) && (
                    <button
                      onClick={request("Grant " + perm, "Permissions", () =>
                        o.permissions.push(perm),
                      )}
                    >
                      Request {perm}
                    </button>
                  )}
                </>
              ) : (
                <button
                  onClick={request(
                    "Reactivate operator",
                    "Operator appointment",
                    () => (o.status = "Active"),
                  )}
                >
                  Reactivate
                </button>
              )}
            </article>
          );
        })}
        <h2>Additional operator</h2>
        <Form fields={operator} data={data} update={update} />
        <button
          onClick={act(() => {
            const name = data["Full name"]?.trim(),
              copy = { ...data };
            if (gaps(operator, data).length) {
              p.message = "Check " + gaps(operator, data).join(", ");
              return;
            }
            if (
              p.ask(
                "Appoint",
                name,
                "Operator appointment",
                reason,
                evidence,
                () =>
                  p.operators.push({
                    name,
                    status: "Active",
                    profile: copy,
                    permissions: [],
                    version: 0,
                  }),
                () =>
                  !p.operators.some(
                    (o) =>
                      samePerson(o.name, name) ||
                      samePerson(
                        o.profile["Business email"],
                        copy["Business email"],
                      ),
                  ),
                name,
              ) === "Pending"
            )
              A({});
          })}
        >
          Request appointment
        </button>
      </>
    );
  if (!detail)
    return (
      <>
        <div className="bar">
          <label>
            {t("Search branches")}
            <input value={q} onChange={(e) => Q(e.target.value)} />
          </label>
          <Choice
            label="Lifecycle"
            options={["All", ...new Set(p.hospitals.map((x) => x.status))]}
            value={filter}
            set={F}
          />
          <button
            onClick={act(() => {
              if (!p.can("Onboarding")) return;
              R("");
              V("");
              C("");
              N("");
              p.selected = p.hospitals.push(
                branch(p.hospitals.length + 1, "", ""),
              );
              D(true);
              T(0);
            })}
          >
            Register branch
          </button>
        </div>
        <Table
          heads="Branch|Type / location|Verification|Lifecycle|Setup|Admin|Health|Updated"
          rows={p.hospitals
            .filter(
              (x) =>
                (filter === "All" || x.status === filter) &&
                [x.name, x.city, x.id]
                  .join(" ")
                  .toLowerCase()
                  .includes(q.toLowerCase()),
            )
            .map((x) => [
              <button
                key={x.id}
                onClick={act(() => {
                  R("");
                  V("");
                  C("");
                  N("");
                  p.selected = x.id;
                  D(true);
                })}
              >
                #{x.id} {x.name || "Untitled"}
              </button>,
              x.profile["Hospital type"] + " · " + x.city,
              x.verified ? "Verified" : "Incomplete",
              x.status,
              7 - missing(x).length + "/7",
              missing(x).includes("Administrator") ? "Missing" : "Approved",
              x.status === "Active" ? x.health : "Offline",
              stamp(x.updated),
            ])}
        />
      </>
    );
  const required = gaps(groups.join("|"), profile);
  if (profile["Licence applies"] === "Yes")
    required.push(
      ...gaps("Registration number|Authority|Licence document", profile),
    );
  if (step >= 0)
    return (
      <article>
        <h2>
          {step + 1} / 7 · {t(steps[step])}
        </h2>
        {step === 3 && (
          <Choice
            label="Registration or licence applies"
            value={profile["Licence applies"] || "No"}
            options={["No", "Yes"]}
            set={(s) => {
              profile["Licence applies"] = s;
              p.touch(h);
              update();
            }}
          />
        )}
        {step < 6 ? (
          <Form
            fields={groups[step]}
            data={profile}
            update={() => {
              h.name = profile["Official name"];
              h.city = profile.City;
              p.touch(h);
              update();
            }}
          />
        ) : (
          <>
            <Table heads="Field|Value" rows={Object.entries(profile)} />
            {required.length > 0 && (
              <p role="alert">Missing or invalid · {required.join(", ")}</p>
            )}
            {proof}
            <button
              onClick={act(() => {
                if (
                  !required.length &&
                  p.ask(
                    "Verify",
                    scope,
                    "Onboarding",
                    reason,
                    evidence,
                    () => {
                      h.verified = true;
                      h.status = "Verified";
                    },
                    () => !gaps(groups.join("|"), profile).length,
                    "",
                    h,
                  ) === "Pending"
                ) {
                  h.status = "Under review";
                  T(-1);
                }
              })}
            >
              Submit verification
            </button>
          </>
        )}
        <button onClick={() => T(-1)}>Save draft</button>
        {step > 0 && <button onClick={() => T(step - 1)}>Back</button>}
        {step < 6 && <button onClick={() => T(step + 1)}>Next</button>}
      </article>
    );
  return (
    <>
      <button
        onClick={() => {
          D(false);
          F("All");
        }}
      >
        Directory
      </button>
      <Choice
        label="Branch"
        value={scope}
        set={(v) => {
          p.selected = Number(v.split(" ")[0].slice(1));
          R("");
          V("");
          C("");
          N("");
          update();
        }}
        options={p.hospitals.map((x) => "#" + x.id + " " + x.name)}
      />
      <h2>
        {scope} · {h.status}
      </h2>
      <p>
        {h.city} · {h.verified ? "Verified" : "Unverified"} · {h.health} ·{" "}
        {h.stop} · Cash {h.cash ? "authorized" : "disabled"}
      </p>
      <details>
        <summary>Profile and evidence</summary>
        <Table heads="Field|Value" rows={Object.entries(profile)} />
      </details>
      {!h.verified && p.can("Onboarding") && (
        <button
          onClick={() => {
            if (h.status === "Under review") {
              h.status = "Draft";
              p.touch(h);
            }
            T(0);
          }}
        >
          Edit draft
        </button>
      )}
      <h2>Activation checklist</h2>
      <p>{missing(h).join(", ") || "Complete"} · Scan and Display optional</p>
      {proof}
      {checks
        .filter((x) => !h.checks.includes(x))
        .map((x) => (
          <button key={x} onClick={ask(x, () => h.checks.push(x))}>
            Confirm {x}
          </button>
        ))}
      {h.status === "Active" ? (
        <button onClick={ask("Suspend", () => (h.status = "Suspended"))}>
          Suspend branch
        </button>
      ) : (
        <button
          onClick={ask(
            h.status === "Suspended" ? "Reactivate" : "Activate",
            () => (h.status = "Active"),
            () => ready(h),
          )}
        >
          {h.status === "Suspended" ? "Reactivate" : "Activate"}
        </button>
      )}
      {h.verified && (
        <>
          <Choice
            label="Material field"
            options={[
              "Official name",
              "Address line 1",
              "City",
              "Licence document",
            ]}
            value={field}
            set={H}
          />
          <label>
            Proposed material change
            <input value={change} onChange={(e) => C(e.target.value)} />
          </label>
          <button
            onClick={ask(
              "Change " + field + " · " + change,
              () => {
                profile[field] = change;
                h.name = profile["Official name"];
                h.city = profile.City;
              },
              () => !!change.trim(),
            )}
          >
            Review identity, address or licence change
          </button>
        </>
      )}
      <h2>Memberships</h2>
      <p>
        Confirm eligibility against the evidence reference before requesting a
        role. A recovery review needs independent institutional proof and never
        changes credentials.
      </p>
      <p>
        One verified person may hold three independent roles. No invitations are
        sent.
      </p>
      {h.members.map((m) => (
        <article key={m.person + m.role}>
          {m.person} · {m.role} · {m.status}
          {m.role === "Administrator" &&
            m.status === "Approved" &&
            ["Suspend", "Deactivate", "Revoke", "Recovery"].map((a) => (
              <button
                key={a}
                onClick={ask(
                  a + " · " + m.person,
                  () => {
                    if (a !== "Recovery")
                      m.status =
                        a === "Revoke"
                          ? "Revoked"
                          : a === "Suspend"
                            ? "Suspended"
                            : "Deactivated";
                  },
                  () => a === "Recovery" || canRemove(h, m.person),
                  a === "Recovery" ? "Recovery" : "Roles",
                  m.person,
                )}
              >
                {a}
              </button>
            ))}
        </article>
      ))}
      <label>
        Verified person reference
        <input
          value={person || profile["Full name"] || ""}
          onChange={(e) => N(e.target.value)}
        />
      </label>
      {roles.map((role) => {
        const who = (person || profile["Full name"] || "").trim();
        return (
          <button
            key={role}
            onClick={ask(
              role + " · " + who,
              () => h.members.push({ role, person: who, status: "Approved" }),
              () =>
                !!who &&
                h.verified &&
                !h.members.some(
                  (m) => samePerson(m.person, who) && m.role === role,
                ),
              "Roles",
              who,
            )}
          >
            {role === "Administrator"
              ? "Invite Administrator"
              : "Request " + role}
          </button>
        );
      })}
      <h2>Cases and history</h2>
      {p.cases
        .filter((c) => c.h === h.id)
        .map((c) => (
          <p key={c.category}>
            {c.category} · {c.status}
          </p>
        ))}
      <Table
        heads="IST|Actor|Action|Scope|Reason|Result"
        rows={p.audit.filter((a) => a[3].startsWith("#" + h.id + " "))}
      />
    </>
  );
}
