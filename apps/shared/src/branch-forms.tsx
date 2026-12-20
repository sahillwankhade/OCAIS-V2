"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthLanguage } from "./auth-localization";
import { BranchSearch, steps } from "./branch-navigation";
import { fields, keys, required, groups } from "./branch-fields";
import { ReadingControls } from "../../../packages/ui/src/reading";

type RecordView = {
  branch: string;
  version: number;
  revision: number;
  status: string;
  stage: string;
  profile: Record<string, string>;
  reason?: string;
  pending?: string;
  admin?: string;
  reuse?: boolean;
  departments?: string[];
};
type Listing = { id: string; name: string; status: string; stage: string };

async function send(body: object) {
  const response = await fetch("/api/branch", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify({ request: crypto.randomUUID(), ...body }),
  });
  if (!response.ok) throw new Error("Unavailable");
  return response.json();
}

function useCommand() {
  const { language } = useAuthLanguage();
  const index = { en: 0, hi: 1, mr: 2 }[language];
  const say = (en: string, hi: string, mr: string) => [en, hi, mr][index];
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await task();
    } catch {
      setMessage(
        say(
          "Check the details, approvals and session. Refresh the record before retrying.",
          "विवरण, अनुमति और सत्र जाँचें। फिर रिकॉर्ड खोलें।",
          "तपशील, मंजुरी आणि सत्र तपासा. नोंद पुन्हा उघडा.",
        ),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy, message, setMessage, say, index, language };
}
const stepLabels = [
  steps,
  ["पहचान", "संपर्क", "प्रतिनिधि", "प्रमाण", "प्रोफ़ाइल", "प्रशासक", "समीक्षा"],
  ["ओळख", "संपर्क", "प्रतिनिधी", "पुरावे", "प्रोफाइल", "प्रशासक", "पडताळणी"],
];
const labels: Record<string, string[]> = {
  draft: ["Draft", "मसौदा", "मसुदा"],
  submitted: ["Submitted", "प्रस्तुत", "सादर"],
  correction: ["Correction requested", "सुधार आवश्यक", "दुरुस्ती आवश्यक"],
  verified: ["Verified", "सत्यापित", "पडताळले"],
  registration: ["Registration", "पंजीकरण", "नोंदणी"],
  setup: ["Setup", "सेटअप", "सेटअप"],
  active: ["Active", "सक्रिय", "सक्रिय"],
  suspended: ["Suspended", "निलंबित", "निलंबित"],
  proposed: ["Administrator proposed", "प्रशासक प्रस्तावित", "प्रशासक प्रस्तावित"],
  approved: ["Administrator approved", "प्रशासक मंजूर", "प्रशासक मंजूर"],
  issued: ["Invitation issued", "निमंत्रण जारी", "निमंत्रण दिले"],
  prepared: ["Enrollment started", "नामांकन शुरू", "नोंदणी सुरू"],
  consumed: ["Administrator enrolled", "प्रशासक पंजीकृत", "प्रशासक नोंदणीकृत"],
  revoked: ["Invitation revoked", "निमंत्रण रद्द", "निमंत्रण रद्द"],
};
const actions: Record<string, string[]> = {
  submit: ["Submit for review", "समीक्षा हेतु भेजें", "पडताळणीसाठी पाठवा"],
  correct: ["Request corrections", "सुधार माँगें", "दुरुस्ती मागवा"],
  approve: ["Verify branch", "शाखा सत्यापित करें", "शाखा पडताळा"],
  propose: ["Propose administrator", "प्रशासक प्रस्ताव", "प्रशासक सुचवा"],
  approveAdmin: ["Approve administrator", "प्रशासक मंजूर करें", "प्रशासक मंजूर करा"],
  invite: ["Issue invitation", "निमंत्रण जारी करें", "निमंत्रण द्या"],
  revoke: ["Revoke invitation", "निमंत्रण रद्द करें", "निमंत्रण रद्द करा"],
  activate: ["Request activation", "सक्रियता अनुरोध", "सक्रियतेची विनंती"],
  suspend: ["Request suspension", "निलंबन अनुरोध", "निलंबनाची विनंती"],
  reactivate: ["Request reactivation", "पुनः सक्रिय करें", "पुन्हा सक्रिय करा"],
  decide: ["Approve request", "अनुरोध स्वीकारें", "विनंती मंजूर करा"],
};
function available(row: RecordView) {
  const list: string[] = [];
  if (row.status === "draft") list.push("submit");
  if (row.status === "submitted") list.push("correct", "approve");
  if (row.status === "verified" && row.stage === "setup") {
    if (!row.admin || row.admin === "revoked") list.push("propose");
    if (row.admin === "proposed") list.push("approveAdmin");
    if (["approved", "prepared", "issued"].includes(row.admin ?? ""))
      list.push("invite", "revoke");
    if (row.admin === "consumed" && !row.pending) list.push("activate");
  }
  if (row.pending) list.push("decide");
  else if (row.stage === "active") list.push("suspend");
  else if (row.stage === "suspended" && row.status === "verified")
    list.push("reactivate");
  return list;
}

