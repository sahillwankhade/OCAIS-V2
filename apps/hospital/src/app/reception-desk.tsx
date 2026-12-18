"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@ocaise/ui";
import { useAuthLanguage } from "@ocaise/apps-shared/auth-localization";
import { useReception } from "@ocaise/apps-shared/reception-client";
import styles from "./reception-print.module.css";

type Visit = { id: string; token: number; doctor: string; state: string; arrivedAt?: string; disrupted?: boolean; upgradeEligible?: boolean };
type Claim = { id: string; doctor: string; expiresAt: string; state: string };
type Link = { id: string; token: number; state: string };
type View = { doctors: { id: string; name: string }[]; visits: Visit[]; claims: Claim[]; links: Link[]; syntheticCheckout: boolean };
type Result = {
  state: string; id: string; token?: number; fullName?: string; reference?: string; format?: string;
  hospital?: string; doctor?: string; serviceDate?: string; qr?: string; expiresAt?: string; claimantName?: string; registeredName?: string;
};
type Selection = { id: string; kind: "subjectId" | "consentId"; name: string };
const token = (value: number) => String(value).padStart(3, "0");
const form = (event: FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  return new FormData(event.currentTarget);
};

export function ReceptionDesk({ page, role }: { page: string; role: "receptionist" | "admin" }) {
  const { language } = useAuthLanguage();
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  const { view, offline, busy, error, run, refresh } = useReception<View>();
  const [selection, select] = useState<Selection>();
  const [result, setResult] = useState<Result>();
  const [payment, setPayment] = useState<{ reservationId: string } | { visitId: string }>();
  const [output, setOutput] = useState<Result>();
  const [checked, setChecked] = useState(false);
  const [physical, setPhysical] = useState(true);
  const [caseDetails, setCaseDetails] = useState<Result>();
  const [decision, setDecision] = useState<string>();
  const loadedPage = useRef(page);

  useEffect(() => {
    if (loadedPage.current === page) return;
    loadedPage.current = page;
    void refresh();
  }, [page, refresh]);

  async function command(action: string, values: object) {
    const response = await run<Result>(action, values);
    if (response) {
      setResult(response);
      if (!["lookup", "read"].includes(action)) void refresh();
    }
    return response;
  }
  const label = (state: string) => ({
    registered: t("Desk patient registered", "रिसेप्शन रोगी पंजीकृत", "स्वागत कक्ष रुग्ण नोंदवला"),
    confirmed: t("Visit confirmed", "भेंट की पुष्टि हुई", "भेट निश्चित झाली"),
    booked: t("Waiting", "प्रतीक्षा", "प्रतीक्षा"),
    checked_in: t("Waiting", "प्रतीक्षा", "प्रतीक्षा"),
    reserved: t("Capacity reserved", "क्षमता आरक्षित", "क्षमता राखीव"),
    review_required: t("Restricted review required", "प्रतिबंधित समीक्षा आवश्यक", "मर्यादित पडताळणी आवश्यक"),
    duplicate: t("A visit or reservation already exists", "भेंट या आरक्षण पहले से है", "भेट किंवा आरक्षण आधीच आहे"),
    full: t("Capacity is full", "क्षमता पूरी है", "क्षमता पूर्ण आहे"),
    pending: t("Waiting for verification", "सत्यापन की प्रतीक्षा", "पडताळणीची प्रतीक्षा"),
    no_debit: t("Test no-debit clearance recorded", "परीक्षण में डेबिट न होने की पुष्टि", "चाचणीत रक्कम वजा न झाल्याची पुष्टी"),
    reconcile: t("Payment needs review", "भुगतान की समीक्षा आवश्यक", "भरण्याची पडताळणी आवश्यक"),
    upgrade_pending_entitlement: t("Test upgrade recorded on the same visit", "परीक्षण अपग्रेड उसी भेंट में दर्ज", "चाचणी सुधारणा त्याच भेटीवर नोंदवली"),
    expired: t("Reservation expired", "आरक्षण समाप्त", "आरक्षण कालबाह्य"),
    unavailable: t("Booking is unavailable", "बुकिंग उपलब्ध नहीं है", "नोंदणी उपलब्ध नाही"),
    arrived: t("Arrival recorded", "उपस्थिति दर्ज हुई", "हजेरी नोंदली"),
    available: t("Patient selected", "रोगी चुना गया", "रुग्ण निवडला"),
    issued: t("Slip ready", "पर्ची तैयार", "पावती तयार"),
    evidenced: t("Evidence recorded", "साक्ष्य दर्ज", "पुरावा नोंदला"),
    approved: t("Approved", "स्वीकृत", "मंजूर"),
    rejected: t("Rejected", "अस्वीकृत", "नामंजूर"),
    conflicting: t("Conflicting evidence", "विरोधी साक्ष्य", "परस्परविरोधी पुरावा"),
    associated: t("Associated", "जोड़ा गया", "जोडले"),
    revoked: t("Revoked", "रद्द", "रद्द"),
    cancelled: t("Cancelled", "रद्द", "रद्द"),
  })[state] ?? t("Check the current record", "वर्तमान रिकॉर्ड देखें", "सध्याची नोंद तपासा");

  if (offline) return <p role="status">{t("Reconnect before continuing.", "जारी रखने से पहले फिर जुड़ें।", "पुढे जाण्यापूर्वी पुन्हा कनेक्ट करा.")}</p>;
  if (!view) return <div className="panel stack">
    <p role="status">{error ? t("Desk records are unavailable.", "रिसेप्शन रिकॉर्ड उपलब्ध नहीं हैं।", "स्वागत कक्ष नोंदी उपलब्ध नाहीत.") : t("Loading desk records…", "रिसेप्शन रिकॉर्ड लोड हो रहे हैं…", "स्वागत कक्ष नोंदी लोड होत आहेत…")}</p>
    {error && <Button onClick={() => void refresh()}>{t("Retry", "फिर कोशिश करें", "पुन्हा प्रयत्न करा")}</Button>}
  </div>;

  const bookingPage = page === "booking" || page === "overview";
  const visitPage = ["queue", "visits", "slips", "arrival"].includes(page);
  const visits = page === "queue" ? view.visits.filter((visit) => ["booked", "checked_in"].includes(visit.state) && !visit.disrupted) : view.visits;
  const formats = <>{t("58 mm, 80 mm or ordinary paper", "58 मिमी, 80 मिमी या सामान्य कागज़", "58 मिमी, 80 मिमी किंवा साधा कागद")}</>;
  return <div className="stack">
    {error && <p role="alert">{error === "401" ? t("Sign in again.", "फिर साइन इन करें।", "पुन्हा साइन इन करा.") :
      error === "403" ? t("This operation is unavailable.", "यह कार्रवाई उपलब्ध नहीं है।", "ही कृती उपलब्ध नाही.") :
      t("Response interrupted. Retry the same action to recover its result.", "जवाब बाधित हुआ। नतीजा पाने के लिए वही कार्रवाई दोहराएं।", "प्रतिसाद खंडित झाला. निकाल मिळवण्यासाठी तीच कृती पुन्हा करा.")}</p>}
    {result && <p role="status">{label(result.state)}{result.token != null && <> · {t("Token", "टोकन", "टोकन")} {token(result.token)}</>}</p>}

    {(bookingPage || page === "lookup") && <>
      <details className="panel" open={page === "lookup" || undefined}>
        <summary>{t("Patient lookup or registration", "रोगी खोज या पंजीकरण", "रुग्ण शोध किंवा नोंदणी")}</summary>
        <form className="stack" onSubmit={async (event) => {
          const values = form(event);
          select(undefined);
          const kind = values.get("kind") === "subjectId" ? "subjectId" : "consentId";
          const found = await command("lookup", { [kind]: String(values.get("reference")).trim() });
          if (found?.fullName) select({ id: found.id, name: found.fullName, kind });
        }}>
          <label>{t("Lookup by", "इससे खोजें", "यावरून शोधा")}<select name="kind">
            <option value="consentId">{t("Patient or family consent reference", "रोगी या परिवार की सहमति संदर्भ", "रुग्ण किंवा कुटुंब संमती संदर्भ")}</option>
            <option value="subjectId">{t("Existing desk patient reference", "मौजूदा रिसेप्शन रोगी संदर्भ", "विद्यमान स्वागत कक्ष रुग्ण संदर्भ")}</option>
          </select></label>
          <label>{t("Reference", "संदर्भ", "संदर्भ")}<input name="reference" required maxLength={36} autoComplete="off" /></label>
          <Button type="submit" disabled={busy}>{t("Find patient", "रोगी खोजें", "रुग्ण शोधा")}</Button>
        </form>
        <form className="stack" onSubmit={async (event) => {
          const values = form(event);
          select(undefined);
          const name = String(values.get("fullName")).trim();
          const added = await command("register", { fullName: name, age: Number(values.get("age")), consent: values.has("consent") });
          if (added?.state === "registered") select({ id: added.id, name, kind: "subjectId" });
        }}>
          <h2>{t("New walk-in patient", "नया वॉक-इन रोगी", "नवीन थेट आलेला रुग्ण")}</h2>
          <label>{t("Full name", "पूरा नाम", "पूर्ण नाव")}<input name="fullName" required minLength={2} maxLength={120} /></label>
          <label>{t("Age", "आयु", "वय")}<input name="age" required type="number" min={0} max={130} /></label>
          <label><input name="consent" type="checkbox" required /> {t("Patient consents to desk registration", "रोगी रिसेप्शन पंजीकरण से सहमत है", "रुग्ण स्वागत कक्ष नोंदणीस संमती देतो")}</label>
          <Button type="submit" disabled={busy}>{t("Register desk patient", "रिसेप्शन रोगी दर्ज करें", "स्वागत कक्ष रुग्ण नोंदवा")}</Button>
        </form>
      </details>
      {selection && <div className="panel stack">
        <p>{selection.name}</p>
        {selection.kind === "subjectId" && <p>{t("Desk patient reference", "रिसेप्शन रोगी संदर्भ", "स्वागत कक्ष रुग्ण संदर्भ")} <code>{selection.id}</code></p>}
        {page === "lookup" ? <a href="#booking">{t("New booking", "नई बुकिंग", "नवीन नोंदणी")}</a> :
          <form className="stack" onSubmit={async (event) => {
            const values = form(event);
            const visit = await command("book", {
              [selection.kind]: selection.id, doctorId: values.get("doctor"), physical,
              present: values.has("present"), paid: values.get("fee") === "paid",
            });
            if (visit?.state === "reserved") { setPayment({ reservationId: visit.id }); setChecked(false); }
          }}>
            <label htmlFor="desk-doctor">{t("Doctor", "डॉक्टर", "डॉक्टर")}</label>
            <select id="desk-doctor" name="doctor" required>
              <option value="">{t("Choose Doctor", "डॉक्टर चुनें", "डॉक्टर निवडा")}</option>
              {view.doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name}</option>)}
            </select>
            <label>{t("Booking channel", "बुकिंग का माध्यम", "नोंदणी माध्यम")}<select value={physical ? "physical" : "remote"} onChange={(event) => setPhysical(event.target.value === "physical")}>
              <option value="physical">{t("Physical walk-in", "अस्पताल में वॉक-इन", "प्रत्यक्ष आलेला रुग्ण")}</option>
              <option value="remote">{t("Remote assistance", "दूरस्थ सहायता", "दूरस्थ सहाय्य")}</option>
            </select></label>
            {physical && <label><input name="present" type="checkbox" required /> {t("Patient is physically present", "रोगी यहाँ उपस्थित है", "रुग्ण प्रत्यक्ष उपस्थित आहे")}</label>}
            <label>{t("Service fee", "सेवा शुल्क", "सेवा शुल्क")}<select name="fee">
              <option value="regular">{t("Regular ₹0", "सामान्य ₹0", "सामान्य ₹0")}</option>
              <option value="paid" disabled={!view.syntheticCheckout}>{t("Paid ₹20", "सशुल्क ₹20", "सशुल्क ₹20")}</option>
            </select></label>
            <Button type="submit" disabled={busy}>{t("Confirm desk booking", "रिसेप्शन बुकिंग की पुष्टि", "स्वागत कक्ष नोंदणी निश्चित करा")}</Button>
          </form>}
      </div>}
      {view.claims.map((claim) => <div className="panel row" key={claim.id}>
        <span>{claim.doctor} · {label(claim.state)}</span>
        <Button disabled={busy} onClick={() => { setChecked(false); setPayment({ reservationId: claim.id }); void command("payment_status", { reservationId: claim.id }); }}>
          {t("Resume checkout", "चेकआउट जारी रखें", "चेकआउट पुढे सुरू करा")}
        </Button>
      </div>)}
    </>}

    {visitPage && <>
      {visits.length === 0 && <p>{t("No visits today.", "आज कोई भेंट नहीं है।", "आज भेटी नाहीत.")}</p>}
      {visits.map((visit) => <article className="panel stack" key={visit.id}>
        <h2>{t("Token", "टोकन", "टोकन")} {token(visit.token)} · {visit.doctor}</h2>
        <p>{visit.disrupted ? t("Hospital disruption", "अस्पताल में व्यवधान", "रुग्णालयात व्यत्यय") : label(visit.state)} · {visit.arrivedAt ?
          <>{t("Arrived", "उपस्थित", "उपस्थित")} <time dateTime={visit.arrivedAt}>{new Date(visit.arrivedAt).toLocaleTimeString(language)}</time></> :
          t("Arrival unknown", "उपस्थिति अज्ञात", "हजेरी ज्ञात नाही")}</p>
        {["arrival", "queue", "visits"].includes(page) && !visit.arrivedAt && ["booked", "checked_in"].includes(visit.state) && !visit.disrupted &&
          <details><summary>{t("Record manual arrival", "उपस्थिति मैन्युअल दर्ज करें", "हजेरी स्वतः नोंदवा")}</summary>
            <form className="stack" onSubmit={(event) => {
              const data = form(event);
              void command("manual_arrival", { visitId: visit.id, present: data.has("present") });
            }}>
              <label><input type="checkbox" name="present" required /> {t("Verify the correct patient is here", "सही रोगी यहाँ है", "योग्य रुग्ण येथे आहे")}</label>
              <Button type="submit" disabled={busy}>{t("Confirm arrival", "उपस्थिति की पुष्टि", "हजेरी निश्चित करा")}</Button>
            </form>
          </details>}
        {page !== "arrival" && <form className="row" onSubmit={async (event) => {
          const data = form(event);
          setOutput(await command("slip", { visitId: visit.id, format: data.get("format") }));
        }}>
          <label>{formats}<select name="format"><option value="58">58 mm</option><option value="80">80 mm</option><option value="paper">{t("Paper", "कागज़", "कागद")}</option></select></label>
          <Button type="submit" kind="secondary" disabled={busy}>{t("Prepare token slip", "टोकन पर्ची तैयार करें", "टोकन पावती तयार करा")}</Button>
        </form>}
        {page === "visits" && visit.upgradeEligible && view.syntheticCheckout && <details>
          <summary>{t("Tracking upgrade", "ट्रैकिंग अपग्रेड", "ट्रॅकिंग सुधारणा")}</summary>
          <form className="stack" onSubmit={async (event) => {
            const data = form(event);
            const upgraded = await command("upgrade", { visitId: visit.id, consent: data.has("consent") });
            if (upgraded) { setPayment({ visitId: visit.id }); setChecked(false); }
          }}>
            <label><input name="consent" type="checkbox" required /> {t("Patient consents to the ₹20 test upgrade", "रोगी ₹20 परीक्षण अपग्रेड से सहमत है", "रुग्ण ₹20 चाचणी सुधारणेस संमती देतो")}</label>
            <Button type="submit" disabled={busy}>{t("Prepare test upgrade", "परीक्षण अपग्रेड तैयार करें", "चाचणी सुधारणा तयार करा")}</Button>
          </form>
        </details>}
      </article>)}
    </>}

    {output?.reference && <section className="panel stack">
      <div className={styles.slip} data-stock={output.format}>
        <h2>{output.hospital}</h2><p>{output.doctor} · {output.serviceDate}</p>
        <h3>{t("Token", "टोकन", "टोकन")} {token(output.token!)}</h3>
        <p>{t("Visit locator", "भेंट संदर्भ", "भेट संदर्भ")} <code>{output.reference}</code></p>
      </div>
      <Button onClick={() => window.print()}>{t("Print token slip", "टोकन पर्ची छापें", "टोकन पावती छापा")}</Button>
    </section>}

    {payment && view.syntheticCheckout && <section className="panel stack">
      <h2>{t("Synthetic checkout · ₹20", "परीक्षण चेकआउट · ₹20", "चाचणी चेकआउट · ₹20")}</h2>
      <Button disabled={busy} onClick={() => void command("pay_online", payment)}>{t("Pay Online", "ऑनलाइन भुगतान", "ऑनलाइन भरा")}</Button>
      {result?.qr && <div className="stack">
        {/* The local server returns an isolated non-payment data URL. */}
        <img src={result.qr} width={200} height={200} alt={t("Test checkout QR", "परीक्षण चेकआउट QR", "चाचणी चेकआउट QR")} />
        <p>{t("Synthetic test document", "परीक्षण दस्तावेज़", "चाचणी दस्तऐवज")}</p>
        <Button disabled={busy} onClick={() => void command("test_capture", payment)}>{t("Apply test confirmation", "परीक्षण पुष्टि लागू करें", "चाचणी पुष्टी लागू करा")}</Button>
        <Button kind="secondary" disabled={busy} onClick={() => void command("test_no_debit", payment)}>{t("Apply test no-debit clearance", "परीक्षण नो-डेबिट पुष्टि लागू करें", "चाचणी रक्कम वजा न केल्याची पुष्टी लागू करा")}</Button>
      </div>}
      <details><summary>{t("Collect Cash", "नकद लें", "रोख घ्या")}</summary>
        <label><input type="checkbox" checked={checked} onChange={(event) => setChecked(event.target.checked)} /> {t("Confirm physical receipt for this test", "इस परीक्षण के लिए नकद प्राप्ति की पुष्टि", "या चाचणीसाठी प्रत्यक्ष रक्कम मिळाल्याची पुष्टी")}</label>
        <Button disabled={busy || !checked} onClick={() => void command("cash_confirm", { ...payment, cashReceived: checked })}>
          {t("Confirm test cash", "परीक्षण नकद की पुष्टि", "चाचणी रोख पुष्टी")}
        </Button>
      </details>
    </section>}

    {["activity", "linkage"].includes(page) && <section className="stack">
      <h2>{t("Walk-in linkage", "वॉक-इन लिंक", "प्रत्यक्ष भेट जोडणी")}</h2>
      {view.links.length === 0 && <p>{t("No linkage requests.", "कोई लिंक अनुरोध नहीं है।", "जोडणी विनंत्या नाहीत.")}</p>}
      {view.links.map((link) => <article key={link.id} className="panel stack">
        <h3>{t("Token", "टोकन", "टोकन")} {token(link.token)}</h3><p>{label(link.state)} · <code>{link.id}</code></p>
        {["pending", "evidenced", "approved"].includes(link.state) && <Button kind="secondary" disabled={busy}
          onClick={async () => {
            setCaseDetails(undefined);
            setCaseDetails(await run<Result>("link_details", { linkId: link.id }));
          }}>{t("View identity evidence", "पहचान साक्ष्य देखें", "ओळख पुरावा पहा")}</Button>}
        {caseDetails?.id === link.id && ["pending", "evidenced", "approved"].includes(link.state) && <dl>
          <dt>{t("Claimant", "दावेदार", "दावेदार")}</dt><dd>{caseDetails.claimantName}</dd>
          <dt>{t("Name at registration", "पंजीकरण का नाम", "नोंदणीतील नाव")}</dt><dd>{caseDetails.registeredName}</dd>
        </dl>}
        {role === "receptionist" && link.state === "pending" && <form className="stack" onSubmit={(event) => {
          const data = form(event);
          void command("evidence", { linkId: link.id, inPersonVerified: data.has("identity"), ownershipVerified: data.has("ownership") });
        }}>
          <label><input type="checkbox" name="identity" required /> {t("Verified the claimant in person", "दावेदार का प्रत्यक्ष सत्यापन हुआ", "दावेदाराची प्रत्यक्ष पडताळणी झाली")}</label>
          <label><input type="checkbox" name="ownership" required /> {t("Independently checked evidence of visit ownership", "भेंट के अधिकार का स्वतंत्र प्रमाण जाँचा", "भेटीच्या मालकीचा स्वतंत्र पुरावा तपासला")}</label>
          <Button type="submit" disabled={busy}>{t("Record evidence", "साक्ष्य दर्ज करें", "पुरावा नोंदवा")}</Button>
        </form>}
        {link.state === "evidenced" && <form className="stack" onSubmit={(event) => {
          const data = form(event);
          void command("review", { linkId: link.id, decision: data.get("decision") });
        }}>
          <label>{t("Independent decision", "स्वतंत्र निर्णय", "स्वतंत्र निर्णय")}<select name="decision">
            {["approved", "rejected", "conflicting"].map((state) => <option value={state} key={state}>{label(state)}</option>)}
          </select></label>
          <Button type="submit" disabled={busy}>{t("Record review", "समीक्षा दर्ज करें", "पुनरावलोकन नोंदवा")}</Button>
        </form>}
        {role === "admin" && ["approved", "associated"].includes(link.state) && <>
          <Button disabled={busy} onClick={() => setDecision(link.id)}>{link.state === "approved" ?
            t("Associate visit", "भेंट जोड़ें", "भेट जोडा") : t("Revoke association", "लिंक हटाएं", "जोडणी रद्द करा")}</Button>
          {decision === link.id && <Button disabled={busy} onClick={() => {
            void command(link.state === "approved" ? "associate" : "revoke_association", { linkId: link.id }); setDecision(undefined);
          }}>{t("Confirm decision", "निर्णय की पुष्टि", "निर्णय निश्चित करा")}</Button>}
        </>}
      </article>)}
    </section>}
  </div>;
}
