"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, type Locale, type Preferences } from "@ocaise/ui";
import { common, localize } from "./copy";
import { usePatient } from "./preferences";
import { recordTitles } from "./records";
import { visitCopy } from "./visit/copy";
import { Specialties } from "./visit/directory";

type Fields = Record<string, string>;
type Profile = {
  fullName: string;
  age: number;
  verifiedMobile: string;
  prn: string;
  genderResponse: string | null;
  privacyVersion: string | null;
  version: number;
  optional: Fields;
  medical: Fields;
  preferences: Partial<Preferences>;
};
type Family = {
  id: string;
  fullName: string;
  age: number;
  relationship: string;
  genderResponse: string | null;
  bookingAllowed: boolean;
  linked?: boolean;
  legacy?: boolean;
  medical?: Fields;
  medicalEditable?: boolean;
  contact?: Fields;
  version: number;
};
type Records = {
  profile: Profile;
  family: Family[];
  consents: { id: string; expiresAt: string; accepted: boolean; approved: boolean; delegateName?: string; purpose: string }[];
  favourites: string[];
  card: { id: string; hospitalId: string; expiresAt: string } | null;
};
type Hospital = { id: string; name: string; city: string; state: string; pincode: string; address: string; coordinates: string | null };
type Doctor = {
  id: string;
  hospital_id: string;
  name: string;
  title: string;
  specialty: string;
  experience: number;
  languages: string[];
  availability: "available" | "unavailable" | "unknown";
};
type Directory = { asOf: string; hospitals: Hospital[]; doctors: Doctor[] };

async function command<T>(action: string, fields: object = {}): Promise<T> {
  const result = await fetch("/api/authority", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify({ action, request: crypto.randomUUID(), ...fields }),
  });
  if (!result.ok) throw new Error(String(result.status));
  return result.json();
}

function useRecords<T>(action: "read" | "directory", offline: boolean, view?: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (offline) return;
    let current = true;
    void command<T>(action, { view }).then((value) => {
      if (current) {
        setData(value);
        setError("");
      }
    }).catch((failure: Error) => {
      if (current) setError(failure.message);
    });
    return () => { current = false; };
  }, [action, offline, revision, view]);
  return { data, error, reload };
}

function secret() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function formValues(form: FormData, keys: string[]) {
  return Object.fromEntries(keys.flatMap((key) => {
    const value = String(form.get(key) ?? "").trim();
    return value ? [[key, value]] : [];
  }));
}

function Gender({ value, locale }: { value?: string | null; locale: Locale }) {
  const t = localize(locale);
  return <label>{t("Gender", "लिंग", "लिंग")}
    <select name="genderResponse" defaultValue={value ?? ""} required>
      <option value="" disabled>{t("Select an option", "विकल्प चुनें", "पर्याय निवडा")}</option>
      <option value="FEMALE">{t("Female", "महिला", "स्त्री")}</option>
      <option value="MALE">{t("Male", "पुरुष", "पुरुष")}</option>
      <option value="OTHER">{t("Other", "अन्य", "इतर")}</option>
      <option value="PREFER_NOT_TO_SAY">{t("Prefer not to say", "नहीं बताना चाहते", "सांगणे पसंत नाही")}</option>
    </select>
  </label>;
}

function IdentityFields({ locale, person }: { locale: Locale; person?: Pick<Profile, "fullName" | "age" | "genderResponse"> }) {
  const t = localize(locale);
  return <>
    <label>{t("Full name", "पूरा नाम", "पूर्ण नाव")}
      <input name="fullName" defaultValue={person?.fullName} autoComplete="name" minLength={2} maxLength={100} required />
    </label>
    <label>{t("Age", "आयु", "वय")}
      <input name="age" defaultValue={person?.age} type="number" min={0} max={125} required />
    </label>
    <Gender locale={locale} value={person?.genderResponse} />
  </>;
}

