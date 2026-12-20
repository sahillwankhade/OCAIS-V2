"use client";

import { useCallback,useEffect,useRef,useState } from "react";
import { useAuthLanguage } from "./auth-localization";

const messages:Record<string,[string,string,string]>={
  security_factor:["Your authenticator settings changed. Review sign-in security.","प्रमाणक सेटिंग बदली। साइन इन सुरक्षा देखें।","प्रमाणक सेटिंग बदलली. साइन इन सुरक्षा तपासा."],
  booking_confirmed:["Your appointment is confirmed. View your assigned token.","आपकी भेंट की पुष्टि हुई। अपना टोकन देखें।","तुमची भेट निश्चित झाली. तुमचे टोकन पाहा."],
  payment_verified:["Payment verified. Your receipt is available.","भुगतान सत्यापित है। रसीद उपलब्ध है।","व्यवहार पडताळला. पावती उपलब्ध आहे."],
  cancelled:["Visit cancelled.","भेंट रद्द हुई।","भेट रद्द झाली."],
  payment_review:["Payment requires review. Check your payment status.","भुगतान की समीक्षा आवश्यक है। स्थिति देखें।","व्यवहाराची तपासणी आवश्यक आहे. स्थिती पाहा."],
  refund_status:["Refund status updated. Check your payment history.","राशि वापसी की स्थिति बदली है। भुगतान इतिहास देखें।","परताव्याची स्थिती बदलली. व्यवहारांचा इतिहास पाहा."],
  disruption:["Hospital operations are disrupted. Contact reception for assistance.","अस्पताल में बाधा है। सहायता के लिए रिसेप्शन से संपर्क करें।","रुग्णालयात व्यत्यय आहे. मदतीसाठी स्वागत कक्षाशी संपर्क साधा."],
  absence:["Doctor unavailable. Contact reception.","डॉक्टर उपलब्ध नहीं हैं। रिसेप्शन से संपर्क करें।","डॉक्टर उपलब्ध नाहीत. स्वागत कक्षाशी संपर्क साधा."],
  five_ahead:["Five eligible patients are ahead of you.","आपसे पहले पाँच पात्र रोगी हैं।","तुमच्या आधी पाच पात्र रुग्ण आहेत."],
  three_ahead:["Three eligible patients are ahead of you.","आपसे पहले तीन पात्र रोगी हैं।","तुमच्या आधी तीन पात्र रुग्ण आहेत."],
  next:["You are next eligible. Be ready.","आप अगली पात्र भेंट हैं। तैयार रहें।","तुमची पुढील पात्र भेट आहे. तयार रहा."],
  called:["Your token was called. Check the current queue.","आपका टोकन बुलाया गया। कतार देखें।","तुमचे टोकन पुकारले. रांग पाहा."],
  missed:["Your call was missed. Contact reception.","आपका कॉल छूट गया। रिसेप्शन से संपर्क करें।","तुमची हाक चुकली. स्वागत कक्षाशी संपर्क साधा."],
  recall:["Your visit has returned to the queue.","आपकी भेंट कतार में लौट आई है।","तुमची भेट रांगेत परत आली आहे."],
  delay:["Estimated waiting time increased. Check current guidance.","प्रतीक्षा का अनुमान बढ़ा है। वर्तमान मार्गदर्शन देखें।","प्रतीक्षेचा अंदाज वाढला. सध्याचे मार्गदर्शन पाहा."],
  prepare:["Prepare for your journey. Check the latest estimate.","यात्रा की तैयारी करें। नया अनुमान देखें।","प्रवासाची तयारी करा. नवीन अंदाज पाहा."],
  depart:["Suggested departure time. Check current guidance.","सुझाया गया प्रस्थान समय। नया मार्गदर्शन देखें।","सुचवलेली निघण्याची वेळ. सध्याचे मार्गदर्शन पाहा."],
  followup_before:["Follow-up suggested tomorrow. No appointment is reserved.","कल फॉलो-अप सुझाया गया है। कोई भेंट आरक्षित नहीं है।","उद्या पुनर्भेट सुचवली आहे. भेट राखीव नाही."],
  followup_today:["Follow-up suggested today. Check availability.","आज फॉलो-अप सुझाया गया है। उपलब्धता देखें।","आज पुनर्भेट सुचवली आहे. उपलब्धता पाहा."],
};
type Inbox={items:Array<{id:string;category:string;read:boolean;createdAt:string}>;unread:number;preferences:{language:string;routine:boolean;push:boolean}};
type Overview={counts:Array<{channel:string;state:string;count:number}>;essentialFailures:number;syntheticCostPaise:number|null;paidBookingCostPaise:number|null;paidBookingsWithMessages:number|null};
export async function notificationRequest<T>(input:object):Promise<T> {
  if (!navigator.onLine) throw new Error("offline");
  const response=await fetch("/api/notifications",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","X-OCAIS-Request":"1"},body:JSON.stringify(input),signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error(String(response.status));
  return response.json() as Promise<T>;
}
export function NotificationInbox() {
  const {language,ready}=useAuthLanguage();
  const t=(en:string,hi:string,mr:string)=>({en,hi,mr})[language];
  const [data,setData]=useState<Inbox>();
  const [stale,setStale]=useState(false);
  const [busy,setBusy]=useState(false);
  const [permission,setPermission]=useState<string>("default");
  const version=useRef(0);
  const mutating=useRef(false);
  const load=useCallback(async()=>{
    if(mutating.current) return;
    const request=++version.current;
    try {
      const snapshot=await notificationRequest<Inbox>({action:"read"});
      if(request===version.current){setData(snapshot);setStale(false);}
    } catch {if(request===version.current)setStale(true);}
  },[]);
  useEffect(()=>{
    void load();
    setPermission(typeof Notification==="undefined"?"unavailable":Notification.permission);
    const interval=setInterval(()=>void load(),10000);
    const offline=()=>{version.current++;setStale(true);};
    window.addEventListener("online",load);window.addEventListener("offline",offline);
    return()=>{version.current++;clearInterval(interval);window.removeEventListener("online",load);window.removeEventListener("offline",offline);};
  },[load]);
  async function command(action:string,input:object={}) {
    if (mutating.current || stale || !navigator.onLine) return;
    mutating.current=true;
    version.current++;
    setBusy(true);
    try {const snapshot=await notificationRequest<Inbox>({action,...input});setData(snapshot);setStale(!navigator.onLine);}
    catch {setStale(true);}
    finally {mutating.current=false;setBusy(false);}
  }
  return <section className="stack" aria-label={t("Notifications","सूचनाएँ","सूचना")}>
    <h1>{t("Notifications","सूचनाएँ","सूचना")}</h1>
    <div className="row">
      <p role="status">{data?data.unread+" "+t("unread","अपठित","न वाचलेल्या"):t("Checking notifications…","सूचनाएँ जाँची जा रही हैं…","सूचना तपासत आहे…")}</p>
      <button className="secondary" type="button" disabled={!ready||busy} onClick={()=>void load()}>{t("Refresh","फिर देखें","पुन्हा पाहा")}</button>
      <button className="secondary" type="button" disabled={!ready||busy||stale||!data?.unread} onClick={()=>void command("mark_all")}>{t("Mark all read","सभी पढ़े हुए करें","सर्व वाचले म्हणून चिन्हांकित करा")}</button>
    </div>
    {stale&&<p role="alert">{t("Connection interrupted. Notifications may be out of date.","कनेक्शन बाधित है। सूचनाएँ पुरानी हो सकती हैं।","जोडणी तुटली. सूचना जुन्या असू शकतात.")}</p>}
    {data?.items.length===0&&<p>{t("No notifications.","कोई सूचना नहीं।","सूचना नाहीत.")}</p>}
    {data?.items.map(item=><article className="panel stack" key={item.id}>
      <p>{messages[item.category]?.[language==="hi"?1:language==="mr"?2:0]}</p>
      <small>{new Date(item.createdAt).toLocaleString(language+"-IN",{hour12:true})}</small>
      <div className="row">
        <a href={["booking_confirmed","cancelled","payment_verified","payment_review","refund_status"].includes(item.category)?"#appointments":item.category.startsWith("followup")?"#find":item.category==="security_factor"?"#profile":"#live"}>{t("View details","विवरण देखें","तपशील पाहा")}</a>
        {!item.read&&<button className="secondary" disabled={busy||stale} type="button" onClick={()=>void command("mark",{id:item.id})}>{t("Mark read","पढ़ा हुआ करें","वाचले म्हणून चिन्हांकित करा")}</button>}
      </div>
    </article>)}
    {data&&<section className="panel stack">
      <h2>{t("Communication preferences","संचार प्राथमिकताएँ","संवाद प्राधान्ये")}</h2>
      <label><input type="checkbox" checked={data.preferences.routine} disabled={busy||stale} onChange={e=>void command("preferences",{language,routine:e.target.checked,push:data.preferences.push})}/> {t("Routine updates","सामान्य अपडेट","नियमित सूचना")}</label>
      <button type="button" className="secondary" disabled={!ready||busy||stale||permission==="unavailable"||permission==="denied"}
        onClick={async()=>{
          if (typeof Notification==="undefined") return;
          const result=await Notification.requestPermission();
          setPermission(result);
          if (result==="granted") await command("preferences",{language,routine:data.preferences.routine,push:true});
        }}>{t("Allow browser notifications","ब्राउज़र सूचनाओं की अनुमति दें","ब्राउझर सूचनांना परवानगी द्या")}</button>
      {data.preferences.push&&<button className="secondary" disabled={busy||stale} type="button"
        onClick={()=>void command("preferences",{language,routine:data.preferences.routine,push:false})}>{t("Disable browser delivery","ब्राउज़र वितरण बंद करें","ब्राउझर वितरण बंद करा")}</button>}
      <p>{permission==="granted"?t("Browser permission granted.","ब्राउज़र अनुमति मिली।","ब्राउझर परवानगी मिळाली."):permission==="denied"?t("Browser permission denied.","ब्राउज़र अनुमति नहीं मिली।","ब्राउझर परवानगी नाकारली."):t("Browser permission not granted.","ब्राउज़र अनुमति नहीं मिली है।","ब्राउझर परवानगी मिळालेली नाही.")}</p>
      <p>{t("External delivery is unavailable during local verification. Essential notices remain in the inbox.","स्थानीय परीक्षण में बाहरी संदेश उपलब्ध नहीं हैं। आवश्यक सूचनाएँ इनबॉक्स में रहेंगी।","स्थानिक चाचणीत बाह्य संदेश उपलब्ध नाहीत. आवश्यक सूचना इनबॉक्समध्ये राहतात.")}</p>
    </section>}
  </section>;
}
export function NotificationOverview() {
  const {language,ready}=useAuthLanguage();
  const t=(en:string,hi:string,mr:string)=>({en,hi,mr})[language];
  const [data,setData]=useState<Overview>();
  const [error,setError]=useState(false);
  return <section className="stack" aria-label={t("Notification delivery","सूचना वितरण","सूचना वितरण")}>
    <h2>{t("Notification delivery","सूचना वितरण","सूचना वितरण")}</h2>
    <button className="secondary" disabled={!ready} type="button" onClick={async()=>{try{setData(await notificationRequest<Overview>({action:"read"}));setError(false);}catch{setError(true);}}}>{t("Load delivery status","वितरण स्थिति देखें","वितरण स्थिती पाहा")}</button>
    {error&&<p role="alert">{t("Delivery status unavailable.","वितरण स्थिति उपलब्ध नहीं है।","वितरण स्थिती उपलब्ध नाही.")}</p>}
    {data&&<>
      <p>{t("Essential failures","आवश्यक संदेश विफल","आवश्यक संदेश अयशस्वी")}: {data.essentialFailures}</p>
      {data.syntheticCostPaise!=null&&<p>{t("Synthetic expense","परीक्षण खर्च","चाचणी खर्च")}: ₹{(data.syntheticCostPaise/100).toFixed(2)}</p>}
      {data.paidBookingCostPaise!=null&&<p>{t("Paid booking messaging expense (synthetic)","सशुल्क बुकिंग संदेश खर्च (परीक्षण)","सशुल्क भेट संदेश खर्च (चाचणी)")}: ₹{(data.paidBookingCostPaise/100).toFixed(2)}
        {data.paidBookingsWithMessages ? " · "+t("Per booking","प्रति बुकिंग","प्रति भेट")+" ₹"+(data.paidBookingCostPaise/data.paidBookingsWithMessages/100).toFixed(2) : ""}</p>}

      <div style={{overflowX:"auto"}}><table><thead><tr><th>{t("Channel","माध्यम","माध्यम")}</th><th>{t("Status","स्थिति","स्थिती")}</th><th>{t("Count","संख्या","संख्या")}</th></tr></thead>
        <tbody>{data.counts.map(row=><tr key={row.channel+row.state}><td>{channelLabel(row.channel,language)}</td><td>{stateLabel(row.state,language)}</td><td>{row.count}</td></tr>)}</tbody></table></div>
    </>}
  </section>;
}

const channelNames:Record<string,[string,string,string]> = {
  in_app:["In-app","ऐप में","अॅपमध्ये"],push:["Web Push","वेब पुश","वेब पुश"],whatsapp:["WhatsApp","WhatsApp","WhatsApp"],sms:["SMS","SMS","SMS"]
};
const stateNames:Record<string,[string,string,string]> = {
  pending:["Pending","लंबित","प्रलंबित"],claimed:["Claimed","प्रक्रिया में","प्रक्रियेत"],
  accepted:["Accepted","स्वीकार किया","स्वीकृत"],delivered:["Delivered","वितरित","वितरित"],
  failed:["Failed","विफल","अयशस्वी"],unknown:["Outcome unknown","परिणाम अज्ञात","निकाल अज्ञात"],
  expired:["Expired","समाप्त","मुदत संपली"],suppressed:["Suppressed","रोका गया","रोखलेले"]
};
function channelLabel(value:string,language:string){return channelNames[value]?.[language==="hi"?1:language==="mr"?2:0]??value;}
function stateLabel(value:string,language:string){return stateNames[value]?.[language==="hi"?1:language==="mr"?2:0]??value;}