export function BranchRegister() {
  const { run, busy, message, setMessage, say, index, language } = useCommand();
  const [query, setQuery] = useState("");
  const [list, setList] = useState<Listing[]>([]);
  const [row, setRow] = useState<RecordView>();
  const [dirty, setDirty] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const [docs, setDocs] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    send({ action: "list" })
      .then((items) => {
        if (alive) {
          setAllowed(true);
          setList(items);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  if (!allowed) return null;
  function show(record: RecordView) {
    setRow(record);
    setDirty(false);
    setDocs({});
  }
  async function open(branch: string) {
    show(await send({ action: "read", branch }));
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!row) return;
    const form = new FormData(e.currentTarget);
    const profile = Object.fromEntries(
      keys.map((key) => [
        key,
        docs[key] ?? String(form.get(key) ?? row.profile[key] ?? "").trim(),
      ]),
    );
    void run(async () => {
      await send({
        action: "save",
        branch: row.branch,
        version: row.version,
        profile,
      });
      await open(row.branch);
      setMessage(say("Draft saved", "मसौदा सहेजा", "मसुदा जतन केला"));
    });
  }
  function decide(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!row) return;
    const form = new FormData(e.currentTarget);
    const action = (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
      "value",
    );
    void run(async () => {
      await send({
        action,
        branch: row.branch,
        version: row.version,
        reason: form.get("reason"),
        verified: form.has("verified"),
      });
      await open(row.branch);
      setMessage(say("Recorded", "दर्ज किया", "नोंद झाली"));
    });
  }
  return (
    <section className="oc branch" aria-busy={busy}>
      <ReadingControls locale={language} />
      <h2>{say("Hospital onboarding", "अस्पताल पंजीकरण", "रुग्णालय नोंदणी")}</h2>
      <div className="branch-actions">
        <button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              setList(await send({ action: "list" }));
              setRow(undefined);
            })
          }
        >
          {say("Branches", "शाखाएँ", "शाखा")}
        </button>
        <button
          disabled={busy}
          onClick={() =>
            show({
              branch: crypto.randomUUID(),
              version: 0,
              revision: 0,
              status: "draft",
              stage: "registration",
              profile: { country: "India" },
            })
          }
        >
          {say("Register branch", "शाखा जोड़ें", "शाखा नोंदवा")}
        </button>
      </div>
      {!row && (
        <BranchSearch
          label={say("Search branches", "शाखाएँ खोजें", "शाखा शोधा")}
          query={query}
          change={setQuery}
        />
      )}
      {!row &&
        list
          .filter((item) =>
            (item.name + " " + item.id)
              .toLowerCase()
              .includes(query.trim().toLowerCase()),
          )
          .map((item) => (
            <button key={item.id} onClick={() => void run(() => open(item.id))}>
              {item.name} · {labels[item.status][index]} ·{" "}
              {labels[item.stage][index]}
            </button>
          ))}
      {row && (
        <div key={row.branch + ":" + row.version}>
          <p>
            {[row.status, row.stage, row.admin, row.pending]
              .filter(Boolean)
              .map((state) => (labels[state!] ?? actions[state!])[index])
              .join(" · ")}{" "}
            · v{row.version}
          </p>
          <p>
            {say("Branch ID", "शाखा आईडी", "शाखा क्रमांक")} · {row.branch}
          </p>
          <p>
            {say(
              "* Required for review. Include evidence for applicable licences and authorizations.",
              "* समीक्षा के लिए आवश्यक। लागू लाइसेंस और अनुमति के प्रमाण दें।",
              "* पडताळणीसाठी आवश्यक. लागू परवाने व अधिकारांचे पुरावे द्या.",
            )}
          </p>
          <p>{row.reason}</p>
          <form onSubmit={save} onChange={() => setDirty(true)}>
            {groups.map((group, section) => (
              <fieldset
                key={section}
                className="branch-grid"
                disabled={busy || row.status === "submitted"}
              >
                <legend>{stepLabels[index][section]}</legend>
                {group.map((key) => {
                  const file = ["logo", "photos", "photo"].includes(key);
                  const existing = docs[key] ?? row.profile[key];
                  const date = [
                    "issued",
                    "expires",
                    "joining",
                    "endDate",
                  ].includes(key);
                  return (
                    <label key={key}>
                      {fields[key][index]}
                      {required.has(key) ? " *" : ""}
                      {key === "license" ? (
                        <select name={key} defaultValue={existing ?? ""}>
                          <option value="">—</option>
                          <option value="required">
                            {say("Applicable", "लागू", "लागू")}
                          </option>
                          <option value="exempt">
                            {say("Exempt", "छूट", "सूट")}
                          </option>
                        </select>
                      ) : file ? (
                        <>
                          {existing && (
                            <a href={existing} download={key}>
                              {say("Download", "डाउनलोड", "डाउनलोड")}
                            </a>
                          )}
                          <input
                            type="file"
                            accept="image/jpeg,image/png"
                            onChange={async (e) => {
                              const image = e.target.files?.[0];
                              if (!image) return;
                              if (image.size > 200000) {
                                e.target.value = "";
                                setMessage("200 KB maximum");
                                return;
                              }
                              const input = e.target;
                              await run(
                                () =>
                                  new Promise<void>((resolve, reject) => {
                                    const reader = new FileReader();
                                    reader.onerror = () => reject(reader.error);
                                    reader.onload = () => {
                                      if (input.isConnected)
                                        setDocs((prev) => ({
                                          ...prev,
                                          [key]: String(reader.result),
                                        }));
                                      resolve();
                                    };
                                    reader.readAsDataURL(image);
                                  }),
                              );
                            }}
                          />
                        </>
                      ) : key.endsWith("Proof") ? (
                        <>
                          <textarea
                            name={key}
                            defaultValue={existing}
                            maxLength={300000}
                          />
                          <input
                            type="file"
                            aria-label={fields[key][index] + " (.txt)"}
                            accept=".txt,text/plain"
                            onChange={async (event) => {
                              const file = event.target.files?.[0];
                              if (!file) return;
                              const input =
                                event.target.parentElement?.querySelector(
                                  "textarea",
                                );
                              if (file.size > 200000 || !input) {
                                event.target.value = "";
                                setMessage("200 KB maximum");
                                return;
                              }
                              await run(async () => {
                                input.value = await file.text();
                              });
                            }}
                          />
                        </>
                      ) : (
                        <input
                          name={key}
                          defaultValue={existing}
                          required={key === "name"}
                          maxLength={500}
                          type={
                            date
                              ? "date"
                              : key.toLowerCase().endsWith("email")
                                ? "email"
                                : "text"
                          }
                        />
                      )}
                    </label>
                  );
                })}
              </fieldset>
            ))}
            {row.status !== "submitted" && (
              <button disabled={busy}>
                {say("Save draft", "मसौदा सहेजें", "मसुदा जतन करा")}
              </button>
            )}
          </form>
          {row.version > 0 && !dirty && (
            <form onSubmit={decide}>
              <h3>{stepLabels[index][6]}</h3>
              <label>
                {say("Decision reason", "निर्णय का कारण", "निर्णयाचे कारण")}
                <input name="reason" maxLength={500} />
              </label>
              <label>
                <input type="checkbox" name="verified" />{" "}
                {say(
                  "I independently verified all applicable evidence",
                  "मैंने सभी लागू प्रमाण स्वतंत्र रूप से जाँचे",
                  "मी सर्व लागू पुरावे स्वतंत्रपणे तपासले",
                )}
              </label>
              <div className="branch-actions">
                {available(row).map((action) => (
                  <button key={action} disabled={busy} value={action}>
                    {actions[action][index]}
                  </button>
                ))}
              </div>
            </form>
          )}
        </div>
      )}
      <p role="status">{message}</p>
    </section>
  );
}

