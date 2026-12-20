"use client";

import { AuthLanguagePicker, useAuthLanguage } from "../../../shared/src/auth-localization";
import { MaintenanceNotices } from "../../../shared/src/maintenance-ui";

import { useState, type FormEvent } from "react";
import { useQueueLive } from "../../../shared/src/queue-live";

type Queue = { doctorName: string; cabin: string; delayMinutes: number; currentToken: number | null; upcomingTokens: number[]; breakState: "none" | "active" | "after_consultation"; calledToken: number | null; missedToken: number | null; recalledToken: number | null };

export default function DisplayHomePage() {
  const { language } = useAuthLanguage();
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  const [credentials, setCredentials] = useState<{ device: string; token: string }>();
  const [queue, setQueue] = useState<Queue>();
  const [stale, setStale] = useState(false);
  useQueueLive<Queue>(credentials ? "/api/station" : null,
    data => { setQueue(data); setStale(false); },
    () => setStale(true), credentials ? { "x-ocais-device": credentials.device, Authorization: "Bearer "+credentials.token } : undefined);
  function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setQueue(undefined); setStale(false);
    setCredentials({ device: String(data.get("device")).trim(), token: String(data.get("credential")).trim() });
  }
  const token = (value: number) => String(value).padStart(3,"0");
  return <main className="min-h-screen flex items-center justify-center p-6">
    <div className="w-full max-w-xl space-y-6">
      <h1 className="text-3xl font-bold">{t("Queue display", "कतार प्रदर्शन", "रांग प्रदर्शन")}</h1><AuthLanguagePicker /><MaintenanceNotices key={credentials?.device ?? "public"} station device={credentials?.device} credential={credentials?.token} />
      {!credentials ? <form className="grid gap-4" onSubmit={connect}>
        <label>{t("Station ID", "स्टेशन आईडी", "स्टेशन आयडी")}<input className="block w-full rounded border p-2" name="device" required maxLength={36} /></label>
        <label>{t("Station credential", "स्टेशन क्रेडेंशियल", "स्टेशन प्रमाणक")}<input className="block w-full rounded border p-2" name="credential" type="password" required maxLength={64} /></label>
        <button className="rounded border p-2" type="submit">{t("Connect display", "प्रदर्शन जोड़ें", "प्रदर्शन जोडा")}</button>
      </form> : <button className="rounded border p-2" onClick={() => {setCredentials(undefined); setQueue(undefined);}}>{t("Disconnect display", "प्रदर्शन अलग करें", "प्रदर्शन वेगळे करा")}</button>}
      {stale && <p role="alert">{t("Connection interrupted. Last known display only.", "कनेक्शन बाधित। केवल अंतिम उपलब्ध जानकारी।", "कनेक्शन खंडित. फक्त शेवटची उपलब्ध माहिती.")}</p>}
      {credentials && !queue && !stale && <p role="status">{t("Connecting authorized station…", "अधिकृत स्टेशन जुड़ रहा है…", "अधिकृत स्टेशन जोडत आहे…")}</p>}
      {queue && <section className="space-y-4" aria-label={t("Anonymous queue", "अनाम कतार", "अनामिक रांग")}>
        <h2 className="text-xl font-bold">{queue.doctorName} · {t("Cabin", "केबिन", "कक्ष")} {queue.cabin}</h2>
        {(queue.breakState === "active" || queue.breakState === "after_consultation") && <p role="status">{queue.breakState === "active"
          ? t("Doctor or hospital on a break", "डॉक्टर या अस्पताल विराम पर है", "डॉक्टर किंवा रुग्णालय विश्रांतीवर आहे")
          : t("Break after current consultation", "वर्तमान परामर्श के बाद विराम", "सध्याच्या तपासणीनंतर विश्रांती")}</p>}
        {queue.delayMinutes > 0 && <p>{t("Delay", "देरी", "विलंब")} · {queue.delayMinutes} {t("minutes", "मिनट", "मिनिटे")}</p>}
        <p>{t("Current token", "वर्तमान टोकन", "सध्याचे टोकन")}</p><p className="text-5xl font-bold">{queue.currentToken === null ? "—" : token(queue.currentToken)}</p>
        {queue.calledToken != null && <p role="status">{t("Called token", "बुलाया गया टोकन", "बोलावलेले टोकन")} {token(queue.calledToken)}</p>}
        {queue.missedToken != null && <p>{t("Missed token", "छूटा हुआ टोकन", "चुकलेले टोकन")} {token(queue.missedToken)}</p>}
        {queue.recalledToken != null && <p role="status">{t("Recalled token", "फिर बुलाया गया टोकन", "पुन्हा बोलावलेले टोकन")} {token(queue.recalledToken)}</p>}
        <h3 className="text-xl">{t("Upcoming tokens", "आगामी टोकन", "पुढील टोकन")}</h3>
        <ul className="flex flex-wrap gap-4">{queue.upcomingTokens.map((number, i) => <li key={i} className="text-2xl">{token(number)}</li>)}</ul>
      </section>}
    </div>
  </main>;
}
