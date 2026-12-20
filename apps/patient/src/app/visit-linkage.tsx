"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@ocaise/ui";
import { receptionPost, useReception } from "@ocaise/apps-shared/reception-client";
import { localize } from "./copy";
import { usePatient } from "./preferences";

type View = {
  hospitals: { id: string; name: string }[];
  family: { id: string; name: string }[];
  consents: { id: string; hospital: string; expiresAt: string }[];
  links: { id: string; state: string; createdAt: string }[];
};
type Result = { state: string; id: string };
type Identifier = { identifier: string; qr?: string; expiresAt: string };

export function ArrivalIdentifier({ visitId }: { visitId: string }) {
  const { prefs: { locale, low }, offline } = usePatient();
  const t = localize(locale);
  const [code, setCode] = useState<Identifier>();
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  if (offline) return null;
  return <details className="stack">
    <summary>{t("Arrival code", "उपस्थिति कोड", "हजेरी संकेत")}</summary>
    <p>{t("At the hospital, ask the desk to verify arrival or show the code at an authorized scanner.", "अस्पताल में रिसेप्शन से उपस्थिति सत्यापित कराएं या अधिकृत स्कैनर पर कोड दिखाएं।", "रुग्णालयात स्वागत कक्षाकडून हजेरी पडताळा किंवा अधिकृत स्कॅनरवर संकेत दाखवा.")}</p>
    <Button kind="secondary" disabled={loading} onClick={async () => {
      setCode(undefined);
      setError(false);
      setLoading(true);
      try {
        setCode(await receptionPost<Identifier>({ action: "arrival_identifier", visitId, lowData: low, request: crypto.randomUUID() }));
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    }}>{t("Generate arrival code", "उपस्थिति कोड बनाएं", "हजेरी संकेत तयार करा")}</Button>
    {error && <p role="alert">{t("Code unavailable. The desk can verify your arrival.", "कोड उपलब्ध नहीं है। रिसेप्शन उपस्थिति सत्यापित कर सकता है।", "संकेत उपलब्ध नाही. स्वागत कक्ष हजेरी पडताळू शकतो.")}</p>}
    {code && <>
      {!low && code.qr && (
        <img src={code.qr} width={240} height={240} alt={t("Arrival QR", "उपस्थिति QR", "हजेरी QR")} />
      )}
      <code style={{ overflowWrap: "anywhere" }}>{code.identifier}</code>
      <p>{t("Expires at", "समाप्ति", "कालबाह्य वेळ")} <time dateTime={code.expiresAt}>{new Date(code.expiresAt).toLocaleTimeString(locale)}</time></p>
    </>}
  </details>;
}

export function VisitLinkage() {
  const { prefs: { locale } } = usePatient();
  const t = localize(locale);
  const { view, offline, error, busy, run, refresh } = useReception<View>();
  const [feedback, setFeedback] = useState("");
  const hospitals = view?.hospitals.map((item) => <option key={item.id} value={item.id}>{item.name}</option>);
  const hospitalField = <label>{t("Hospital", "अस्पताल", "रुग्णालय")}<select name="hospital" required>
    <option value="">{t("Choose hospital", "अस्पताल चुनें", "रुग्णालय निवडा")}</option>{hospitals}
  </select></label>;
  async function submit(event: FormEvent<HTMLFormElement>, action: "grant" | "link") {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setFeedback("");
    const response = await run<Result>(action, {
      hospitalId: values.get("hospital"), ...(action === "grant" ? {
        consent: values.has("consent"), familyId: values.get("family") || null,
      } : { reference: String(values.get("reference")).trim() }),
    });
    if (!response) return;
    setFeedback(action === "grant" ? t("Share the consent reference with reception.", "सहमति संदर्भ रिसेप्शन को दें।", "संमती संदर्भ स्वागत कक्षाला द्या.") :
      t("Request submitted. Visit reception for verification.", "अनुरोध भेज दिया गया। सत्यापन के लिए रिसेप्शन जाएं।", "विनंती पाठवली. पडताळणीसाठी स्वागत कक्षाला भेट द्या."));
    void refresh();
  }

  return <div className="stack">
    <h1>{t("Link Walk-in Booking", "वॉक-इन बुकिंग जोड़ें", "प्रत्यक्ष भेट जोडा")}</h1>
    {offline ? <p role="status">{t("Reconnect before continuing.", "जारी रखने से पहले फिर जुड़ें।", "पुढे जाण्यापूर्वी पुन्हा कनेक्ट करा.")}</p> : <>
      {error && <p role="alert">{error === "401" ?
        t("Sign in again.", "फिर साइन इन करें।", "पुन्हा साइन इन करा.") :
        t("Could not complete the request. Retry the same action.", "अनुरोध पूरा नहीं हुआ। वही कार्रवाई फिर करें।", "विनंती पूर्ण झाली नाही. तीच कृती पुन्हा करा.")}</p>}
      {feedback && <p role="status">{feedback}</p>}
      {!view ? (error ? <Button onClick={() => void refresh()}>{t("Retry", "फिर प्रयास करें", "पुन्हा प्रयत्न करा")}</Button> :
        <p role="status">{t("Loading hospitals…", "अस्पताल लोड हो रहे हैं…", "रुग्णालये लोड होत आहेत…")}</p>) : <>
        <form className="profile-summary stack" onSubmit={(event) => void submit(event, "link")}>
          {hospitalField}
          <label>{t("Visit locator on the token slip", "टोकन पर्ची पर भेंट संदर्भ", "टोकन पावतीवरील भेट संदर्भ")}
            <input name="reference" required maxLength={36} autoComplete="off" />
          </label>
          <Button type="submit" disabled={busy}>{t("Request linkage", "लिंक का अनुरोध करें", "जोडणीची विनंती करा")}</Button>
        </form>
        {view.links.length > 0 && <section className="profile-summary stack">
          <h2>{t("Linkage requests", "लिंक अनुरोध", "जोडणी विनंत्या")}</h2>
          {view.links.map((item) => <p key={item.id}>
            <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString(locale)}</time> · {({
              pending: t("Pending", "लंबित", "प्रलंबित"), approved: t("Approved", "स्वीकृत", "मंजूर"),
              rejected: t("Rejected", "अस्वीकृत", "नामंजूर"), conflicting: t("Conflicting evidence", "विरोधी साक्ष्य", "परस्परविरोधी पुरावा"),
              associated: t("Associated", "जुड़ा हुआ", "जोडले"), revoked: t("Revoked", "रद्द", "रद्द"),
            })[item.state]} · <code>{item.id}</code>
          </p>)}
        </section>}
        <form className="profile-summary stack" onSubmit={(event) => void submit(event, "grant")}>
          <h2>{t("Allow reception to assist", "रिसेप्शन को सहायता की अनुमति दें", "स्वागत कक्षाला सहाय्याची परवानगी द्या")}</h2>
          {hospitalField}
          <label>{t("Booking for", "किसके लिए बुकिंग", "कोणासाठी नोंदणी")}<select name="family">
            <option value="">{t("Myself", "स्वयं", "स्वतः")}</option>
            {view.family.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label><input name="consent" type="checkbox" required /> {t("Share the selected name for booking assistance for 30 minutes.", "बुकिंग सहायता के लिए चुना गया नाम 30 मिनट तक साझा करें।", "नोंदणी सहाय्यासाठी निवडलेले नाव 30 मिनिटे सामायिक करा.")}</label>
          <Button type="submit" disabled={busy}>{t("Grant booking consent", "बुकिंग की सहमति दें", "नोंदणीस संमती द्या")}</Button>
        </form>
        {view.consents.map((item) => <article className="profile-summary stack" key={item.id}>
          <p>{item.hospital} · <time dateTime={item.expiresAt}>{new Date(item.expiresAt).toLocaleTimeString(locale)}</time></p>
          <code style={{ overflowWrap: "anywhere" }}>{item.id}</code>
          <Button kind="secondary" disabled={busy} onClick={async () => {
            if (await run<Result>("revoke", { id: item.id })) void refresh();
          }}>{t("Revoke consent", "सहमति रद्द करें", "संमती रद्द करा")}</Button>
        </article>)}
      </>}
    </>}
  </div>;
}
