"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthLanguage } from "./auth-localization";

type ActiveNotice = { id: string; message: string; expiresAt: string };
type Draft = {
  id: string; translations: Record<string,string>; portals: string[]; hospital_id: string | null;
  starts_at: string; expires_at: string; published_at: string | null; withdrawn_at: string | null;
};
const portals = ["patient", "hospital", "admin", "scan", "display"];

async function command(payload: object, signal?: AbortSignal) {
  const response = await fetch("/api/reports", {
    method: "POST", cache: "no-store", headers: {"Content-Type":"application/json","X-OCAIS-Request":"1"},
    body: JSON.stringify({ action: "notice", notice: payload }), signal,
  });
  if (!response.ok) throw new Error("Unavailable");
  return (await response.json()).notice;
}

export function MaintenanceNotices({ station = false, locale, device, credential }: { station?: boolean; locale?: "en"|"hi"|"mr"; device?: string; credential?: string }) {
  const preferences = useAuthLanguage();
  const language = locale ?? preferences.language;
  const [items, setItems] = useState<ActiveNotice[]>([]);
  const [now, setNow] = useState(0);
  useEffect(() => {
    setItems([]);
    let sequence = 0;
    const controller = new AbortController();
    async function refresh() {
      const attempt = ++sequence;
      try {
        const notices = station
          ? await fetch("/api/notices?language=" + encodeURIComponent(language), {cache:"no-store", signal:controller.signal,
            headers:device && credential ? {"x-ocais-device":device, Authorization:"Bearer "+credential} : undefined})
            .then(async response => response.ok ? (await response.json()).notice : [])
          : await command({ action: "active", language }, controller.signal);
        if (!controller.signal.aborted && attempt === sequence) setItems(notices);
      } catch {
        if (!controller.signal.aborted && attempt === sequence) setItems([]);
      }
    }
    setNow(Date.now());
    void refresh();
    const polling = window.setInterval(() => { if (navigator.onLine && !document.hidden) void refresh(); }, 30_000);

    const offline = () => { ++sequence; setItems([]); };
    window.addEventListener("online",refresh);
    window.addEventListener("offline",offline);
    return () => {
      controller.abort();
      clearInterval(polling);

      window.removeEventListener("online",refresh);
      window.removeEventListener("offline",offline);
    };
  }, [language, station, device, credential]);
  useEffect(() => {
    const earliest = Math.min(...items.map(item => Date.parse(item.expiresAt)).filter(expiry => expiry > now));
    if (!Number.isFinite(earliest)) return;
    const expiry = window.setTimeout(() => setNow(Date.now()), Math.min(2147483647,Math.max(1,earliest-Date.now())));
    return () => clearTimeout(expiry);
  }, [items, now]);
  return <>{items.filter(item => Date.parse(item.expiresAt)>now).map(item =>
    <aside className="my-2 border-s-4 border-teal-700 bg-teal-50 p-3 text-slate-950" key={item.id} role="status">{item.message}</aside>)}</>;
}