export function BranchSetup({ branch }: { branch: string }) {
  const { run, busy, message, say } = useCommand();
  const [row, setRow] = useState<RecordView>();
  useEffect(() => {
    let alive = true;
    send({ action: "status", branch })
      .then((value) => {
        if (alive) setRow(value);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [branch]);
  if (!row || row.stage !== "setup") return null;
  return (
    <section className="branch">
      <h2>{say("Branch setup", "शाखा सेटअप", "शाखा सेटअप")}</h2>
      <p>
        {say(
          "Setup only. Staffing, schedules and policies await verification.",
          "केवल सेटअप। कर्मचारी, समय और नीति सत्यापन बाकी है।",
          "फक्त सेटअप. कर्मचारी, वेळापत्रक व धोरण पडताळणी बाकी आहे.",
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const departments = String(
            new FormData(e.currentTarget).get("departments"),
          ).split(",");
          void run(async () => {
            await send({
              action: "setup",
              branch,
              version: row.version,
              departments,
            });
            setRow(await send({ action: "status", branch }));
          });
        }}
      >
        <label>
          {say(
            "Departments, separated by commas",
            "विभाग, अल्पविराम से अलग",
            "विभाग, स्वल्पविरामाने वेगळे",
          )}
          <input
            name="departments"
            required
            defaultValue={row.departments?.join(", ")}
          />
        </label>
        <button disabled={busy}>
          {say("Save departments", "विभाग सहेजें", "विभाग जतन करा")}
        </button>
      </form>
      <p role="status">{message || row.departments?.join(", ")}</p>
    </section>
  );
}

export function BranchEnrollment() {
  const { run, busy, message, say } = useCommand();
  const [challenge, setChallenge] = useState<{
    branch: string;
    secret: string;
    enrollment: string;
    request: string;
  }>();
  const [account, setAccount] = useState("");
  const [reuse, setReuse] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      if (challenge) {
        const { branch, request, enrollment } = challenge;
        setAccount(
          (
            await send({
              action: "finish",
              branch,
              request,
              enrollment,
              code: form.code,
            })
          ).account,
        );
        setChallenge(undefined);
      } else if (reuse)
        setAccount((await send({ action: "reuse", ...form })).account);
      else
        setChallenge({
          ...(await send({ action: "prepare", ...form })),
          branch: form.branch,
          request: crypto.randomUUID(),
        });
    });
  }
  return (
    <main className="branch">
      <h1>
        {say("Initial administrator", "प्रारंभिक प्रशासक", "प्रारंभिक प्रशासक")}
      </h1>
      {account ? (
        <label>
          {say("Staff account ID", "कर्मचारी आईडी", "कर्मचारी क्रमांक")}
          <output>{account}</output>
        </label>
      ) : (
        <form key={challenge ? "verify" : "prepare"} onSubmit={submit}>
          {challenge ? (
            <>
              <p>
                {say(
                  "Enter this setup key in your authenticator.",
                  "यह कुंजी अपने प्रमाणक में डालें।",
                  "ही कळ तुमच्या प्रमाणकात भरा.",
                )}
              </p>
              <code>{challenge.secret}</code>
              <label>
                {say("Six-digit code", "छह अंकों का कोड", "सहा अंकी कोड")}
                <input
                  required
                  autoComplete="one-time-code"
                  name="code"
                  pattern="[0-9]{6}"
                />
              </label>
            </>
          ) : (
            <>
              <label>
                {say("Branch ID", "शाखा आईडी", "शाखा क्रमांक")}
                <input name="branch" required />
              </label>
              <label>
                {say("Invitation", "निमंत्रण", "निमंत्रण")}
                <input
                  type="password"
                  name="invitation"
                  autoComplete="off"
                  required
                />
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={reuse}
                  onChange={(e) => setReuse(e.target.checked)}
                />{" "}
                {say(
                  "Use my signed-in staff identity",
                  "मेरा सक्रिय कर्मचारी खाता",
                  "माझे सक्रिय कर्मचारी खाते",
                )}
              </label>
              {!reuse && (
                <label>
                  {say("New PIN", "नया पिन", "नवीन पिन")}
                  <input
                    name="pin"
                    type="password"
                    autoComplete="new-password"
                    required
                    pattern="[0-9]{8,16}"
                  />
                </label>
              )}
            </>
          )}
          <button disabled={busy}>
            {challenge || reuse
              ? say("Complete enrollment", "पंजीकरण पूरा करें", "नोंदणी पूर्ण करा")
              : say("Set up authenticator", "प्रमाणक सेट करें", "प्रमाणक सेट करा")}
          </button>
        </form>
      )}
      <p role="status">{message}</p>
      <a href="/login">{say("Sign in", "साइन इन", "प्रवेश करा")}</a>
    </main>
  );
}