type Field = [string, string, string, string, string?];
const contactFields: Field[] = [
  ["email", "Email", "ईमेल", "ईमेल", "email"],
  ["phone", "Phone", "फ़ोन", "फोन", "tel"],
  ["emergencyContact", "Emergency contact", "आपातकालीन संपर्क", "आपत्कालीन संपर्क"],
];
const profileFields: Field[] = [
  ["dob", "Date of birth", "जन्म तिथि", "जन्मदिनांक", "date"],
  contactFields[0],
  ["alternateContact", "Alternate contact", "वैकल्पिक संपर्क", "पर्यायी संपर्क"],
  ["address", "Address", "पता", "पत्ता"],
  contactFields[2],
];
const medicalFields: Field[] = [
  ["bloodGroup", "Blood group", "रक्त समूह", "रक्तगट"],
  ["allergies", "Allergies", "एलर्जी", "अॅलर्जी"],
  ["conditions", "Medical conditions", "स्वास्थ्य स्थितियाँ", "आरोग्य स्थिती"],
  ["medicines", "Current medicines", "वर्तमान दवाएँ", "सध्याची औषधे"],
  ["surgeries", "Prior surgeries", "पिछली सर्जरी", "मागील शस्त्रक्रिया"],
  ["history", "Relevant history", "प्रासंगिक इतिहास", "संबंधित इतिहास"],
  ["height", "Height (cm)", "ऊँचाई (सेमी)", "उंची (सेमी)"],
  ["weight", "Weight (kg)", "वज़न (किलो)", "वजन (किलो)"],
  ["assistance", "Assistance requirements", "सहायता की ज़रूरतें", "मदतीच्या गरजा"],
];

function OptionalFields({ fields, values, locale }: { fields: Field[]; values?: Fields; locale: Locale }) {
  const t = localize(locale);
  return fields.map(([key, en, hi, mr, type]) => <label key={key}>{t(en, hi, mr)}
    <input name={key} type={type ?? "text"} maxLength={1000} defaultValue={values?.[key]} />
  </label>);
}

function identityInput(form: FormData) {
  return { fullName: form.get("fullName"), age: Number(form.get("age")), genderResponse: form.get("genderResponse") };
}

function ProfileEditor({ profile, locale, submit, busy }: {
  profile: Profile; locale: Locale; busy: boolean; submit: (action: string, fields: object) => void;
}) {
  const t = localize(locale);
  return <form className="stack patient-authority-form" key={profile.version} onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    submit("profile_save", {
      ...identityInput(form), version: profile.version, acknowledged: form.has("privacy"),
      optional: formValues(form, [...profileFields.map(([key]) => key), "language"]),
      medical: formValues(form, medicalFields.map(([key]) => key)),
    });
  }}>
    <p>{t("Verified mobile", "सत्यापित मोबाइल", "पडताळलेला मोबाइल")} <bdi>{profile.verifiedMobile}</bdi></p>
    <p>PRN <bdi>{profile.prn}</bdi></p>
    <IdentityFields locale={locale} person={profile} />
    {!profile.privacyVersion && <label>
      <input name="privacy" type="checkbox" required /> {t("I have read the privacy notice.", "मैंने गोपनीयता सूचना पढ़ ली है।", "मी गोपनीयता सूचना वाचली आहे.")}
      {" "}<a href="/#privacy">{common(locale).privacy}</a>
    </label>}
    <details>
      <summary>{t("Optional contact details", "वैकल्पिक संपर्क विवरण", "पर्यायी संपर्क तपशील")}</summary>
      <OptionalFields fields={profileFields} values={profile.optional} locale={locale} />
      <label>{t("Preferred language", "पसंदीदा भाषा", "पसंतीची भाषा")}
        <select name="language" defaultValue={profile.optional.language ?? ""}>
          <option value="">—</option><option value="en">English</option>
          <option value="hi">हिन्दी</option><option value="mr">मराठी</option>
        </select>
      </label>
    </details>
    <details>
      <summary>{t("Patient-reported medical information", "रोगी द्वारा बताई गई चिकित्सा जानकारी", "रुग्णाने दिलेली वैद्यकीय माहिती")}</summary>
      <p>{t("Leave unknown information blank. Enter “None” when you know there is none.",
        "अज्ञात जानकारी खाली छोड़ें। कुछ न होने की पुष्टि हो तो “कोई नहीं” लिखें।",
        "माहिती माहीत नसल्यास रिकामी ठेवा. काही नसल्याची खात्री असल्यास “काहीही नाही” लिहा.")}</p>
      <OptionalFields fields={medicalFields} values={profile.medical} locale={locale} />
    </details>
    <Button type="submit" disabled={busy}>{t("Save profile", "प्रोफ़ाइल सहेजें", "प्रोफाइल जतन करा")}</Button>
  </form>;
}

