"use client";

import { useState } from "react";
import { notificationRequest } from "@ocaise/apps-shared/notification-ui";
import { useQueueLive } from "@ocaise/apps-shared/queue-live";
import { localize } from "./copy";
import { usePatient } from "./preferences";

type Visit = {
  id: string; token: number; doctor: string; hospital: string; state: string; arrivedAt: string | null;
  estimate: { position: number; earliest: string | null; latest: string | null } | null;
  arrivalBufferMinutes: number; asOf: string;
  destination: { latitude: number; longitude: number } | null;
};

export function SmartWaitingRoom() {
  const { prefs } = usePatient();
  const t = localize(prefs.locale);
  const [visits, setVisits] = useState<Visit[]>();
  const [stale, setStale] = useState(false);
  const [journeys, setJourneys] = useState<Record<string, string>>({});
  const [location, setLocation] = useState<Record<string,string>>({});
  const [buffers, setBuffers] = useState<Record<string,string>>({});
  useQueueLive<{ visits: Visit[] }>("/api/queue", (data) => { setVisits(data.visits); setStale(false); },
    () => setStale(true));
  function locate(visit: Visit) {
    const status = (message: string) => setLocation(current => ({ ...current, [visit.id]: message }));
    if (!navigator.geolocation || !visit.destination) {
      status(t("Location-based estimate unavailable. Enter travel duration.", "स्थान आधारित अनुमान उपलब्ध नहीं। यात्रा समय दर्ज करें।", "स्थानावर आधारित अंदाज उपलब्ध नाही. प्रवासाचा वेळ भरा."));
      return;
    }
    const destination = visit.destination;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const rad = (value: number) => value*Math.PI/180;
        const a = Math.sin(rad(destination.latitude-coords.latitude)/2)**2
          + Math.cos(rad(coords.latitude))*Math.cos(rad(destination.latitude))*Math.sin(rad(destination.longitude-coords.longitude)/2)**2;
        const km = 6371*2*Math.asin(Math.sqrt(Math.min(1,a)));
        const duration = Math.max(1,Math.ceil(km*1.5/20*60));
        if (coords.accuracy>1000 || duration>720) {
          status(t("Location is too uncertain. Enter travel duration.", "स्थान अनिश्चित है। यात्रा समय दर्ज करें।", "स्थान अनिश्चित आहे. प्रवासाचा वेळ भरा."));
          return;
        }
        setJourneys(current => ({ ...current, [visit.id]: String(duration) }));
        status(t("Approximate distance estimate. Adjust for your route and traffic.", "दूरी का अनुमान। रास्ते और ट्रैफिक के अनुसार बदलें।", "अंतराचा अंदाज. मार्ग आणि वाहतुकीनुसार बदला."));
      },
      () => status(t("Location permission unavailable. Enter travel duration.", "स्थान अनुमति उपलब्ध नहीं। यात्रा समय दर्ज करें।", "स्थान परवानगी उपलब्ध नाही. प्रवासाचा वेळ भरा.")),
      { timeout: 8000, maximumAge: 0 },
    );
  }
  const time = (value: string) => new Date(value).toLocaleString(prefs.locale);
  return <div className="stack">
    <h1>{t("Virtual Waiting Room", "वर्चुअल प्रतीक्षा कक्ष", "आभासी प्रतीक्षा कक्ष")}</h1>
    {stale && <p role="alert">{t("Connection interrupted. Estimates unavailable.", "कनेक्शन बाधित। अनुमान उपलब्ध नहीं।", "कनेक्शन खंडित. अंदाज उपलब्ध नाही.")}</p>}
    {!visits && !stale && <p role="status">{t("Checking tracking access…", "ट्रैकिंग अनुमति जाँच रहे हैं…", "ट्रॅकिंग परवानगी तपासत आहे…")}</p>}
    {visits?.length === 0 && <p>{t("No entitled visits are available.", "ट्रैकिंग की अनुमति वाली कोई भेंट उपलब्ध नहीं।", "ट्रॅकिंग परवानगीची भेट उपलब्ध नाही.")}</p>}
    {visits?.map(visit => {
      const estimate = stale ? null : visit.estimate;
      const minutes = Number(journeys[visit.id]);
      const buffer = Number(buffers[visit.id] ?? visit.arrivalBufferMinutes);
      const departure = estimate?.earliest && !visit.arrivedAt && minutes > 0 && minutes <= 720 && buffer >= 0 && buffer <= 120
        ? new Date(Date.parse(estimate.earliest) - (minutes + buffer)*60000) : null;
      return <article className="profile-summary stack" key={visit.id}>
        <h2>{visit.doctor} · {visit.hospital}</h2>
        <p>{t("Token", "टोकन", "टोकन")} {String(visit.token).padStart(3,"0")} · {visit.state}</p>
        <p>{t("Updated", "अपडेट", "अद्ययावत")} {time(visit.asOf)}</p>
        {estimate && <p>{t("Queue position", "कतार की स्थिति", "रांगेतील स्थान")} {estimate.position}</p>}
        <p>{estimate?.earliest && estimate.latest ? time(estimate.earliest)+" – "+time(estimate.latest) :
          t("Estimate unavailable", "अनुमान उपलब्ध नहीं", "अंदाज उपलब्ध नाही")}</p>
        {visit.arrivedAt ? <p>{t("Arrival verified", "उपस्थिति सत्यापित", "हजेरी पडताळली")}</p> :
          !stale && ["waiting","called"].includes(visit.state) && <div className="stack">
            <p>{t("Location is optional. You can enter travel time manually.", "स्थान वैकल्पिक है। यात्रा समय दर्ज करें।", "स्थान ऐच्छिक आहे. प्रवासाचा वेळ भरा.")}</p>
            <button type="button" onClick={() => locate(visit)}>{t("Share device location", "डिवाइस स्थान साझा करें", "डिव्हाइसचे स्थान शेअर करा")}</button>
            {location[visit.id] && <p role="status">{location[visit.id]}</p>}
            <label>{t("Journey minutes", "यात्रा मिनट", "प्रवास मिनिटे")} <input type="number" min="1" max="720"
              value={journeys[visit.id] ?? ""} onChange={event => setJourneys(current => ({ ...current, [visit.id]: event.target.value }))} /></label>
            <label>{t("Arrival buffer minutes", "आगमन के अतिरिक्त मिनट", "आगमनासाठी अतिरिक्त मिनिटे")} <input type="number" min="0" max="120"
              value={buffers[visit.id] ?? String(visit.arrivalBufferMinutes)} onChange={event => setBuffers(current => ({ ...current, [visit.id]: event.target.value }))} /></label>
            {departure && <button className="secondary" type="button" disabled={stale} onClick={async()=>{
              try {
                await notificationRequest({action:"travel",visitId:visit.id,journeyMinutes:Number(journeys[visit.id]),bufferMinutes:Number(buffers[visit.id]??visit.arrivalBufferMinutes)});
                setLocation(current=>({...current,[visit.id]:t("Travel reminder saved.","यात्रा अनुस्मारक सहेजा गया।","प्रवासाची आठवण जतन केली.")}));
              } catch {setLocation(current=>({...current,[visit.id]:t("Travel reminder unavailable.","यात्रा अनुस्मारक उपलब्ध नहीं है।","प्रवासाची आठवण उपलब्ध नाही.")}));}
            }}>{t("Save travel reminders","यात्रा अनुस्मारक सहेजें","प्रवासाची आठवण जतन करा")}</button>}
            {departure && <p>{departure.getTime() <= Date.now() ? t("Prepare to depart now or contact reception.", "अब निकलने की तैयारी करें या रिसेप्शन से संपर्क करें।", "आता निघण्याची तयारी करा किंवा स्वागत कक्षाशी संपर्क साधा.") :
              t("Recommended departure", "प्रस्थान की सिफारिश", "शिफारस केलेली निघण्याची वेळ")+" "+time(departure.toISOString())}</p>}
          </div>}
      </article>;
    })}
  </div>;
}
