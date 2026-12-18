"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PaymentCheckout, PaymentHistory } from "@ocaise/apps-shared/payment-ui";
import { Button } from "@ocaise/ui";
import { localize } from "./copy";
import { ArrivalIdentifier } from "./visit-linkage";
import { usePatient } from "./preferences";

type Booking = {
  id: string;
  hospitalId: string;
  doctorId: string;
  hospital: string;
  doctor: string;
  serviceDate: string;
  expiresAt: string;
  state: string;
  token?: number;
  appointmentId?: string;
  reasons?: string[];
};
type Bookings = {
  reservations: Booking[];
  legacy: (Booking & { appointmentId: string })[];
  beneficiaries: { id: string; fullName: string }[];
  syntheticCheckout: boolean;
};
type BookingQuote = { hospital?: string; doctor?: string; state: string; reasons?: string[] };

async function post<T>(path: string, data: object): Promise<T> {
  const result = await fetch(path, {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify(data),
  });
  if (!result.ok) throw new Error(String(result.status));
  return result.json();
}

export function BookingScreen({ page, search }: { page: string; search: string }) {
  const { prefs: { locale }, offline } = usePatient();
  const t = localize(locale);
  const params = new URLSearchParams(search);
  const id = params.get("reservation");
  const doctorId = params.get("doctor");
  const hospitalId = params.get("hospital");
  const [records, setRecords] = useState<Bookings>();
  const [quote, setQuote] = useState<BookingQuote>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancel, setCancel] = useState(false);
  const [revision, setRevision] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const locked = useRef(false);
  const retry = useRef<{ payload: string; key: string } | null>(null);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (offline) return;
    let active = true;
    void post<Bookings>("/api/booking", { action: "read" }).then((value) => {
      if (active) {
        setRecords(value);
        setError("");
      }
    }).catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [revision, offline]);
  useEffect(() => {
    if (page !== "book" || offline) return;
    let active = true;
    void post<BookingQuote>("/api/booking", { action: "quote", hospitalId, doctorId })
      .then((value) => { if (active) setQuote(value); })
      .catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [page, revision, offline, hospitalId, doctorId]);
  useEffect(() => {
    if (page !== "checkout") return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [page]);

  function describe(state: string, reasons?: string[]) {
    if (reasons?.includes("break")) return t("The doctor or hospital is on a break.", "डॉक्टर या अस्पताल विराम पर है।", "डॉक्टर किंवा रुग्णालय विश्रांतीवर आहे.");
    if (reasons?.includes("presence_unverified") || reasons?.includes("approved_leave") || reasons?.includes("pending_leave")) {
      return t("Doctor presence is unavailable.", "डॉक्टर की उपस्थिति उपलब्ध नहीं है।", "डॉक्टरांची उपस्थिती उपलब्ध नाही.");
    }
    if (state === "full") return t("Online capacity is full.", "ऑनलाइन क्षमता भर गई है।", "ऑनलाइन क्षमता पूर्ण झाली आहे.");
    if (state === "quota") return t("You have three unresolved checkouts.", "आपके तीन चेकआउट लंबित हैं।", "तुमचे तीन चेकआउट प्रलंबित आहेत.");
    if (state === "duplicate") return t("This person already has a reservation or visit for today.", "इस व्यक्ति का आज के लिए आरक्षण या अपॉइंटमेंट है।", "या व्यक्तीचे आजचे आरक्षण किंवा भेट आधीच आहे.");
    if (state === "expired") return t("The reservation expired. Check availability again.", "आरक्षण समाप्त हुआ। उपलब्धता फिर देखें।", "आरक्षण कालबाह्य झाले. उपलब्धता पुन्हा तपासा.");
    if (state === "reconcile" || state === "review_required") return t("This checkout needs review before another attempt.", "फिर कोशिश करने से पहले इस चेकआउट की समीक्षा ज़रूरी है।", "पुन्हा प्रयत्न करण्यापूर्वी चेकआउटची तपासणी आवश्यक आहे.");
    if (state === "reserved" || state === "payment_pending") return t("Checkout pending", "चेकआउट लंबित", "चेकआउट प्रलंबित");
    if (state === "confirmed" || state === "booked") return t("Confirmed", "पुष्टि हुई", "निश्चित");
    if (state === "in_consult") return t("In consultation", "परामर्श चल रहा है", "तपासणी सुरू आहे");
    if (state === "no_show") return t("No-show recorded", "अनुपस्थिति दर्ज", "गैरहजेरी नोंदली");
    if (state === "completed") return t("Completed", "पूरा हुआ", "पूर्ण");
    if (state === "cancelled") return t("Cancelled", "रद्द", "रद्द");
    if (state === "disrupted") return t("Hospital disruption. Contact reception.", "अस्पताल में व्यवधान। रिसेप्शन से संपर्क करें।", "रुग्णालयात व्यत्यय. स्वागत कक्षाशी संपर्क साधा.");
    return t("Online booking is closed or availability could not be confirmed.", "ऑनलाइन बुकिंग बंद है या उपलब्धता की पुष्टि नहीं हुई।", "ऑनलाइन बुकिंग बंद आहे किंवा उपलब्धतेची पुष्टी झाली नाही.");
  }

  function mutate(action: string, values: object, onResult: (value: Booking) => void) {
    if (locked.current || offline) return;
    locked.current = true;
    setBusy(true);
    setError("");
    const payload = JSON.stringify({ action, ...values });
    if (retry.current?.payload !== payload) retry.current = { key: crypto.randomUUID(), payload };
    void post<Booking>("/api/booking", { action, ...values, request: retry.current.key })
      .then((result) => {
        retry.current = null;
        onResult(result);
      })
      .catch(() => setError("interrupted"))
      .finally(() => { locked.current = false; setBusy(false); });
  }

  const current = records?.reservations.find((record) => record.id === id);
  const expired = current?.state === "reserved" && Date.parse(current.expiresAt) <= now;
  const fee = t("₹20 total, including applicable taxes. Voluntary cancellation and no-show are non-refundable.", "कुल ₹20, लागू कर सहित। स्वेच्छा से रद्द करने या अनुपस्थित रहने पर राशि वापस नहीं होगी।", "लागू करांसह एकूण ₹20. स्वेच्छेने भेट रद्द केल्यास किंवा गैरहजर राहिल्यास रक्कम परत मिळणार नाही.");
  const title = page === "book" ? t("Book a visit", "भेंट बुक करें", "भेट नोंदवा") :
    page === "checkout" ? t("Checkout", "चेकआउट", "चेकआउट") :
    page === "confirmation" ? t("Your visit", "आपकी भेंट", "तुमची भेट") :
    t("Appointments", "अपॉइंटमेंट", "भेटी");
  const show = (booking: Booking) => <>
    <h2>{booking.doctor}</h2><p>{booking.hospital} · {booking.serviceDate}</p>
    <p>{describe(expired ? "expired" : booking.state)}</p>
    {booking.token != null && <p>{t("Token", "टोकन", "टोकन")} <strong>{String(booking.token).padStart(3, "0")}</strong></p>}
  </>;
  const feedback = error === "interrupted"
    ? t("The response was interrupted. Retry or refresh to retrieve the current booking.", "जवाब बीच में रुक गया। वर्तमान बुकिंग देखने के लिए फिर प्रयास करें या रीफ़्रेश करें।", "प्रतिसाद खंडित झाला. सध्याची बुकिंग मिळवण्यासाठी पुन्हा प्रयत्न करा किंवा रीफ्रेश करा.")
    : error === "401" ? t("Sign in again.", "फिर साइन इन करें।", "पुन्हा साइन इन करा.")
    : error && (!/^\d{3}$/u.test(error) ? describe(error) : t("Could not load bookings.", "बुकिंग लोड नहीं हुई।", "बुकिंग लोड झाली नाही."));
  const go = (result: Booking) => {
    if (result.state === "confirmed") window.location.hash = "confirmation?reservation=" + result.id;
    else if (result.state === "reserved") window.location.hash = "checkout?reservation=" + result.id;
    else { refresh(); setError(result.state); }
  };

  return <div className="stack">
    <h1>{title}</h1>
    {offline ? null : <>
      {feedback && <p role="alert">{feedback}</p>}
      {error && <Button kind="secondary" onClick={refresh}>{t("Refresh", "रीफ़्रेश", "रीफ्रेश")}</Button>}
      {!records ? (!error && <p role="status">{t("Loading bookings…", "बुकिंग लोड हो रही है…", "बुकिंग लोड होत आहे…")}</p>) :
        page === "book" ? <>
          <a href="#find">{t("Find care", "इलाज खोजें", "आरोग्यसेवा शोधा")}</a>
          {!quote ? (!error && <p role="status">{t("Checking availability…", "उपलब्धता जाँची जा रही है…", "उपलब्धता तपासत आहे…")}</p>) :
            !quote.doctor || !quote.hospital ? <p>{describe("unavailable")}</p> : <>
              <h2>{quote.doctor}</h2><p>{quote.hospital}</p>
              <p>{fee}</p>
              <p>{quote.state === "available"
                ? t("Available today. Availability is checked again when you reserve.", "आज उपलब्ध। आरक्षण के समय फिर जाँच होगी।", "आज उपलब्ध. आरक्षण करताना पुन्हा तपासले जाईल.")
                : describe(quote.state, quote.reasons)}</p>
              <form className="stack patient-authority-form" onSubmit={(event: FormEvent<HTMLFormElement>) => {
                event.preventDefault();
                const familyId = new FormData(event.currentTarget).get("beneficiary") || null;
                mutate("reserve", { hospitalId, doctorId, familyId }, go);
              }}>
                <label>{t("Who is this visit for?", "यह भेंट किसके लिए है?", "ही भेट कोणासाठी आहे?")}
                  <select name="beneficiary"><option value="">{t("Myself", "मेरे लिए", "माझ्यासाठी")}</option>
                    {records.beneficiaries.map((person) => <option value={person.id} key={person.id}>{person.fullName}</option>)}
                  </select>
                </label>
                <Button type="submit" disabled={busy || quote.state !== "available"}>
                  {t("Reserve capacity", "स्थान आरक्षित करें", "जागा राखून ठेवा")}</Button>
              </form>
            </>}
        </> : page === "appointments" ? <>
          <a href="#find">{t("Find care", "इलाज खोजें", "आरोग्यसेवा शोधा")}</a>
          {!records.reservations.length && !records.legacy.length &&
            <p>{t("No appointments yet.", "अभी कोई अपॉइंटमेंट नहीं।", "अद्याप भेटी नाहीत.")}</p>}
          {records.reservations.map((record) => <article className="profile-summary stack" key={record.id}>
            {show(record)}
            {record.appointmentId && record.state === "confirmed" && <ArrivalIdentifier visitId={record.appointmentId} />}
            {["reserved", "confirmed", "disrupted", "reconcile"].includes(record.state) &&
              <a href={"#" + (record.state === "reserved" ? "checkout" : "confirmation") + "?reservation=" + record.id}>
                {t("View visit", "भेंट देखें", "भेट पाहा")}
              </a>}
          </article>)}
          <PaymentHistory />
          {records.legacy.map((record) => <article className="profile-summary stack" key={record.appointmentId}>{show(record)}{record.state === "booked" && <ArrivalIdentifier visitId={record.appointmentId} />}</article>)}
        </> : !current ? <p>{t("This booking is unavailable.", "यह बुकिंग उपलब्ध नहीं है।", "ही बुकिंग उपलब्ध नाही.")} <a href="#appointments">{t("Appointments", "अपॉइंटमेंट", "भेटी")}</a></p> : <>
          {show(current)}
          <a href="#appointments">{t("Appointments", "अपॉइंटमेंट", "भेटी")}</a>
          {page === "checkout" && current.state === "reserved" && !expired && <>
            <p>{fee}</p>
            <p>{t("Reserved until", "इतने बजे तक आरक्षित", "या वेळेपर्यंत आरक्षित")} <time dateTime={current.expiresAt}>{new Date(current.expiresAt).toLocaleTimeString(locale)}</time></p>
            {records.syntheticCheckout && current.id && <PaymentCheckout reservationId={current.id} onConfirmed={() => window.location.hash = "confirmation?reservation=" + current.id} />}
            {!records.syntheticCheckout && <p>{t("Checkout is currently unavailable.", "चेकआउट अभी उपलब्ध नहीं है।", "चेकआउट सध्या उपलब्ध नाही.")}</p>}
            <Button kind="secondary" disabled={busy} onClick={() => mutate("release", { id, acknowledged: true }, go)}>
              {t("Release reservation", "आरक्षण छोड़ें", "आरक्षण सोडा")}</Button>
          </>}
          {page === "confirmation" && current.state === "confirmed" && <>
            {current.appointmentId && <ArrivalIdentifier visitId={current.appointmentId} />}
            <a href="#live">{t("Visit confirmed. Open the Virtual Waiting Room for entitled tracking.", "भेंट की पुष्टि हुई। ट्रैकिंग के लिए वर्चुअल प्रतीक्षा कक्ष खोलें।", "भेट निश्चित झाली. ट्रॅकिंगसाठी आभासी प्रतीक्षा कक्ष उघडा.")}</a>
            {cancel ? <div className="stack"><p>{fee}</p>
              <Button disabled={busy} onClick={() => mutate("cancel", { id, acknowledged: true }, () => { setCancel(false); refresh(); })}>
                {t("Confirm cancellation", "रद्द करने की पुष्टि करें", "रद्द करण्याची पुष्टी करा")}</Button>
              <Button kind="secondary" onClick={() => setCancel(false)}>{t("Keep visit", "भेंट बनाए रखें", "भेट कायम ठेवा")}</Button>
            </div> : <Button kind="secondary" onClick={() => setCancel(true)}>{t("Cancel visit", "भेंट रद्द करें", "भेट रद्द करा")}</Button>}
          </>}
        </>}
    </>}
  </div>;
}