function FamilyEditor({ member, locale, onSave, busy }: {
  member?: Family; locale: Locale; busy: boolean; onSave: (fields: object) => void;
}) {
  const t = localize(locale);
  const relationships = [
    ["SPOUSE", t("Spouse", "जीवनसाथी", "जोडीदार")], ["CHILD", t("Child", "बच्चा", "मूल")],
    ["PARENT", t("Parent", "माता-पिता", "पालक")], ["SIBLING", t("Sibling", "भाई या बहन", "भावंड")],
    ["OTHER", t("Other", "अन्य", "इतर")],
  ];
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onSave({ ...identityInput(form), id: member?.id, version: member?.version ?? 0,
      relationship: form.get("relationship"), contact: formValues(form, contactFields.map(([key]) => key)) });
    if (!member) event.currentTarget.reset();
  }
  return <form className="stack patient-authority-form" onSubmit={save} key={member?.version ?? 0}>
    <IdentityFields locale={locale} person={member} />
    <label>{t("Relationship", "संबंध", "नाते")}
      <select name="relationship" defaultValue={member?.relationship ?? ""} required>
        <option value="" disabled>—</option>
        {relationships.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <details><summary>{t("Optional contact details", "वैकल्पिक संपर्क विवरण", "पर्यायी संपर्क तपशील")}</summary>
      <OptionalFields fields={contactFields} values={member?.contact} locale={locale} />
    </details>
    <Button type="submit" disabled={busy}>{t("Save family member", "सदस्य सहेजें", "सदस्य जतन करा")}</Button>
  </form>;
}

function Purpose({ locale }: { locale: Locale }) {
  const t = localize(locale);
  return <label>{t("Permission", "अनुमति", "परवानगी")}
    <select name="purpose" required>
      <option value="booking">{t("Booking only", "केवल बुकिंग", "फक्त बुकिंग")}</option>
      <option value="medical">{t("Read patient-reported medical information", "रोगी की बताई चिकित्सा जानकारी पढ़ें", "रुग्णाने दिलेली वैद्यकीय माहिती वाचा")}</option>
    </select>
  </label>;
}