export function MaintenanceEditor() {
  const { language } = useAuthLanguage();
  const t = (en: string, hi: string, mr: string) => ({en,hi,mr})[language];
  const [items, setItems] = useState<Draft[]>();
  const [preview, setPreview] = useState<Draft>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef<{ fingerprint: string; request: string }>(null);
  async function run(action: () => Promise<void>) {
    if (busy || !navigator.onLine) return;
    setBusy(true);
    setError(false);
    try { await action(); } catch { setError(true); } finally { setBusy(false); }
  }
  async function refresh() { setItems(await command({action:"manage"})); }
  function draft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      action: "draft",
      translations: Object.fromEntries(["en","hi","mr"].map(locale => [locale, form.get(locale)])),
      portals: form.getAll("portal"),
      hospital: form.get("hospital") || null,
      startsAt: new Date(String(form.get("starts"))).toISOString(),
      expiresAt: new Date(String(form.get("ends"))).toISOString(),
    };
    const fingerprint = JSON.stringify(payload);
    if (pending.current?.fingerprint !== fingerprint) pending.current = {fingerprint,request:crypto.randomUUID()};
    const request = pending.current.request;
    void run(async () => {
      setPreview(await command({...payload, request}));
      await refresh();
      pending.current = null;
    });
  }
  return <section className="panel stack" aria-label={t("Maintenance announcements","रखरखाव घोषणाएँ","देखभाल सूचना")}>
    <h2>{t("Maintenance announcements","रखरखाव घोषणाएँ","देखभाल सूचना")}</h2>
    <button type="button" className="secondary" disabled={busy} onClick={() => void run(refresh)}>{t("Manage announcements","घोषणाएँ प्रबंधित करें","सूचना व्यवस्थापित करा")}</button>
    {error && <p role="alert">{t("Announcement action unavailable. Check your access and dates.","घोषणा की कार्रवाई उपलब्ध नहीं है। अनुमति और दिनांक जाँचें।","सूचना कृती उपलब्ध नाही. परवानगी आणि तारखा तपासा.")}</p>}
    {items && <>
      <form className="stack" onSubmit={draft}>
        <fieldset disabled={busy} className="stack">
          <legend>{t("Draft announcement","मसौदा घोषणा","सूचनेचा मसुदा")}</legend>
          {([["en","English"],["hi","हिन्दी"],["mr","मराठी"]]).map(([locale,label]) =>
            <label key={locale} className="grid gap-1">{label}<textarea name={locale} maxLength={480} required /></label>)}
          <fieldset>
            <legend>{t("Target portals","लक्षित पोर्टल","लक्ष्य पोर्टल")}</legend>
            <div className="row">{portals.map(portal => <label key={portal}><input type="checkbox" name="portal" value={portal} /> {portal}</label>)}</div>
          </fieldset>
          <label className="grid gap-1">{t("Hospital ID for a hospital-only notice","अस्पताल-विशिष्ट घोषणा के लिए अस्पताल आईडी","रुग्णालयापुरत्या सूचनेसाठी रुग्णालय आयडी")}
            <input name="hospital" pattern="[a-fA-F0-9-]{36}" /></label>
          <div className="row">
            <label className="grid gap-1">{t("Start (device local time)","प्रारंभ (डिवाइस का स्थानीय समय)","सुरुवात (उपकरणाची स्थानिक वेळ)")}<input name="starts" type="datetime-local" required /></label>
            <label className="grid gap-1">{t("Expiry (device local time)","समाप्ति (डिवाइस का स्थानीय समय)","मुदत (उपकरणाची स्थानिक वेळ)")}<input name="ends" type="datetime-local" required /></label>
          </div>
          <button type="submit" className="primary">{t("Save draft","मसौदा सहेजें","मसुदा जतन करा")}</button>
        </fieldset>
      </form>
      <ul className="stack">{items.map(item => <li key={item.id} className="border-t border-slate-300 py-2">
        <p>{item.translations[language]}</p>
        <p>{item.withdrawn_at ? t("Withdrawn","वापस ली गई","मागे घेतली") : item.published_at ? t("Published","प्रकाशित","प्रकाशित") : t("Draft","मसौदा","मसुदा")}</p>
        <div className="row">
          <button type="button" className="secondary" disabled={busy} onClick={() => void run(async () => setPreview(await command({action:"preview",id:item.id})))}>{t("Preview","पूर्वावलोकन","पूर्वावलोकन")}</button>
          {!item.published_at && <button type="button" className="primary" disabled={busy}
            onClick={() => void run(async () => { await command({action:"publish",id:item.id}); await refresh(); })}>{t("Publish","प्रकाशित करें","प्रकाशित करा")}</button>}
          {item.published_at && !item.withdrawn_at && <button type="button" className="secondary" disabled={busy}
            onClick={() => void run(async () => { await command({action:"withdraw",id:item.id}); await refresh(); })}>{t("Withdraw","वापस लें","मागे घ्या")}</button>}
        </div>
      </li>)}</ul>
    </>}
    {preview && <aside className="border-s-4 border-teal-700 bg-teal-50 p-3 text-slate-950">
      <h3>{t("Announcement preview","घोषणा पूर्वावलोकन","सूचनेचे पूर्वावलोकन")}</h3>
      <p>{preview.translations[language]}</p>
      <p>{preview.hospital_id ?? t("Platform-wide","पूरे प्लेटफ़ॉर्म पर","संपूर्ण प्लॅटफॉर्मवर")} · {preview.portals.join(", ")}</p>
    </aside>}
  </section>;
}