function FamilyScreen({ records, locale, run, busy }: {
  records: Records; locale: Locale; busy: boolean;
  run: (action: string, fields: object, done?: (value: { id: string; expiresAt: string; qr?: string }) => void) => void;
}) {
  const t = localize(locale);
  const [issued, setIssued] = useState("");
  return <>
    <details>
      <summary>{t("Add family member", "सदस्य जोड़ें", "सदस्य जोडा")}</summary>
      <FamilyEditor locale={locale} busy={busy} onSave={(fields) => run("family_save", fields)} />
    </details>
    {records.family.map((member) => <article className="profile-summary stack" key={member.id}>
      <h2>{member.fullName}</h2>
      <p>{member.bookingAllowed
        ? t("Booking permission active", "बुकिंग अनुमति सक्रिय", "बुकिंग परवानगी सक्रिय")
        : t("Booking permission unavailable", "बुकिंग अनुमति उपलब्ध नहीं", "बुकिंग परवानगी उपलब्ध नाही")}</p>
      {member.medicalEditable && <details>
        <summary>{t("Edit patient-reported medical information", "रोगी की चिकित्सा जानकारी बदलें", "रुग्णाची वैद्यकीय माहिती बदला")}</summary>
        <form className="stack patient-authority-form" key={member.version} onSubmit={(event) => {
          event.preventDefault();
          run("family_medical_save", { id: member.id, version: member.version,
            medical: formValues(new FormData(event.currentTarget), medicalFields.map(([key]) => key)) });
        }}>
          <OptionalFields fields={medicalFields} values={member.medical} locale={locale} />
          <Button type="submit" disabled={busy}>{t("Save medical information", "चिकित्सा जानकारी सहेजें", "वैद्यकीय माहिती जतन करा")}</Button>
        </form>
      </details>}
      {member.medical && !member.medicalEditable && <details>
        <summary>{t("Patient-reported medical information", "रोगी द्वारा बताई गई चिकित्सा जानकारी", "रुग्णाने दिलेली वैद्यकीय माहिती")}</summary>
        <dl>{medicalFields.map(([key, en, hi, mr]) => <div key={key}>
          <dt>{t(en, hi, mr)}</dt><dd>{member.medical?.[key] ?? t("Unknown", "अज्ञात", "माहीत नाही")}</dd>
        </div>)}</dl>
      </details>}
      {!member.legacy && <>
        {!member.linked && <details><summary>{t("Edit family record", "सदस्य बदलें", "सदस्य बदला")}</summary>
          <FamilyEditor member={member} locale={locale} busy={busy} onSave={(fields) => run("family_save", fields)} />
        </details>}
        {member.age >= 18 && <form className="stack patient-authority-form" onSubmit={(event) => {
          event.preventDefault();
          const form = new FormData(event.currentTarget);
          run("consent_accept", { id: member.id, version: member.version, secret: form.get("code"), purpose: form.get("purpose") });
          event.currentTarget.reset();
        }}>
          <Purpose locale={locale} />
          <label>{t("Consent code", "सहमति कोड", "संमती कोड")} <input name="code" autoComplete="off" required maxLength={64} /></label>
          <Button type="submit" disabled={busy}>{t("Accept permission", "अनुमति स्वीकारें", "परवानगी स्वीकारा")}</Button>
        </form>}
        <Button kind="secondary" disabled={busy} onClick={() => run("family_revoke", { id: member.id, version: member.version })}>
          {t("Remove family record", "परिवार रिकॉर्ड हटाएँ", "कुटुंब नोंद काढा")}
        </Button>
      </>}
    </article>)}
    <details>
      <summary>{t("Share a permission", "अनुमति साझा करें", "परवानगी शेअर करा")}</summary>
      <form className="stack patient-authority-form" onSubmit={(event) => {
        event.preventDefault();
        const value = secret();
        const purpose = new FormData(event.currentTarget).get("purpose");
        run("consent_issue", { secret: value, purpose }, () => setIssued(value));
      }}>
        <Purpose locale={locale} />
        <Button type="submit" disabled={busy}>{t("Create consent code", "सहमति कोड बनाएँ", "संमती कोड तयार करा")}</Button>
      </form>
      {issued && <p className="patient-code"><code>{issued}</code></p>}
      {records.consents.map((item) => <div key={item.id} className="row">
        <span>{item.purpose === "medical" ? t("Medical information", "चिकित्सा जानकारी", "वैद्यकीय माहिती") : t("Booking only", "केवल बुकिंग", "फक्त बुकिंग")}
          {" "}{item.approved ? t("active", "सक्रिय", "सक्रिय") : t("pending", "लंबित", "प्रलंबित")}
          {item.delegateName && <> · {item.delegateName}</>}</span>
        {item.accepted && !item.approved && item.delegateName && <Button kind="secondary" disabled={busy}
          onClick={() => run("consent_approve", { id: item.id })}>
          {t("Approve permission", "अनुमति मंज़ूर करें", "परवानगी मंजूर करा")}
        </Button>}
        <Button kind="secondary" disabled={busy} onClick={() => {
          setIssued("");
          run("consent_revoke", { id: item.id });
        }}>{t("Revoke", "रद्द करें", "रद्द करा")}</Button>
      </div>)}
    </details>
  </>;
}

function DirectoryScreen({ page, search, directory, favourites, locale, stale, toggle, refresh }: {
  page: string; search: string; directory: Directory; favourites: string[]; locale: Locale; stale: boolean;
  toggle: (id: string, saved: boolean) => void;
  refresh: () => void;
}) {
  const t = localize(locale);
  const c = visitCopy(locale);
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState<{ latitude: number; longitude: number }>();
  const [locationError, setLocationError] = useState(false);
  const params = new URLSearchParams(search);
  const site = params.get("site");
  const doctorId = params.get("id");
  const specialty = params.get("specialty");
  const tab = page === "find" ? "hospitals" : page;
  const detail = page === "doctor" || page === "hospital";
  const match = (...values: string[]) => values.some((value) => value.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const hospitals = directory.hospitals.filter((item) => (!site || item.id === site)
    && match(item.name, item.city, item.pincode, item.state, item.address));
  if (location) hospitals.sort((a, b) => distance(a) - distance(b));
  const sites = new Map(directory.hospitals.map((item) => [item.id, item]));
  function distance(item: Hospital) {
    const pair = item.coordinates?.split(",").map(Number);
    if (!location || !pair || pair.length !== 2 || pair.some((value) => !Number.isFinite(value))) return Infinity;
    const longitude = (pair[1] - location.longitude) * Math.cos(location.latitude * Math.PI / 180);
    return Math.hypot(pair[0] - location.latitude, longitude);
  }
  const specialties: Record<string, string> = {
    medicine: "medicine|general", pediatrics: "pediatr|paediatr", orthopedics: "orthop",
    cardiology: "cardio", dermatology: "dermat", ent: "ent|otolaryng",
    eyes: "ophthalm|eye", dental: "dental|dentist",
  };
  const doctors = directory.doctors.filter((doctor) => {
    const clinic = sites.get(doctor.hospital_id);
    return (!site || doctor.hospital_id === site) && (!doctorId || doctor.id === doctorId)
      && (page !== "favourites" || favourites.includes(doctor.id))
      && (!specialty || new RegExp(specialties[specialty] ?? "^$", "iu").test(doctor.specialty))
      && match(doctor.name, doctor.specialty, clinic?.name ?? "", clinic?.city ?? "", clinic?.pincode ?? "");
  });
  if (location) doctors.sort((a, b) => distance(sites.get(a.hospital_id)!) - distance(sites.get(b.hospital_id)!));
  const showHospitals = ["all", "hospitals", "hospital"].includes(tab);
  const showDoctors = tab !== "hospitals";
  return <>
    <div role="search" className="visit-search" hidden={detail || page === "favourites"}>
      <label htmlFor="verified-search">{t("Name, specialty, city or PIN", "नाम, विशेषज्ञता, शहर या पिन", "नाव, विशेषता, शहर किंवा पिन")}</label>
      <input id="verified-search" type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
      <Button kind="secondary" onClick={() => {
        setLocationError(false);
        if (!navigator.geolocation) return setLocationError(true);
        navigator.geolocation.getCurrentPosition(({ coords }) => setLocation({
          latitude: coords.latitude, longitude: coords.longitude,
        }), () => setLocationError(true), { timeout: 10000 });
      }}>{t("Use my location", "मेरा स्थान उपयोग करें", "माझे स्थान वापरा")}</Button>
      {location && <Button kind="secondary" onClick={() => setLocation(undefined)}>{t("Clear location", "स्थान हटाएँ", "स्थान काढा")}</Button>}
      {locationError && <p role="status">{t("Enter a city or PIN to search.", "शहर या पिन दर्ज करें।", "शहर किंवा पिन टाका.")}</p>}
    </div>
    {!detail && page !== "favourites" && <>
      <nav className="visit-tabs" aria-label={c.find}>
        {[["all", c.ui.all], ["doctors", c.doctors], ["hospitals", c.hospitals]].map(([key, title]) =>
          <a key={key} href={"#" + key} aria-current={key === tab ? "page" : undefined}>{title}</a>)}
      </nav>
      <Specialties c={c} />
    </>}
    {stale
      ? <div className="row"><p role="status">{t("Availability is out of date.", "उपलब्धता पुरानी है।", "उपलब्धता जुनी आहे.")}</p>
        <Button kind="secondary" onClick={refresh}>{t("Refresh availability", "उपलब्धता रीफ़्रेश करें", "उपलब्धता पुन्हा तपासा")}</Button></div>
      : <p role="status">{t("Checked", "जाँचा गया", "तपासले")} <time dateTime={directory.asOf}>{new Date(directory.asOf).toLocaleTimeString(locale)}</time></p>}
    <div className="stack">
      {showHospitals && hospitals.map((hospital) => <article className="profile-summary" key={hospital.id}>
        <div><h2><a href={"#hospital?site=" + hospital.id}>{hospital.name}</a></h2>
          <p>{hospital.city} · {hospital.pincode}</p>{site && <p>{hospital.address}</p>}</div>
      </article>)}
      {showDoctors && doctors.map((doctor) => <article className="profile-summary stack" key={doctor.id}>
        <h2><a href={"#doctor?id=" + doctor.id}>{doctor.name}</a></h2>
        <p>{doctor.specialty} · {sites.get(doctor.hospital_id)?.name}</p>
        <p>{doctor.experience} {t("years of experience", "वर्ष का अनुभव", "वर्षांचा अनुभव")} · {doctor.languages.join(", ")}</p>
        {!stale && <p>{doctor.availability === "available" ? t("Available", "उपलब्ध", "उपलब्ध") :
          doctor.availability === "unavailable" ? t("Unavailable", "अनुपलब्ध", "उपलब्ध नाही") :
            t("Availability unknown", "उपलब्धता अज्ञात", "उपलब्धता माहीत नाही")}</p>}
        {page === "doctor" && !stale && doctor.availability === "available" &&
          <a href={`#book?hospital=${doctor.hospital_id}&doctor=${doctor.id}`}>
            {t("Book a visit", "भेंट बुक करें", "भेट नोंदवा")}
          </a>}
        <Button kind="secondary" aria-pressed={favourites.includes(doctor.id)}
          onClick={() => toggle(doctor.id, !favourites.includes(doctor.id))}>
          {favourites.includes(doctor.id) ? t("Remove favourite", "पसंदीदा हटाएँ", "आवडीतून काढा") :
            t("Save favourite", "पसंदीदा सहेजें", "आवडीत जोडा")}
        </Button>
      </article>)}
      {(!showHospitals || !hospitals.length) && (!showDoctors || !doctors.length) &&
        <p>{t("No verified results", "कोई सत्यापित परिणाम नहीं", "पडताळलेले निकाल नाहीत")}</p>}
    </div>
  </>;
}

export function useSignedPreferences(enabled: boolean) {
  const { prefs, update, offline, ready } = usePatient();
  const loaded = useRef(false);
  const apply = useRef({ prefs, update });
  apply.current = { prefs, update };
  useEffect(() => {
    if (!enabled || !ready || offline || loaded.current) return;
    let active = true;
    void command<{ preferences: Partial<Preferences> }>("read", { view: "preferences_only" }).then(({ preferences }) => {
      if (!active) return;
      loaded.current = true;
      if (preferences.locale) apply.current.update({ ...apply.current.prefs, ...preferences });
    }).catch(() => {});
    return () => { active = false; };
  }, [enabled, offline, ready]);
}

export function PatientAuthority({ page, search, links }: { page: string; search: string; links?: ReactNode }) {
  const { prefs, offline } = usePatient();
  const { locale } = prefs;
  const t = localize(locale);
  const titles = recordTitles(locale);
  const isDirectory = ["find", "all", "doctors", "hospitals", "doctor", "hospital", "favourites"].includes(page);
  const fetchDirectory = isDirectory || page === "card";
  const records = useRecords<Records>("read", offline, page);
  const directory = useRecords<Directory>("directory", offline || !fetchDirectory);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [cardQr, setCardQr] = useState<{ qr: string; id: string; expiresAt: string }>();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!fetchDirectory) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (!prefs.low) directory.reload();
    }, 45000);
    return () => window.clearInterval(timer);
  }, [directory.reload, fetchDirectory, prefs.low]);
  useEffect(() => {
    if (!cardQr) return;
    const timer = window.setTimeout(() => setCardQr(undefined),
      Math.max(0, Date.parse(cardQr.expiresAt) - Date.now()));
    return () => window.clearTimeout(timer);
  }, [cardQr]);
  function run(action: string, fields: object, done?: (value: { id: string; expiresAt: string; qr?: string }) => void) {
    if (busy || offline) return;
    setBusy(true);
    setStatus("");
    void command<{ id: string; expiresAt: string; qr?: string }>(action, fields).then((value) => {
      done?.(value);
      records.reload();
      setStatus(t("Saved", "सहेजा गया", "जतन झाले"));
    }).catch((failure: Error) => {
      records.reload();
      setStatus(failure.message === "401" ? t("Sign in again.", "फिर साइन इन करें।", "पुन्हा साइन इन करा.") :
        t("Could not save. Refresh the record and try again.", "सहेजा नहीं गया। रिकॉर्ड रीफ़्रेश करके फिर प्रयास करें।", "जतन झाले नाही. नोंद पुन्हा लोड करून प्रयत्न करा."));
    }).finally(() => setBusy(false));
  }
  const heading = page === "preferences" ? null : page === "profile" ? common(locale).profile :
    page === "family" || page === "favourites" || page === "card" ? titles[page] : common(locale).find;
  const loadError = records.error || (fetchDirectory && directory.error);
  const activeCard = cardQr && records.data?.card?.id === cardQr.id && Date.parse(cardQr.expiresAt) > now;
  return <section className="profile-view stack" aria-busy={busy}>
    {heading && <h1>{heading}</h1>}
    {links}
    {offline ? null
      : loadError ? <div role="status">
        <p>{loadError === "401" ? t("Sign in again.", "फिर साइन इन करें।", "पुन्हा साइन इन करा.") :
          t("Records are unavailable.", "रिकॉर्ड उपलब्ध नहीं हैं।", "नोंदी उपलब्ध नाहीत.")}</p>
        <Button kind="secondary" onClick={() => { records.reload(); if (fetchDirectory) directory.reload(); }}>
          {t("Retry", "फिर प्रयास करें", "पुन्हा प्रयत्न करा")}
        </Button>
      </div> : !records.data || (fetchDirectory && !directory.data) ?
        <p role="status">{t("Loading records…", "रिकॉर्ड लोड हो रहे हैं…", "नोंदी लोड होत आहेत…")}</p> : <>
        {page === "profile" && <ProfileEditor profile={records.data.profile} locale={locale} submit={run} busy={busy} />}
        {page === "family" && <FamilyScreen records={records.data} locale={locale} run={run} busy={busy} />}
        {page === "preferences" && <Button disabled={busy} onClick={() => run("preferences_save", { values: prefs })}>
          {t("Save account preferences", "खाता प्राथमिकताएँ सहेजें", "खात्याची प्राधान्ये जतन करा")}
        </Button>}
        {isDirectory && directory.data && <DirectoryScreen page={page} search={search} directory={directory.data}
          favourites={records.data.favourites} locale={locale} stale={now - Date.parse(directory.data.asOf) > 90000}
          refresh={directory.reload} toggle={(id, saved) => { if (!busy) run("favourite_set", { id, saved }); }} />}
        {page === "card" && directory.data && <>
          <p>{t("The card works once at the selected hospital and expires after 15 minutes.", "कार्ड चुने हुए अस्पताल में एक बार चलता है और 15 मिनट में समाप्त होता है।", "कार्ड निवडलेल्या रुग्णालयात एकदाच चालते आणि १५ मिनिटांत कालबाह्य होते.")}</p>
          {activeCard && cardQr && <>
            {/* Private QR is rendered in memory and never fetched from an image provider. */}
            <img width={240} height={240} src={cardQr.qr} alt={titles.card} />
            <p>{new Date(cardQr.expiresAt).toLocaleTimeString(locale)}</p>
          </>}
          {records.data.card && <Button kind="secondary" disabled={busy} onClick={() => {
            setCardQr(undefined);
            run("card_revoke", { id: records.data!.card!.id });
          }}>{t("Revoke card", "कार्ड रद्द करें", "कार्ड रद्द करा")}</Button>}
          <form className="stack patient-authority-form" onSubmit={(event) => {
            event.preventDefault();
            const hospitalId = new FormData(event.currentTarget).get("hospital");
            run("card_issue", { hospitalId, secret: secret() }, (value) => {
              if (value.qr) setCardQr({ ...value, qr: value.qr });
            });
          }}>
            <label>{visitCopy(locale).hospitals}<select name="hospital" defaultValue="" required>
              <option value="" disabled>—</option>
              {directory.data.hospitals.map((hospital) => <option key={hospital.id} value={hospital.id}>{hospital.name}</option>)}
            </select></label>
            <Button type="submit" disabled={busy || !directory.data.hospitals.length}>{records.data.card
              ? t("Regenerate card", "कार्ड फिर बनाएँ", "कार्ड पुन्हा तयार करा")
              : t("Generate card", "कार्ड बनाएँ", "कार्ड तयार करा")}</Button>
          </form>
        </>}
      </>}
    <p role="status" aria-live="polite">{status}</p>
  </section>;
}
