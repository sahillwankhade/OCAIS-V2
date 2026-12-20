"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useAuthLanguage } from "./auth-localization";
import { reportLabel, reportRows, reportTimestamp, type ReportData, type ReportLanguage } from "./report-copy";

type Option = {id: string; name: string};
type Report = ReportData & { options?: { hospitals?: Option[]; doctors?: Option[]; departments?: Option[] } };
const periods = ["today", "daily", "weekly", "monthly", "yearly", "custom"] as const;
const periodNames = [
  ["Today", "आज", "आज"], ["Daily", "दैनिक", "दैनिक"], ["Weekly", "साप्ताहिक", "साप्ताहिक"],
  ["Monthly", "मासिक", "मासिक"], ["Yearly", "वार्षिक", "वार्षिक"], ["Custom range", "कस्टम अवधि", "निवडक कालावधी"],
];

async function request(input: object) {
  const response = await fetch("/api/reports", {
    method: "POST", cache: "no-store", headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error("Unavailable");
  return response;
}

export function ReportingDashboard({ platform = false, finance = true }: { platform?: boolean; finance?: boolean }) {
  const { language, ready } = useAuthLanguage();
  const label = (key: string) => reportLabel(key, language);
  const t = (en: string, hi: string, mr: string) => ({en, hi, mr})[language];
  const [kind, setKind] = useState(platform ? "finance" : "operations");
  const [period, setPeriod] = useState(platform ? "monthly" : "today");
  const [hospital, setHospital] = useState("");
  const [report, setReport] = useState<Report>();
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(false);
  const lastFilters = useRef<object>(null);
  const exportIdentity = useRef<{ request: string; fingerprint: string }>(null);
  const actionInProgress = useRef(false);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  async function read(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (actionInProgress.current || !navigator.onLine) return;
    const form = new FormData(event.currentTarget);
    const filters = { kind, period, ...Object.fromEntries(
      ["hospital", "doctor", "department", "anchor", "start", "end"].flatMap(key => form.get(key) ? [[key, form.get(key)]] : [])
    ) };
    actionInProgress.current = true;
    setBusy(true);
    setError(false);
    try {
      const result = await request({ action: "read", ...filters });
      setReport(await result.json() as Report);
      lastFilters.current = filters;
      exportIdentity.current = null;
      setDirty(false);
    } catch {
      setError(true);
      setReport(undefined);
      lastFilters.current = null;
    } finally {
      setBusy(false);
      actionInProgress.current = false;
    }
  }

  async function exportReport(format: "pdf" | "xlsx" | "csv") {
    const filters = lastFilters.current;
    if (!filters || dirty || actionInProgress.current || !navigator.onLine) return;
    actionInProgress.current = true;
    setBusy(true);
    setError(false);
    const fingerprint = JSON.stringify({ filters, format, language });
    if (exportIdentity.current?.fingerprint !== fingerprint) exportIdentity.current = { fingerprint, request: crypto.randomUUID() };
    try {
      const created = await request({ action: "request", filters, format, language, request: exportIdentity.current.request });
      const { id } = await created.json() as { id: string };
      await request({ action: "generate", id });
      const download = await request({ action: "download", id });
      const url = URL.createObjectURL(await download.blob());
      const a = document.createElement("a");
      a.download = "ocais-report." + format;
      a.href = url;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
      actionInProgress.current = false;
    }
  }

  return <section className="panel stack" aria-label={t("Reports and analytics", "रिपोर्ट और विश्लेषण", "अहवाल आणि विश्लेषण")}>
    <h2>{t("Reports and analytics", "रिपोर्ट और विश्लेषण", "अहवाल आणि विश्लेषण")}</h2>
    <form onSubmit={read} onChange={() => setDirty(true)} className="stack">
      <fieldset disabled={busy || !ready} className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1">{t("Report", "रिपोर्ट", "अहवाल")}
          <select aria-label={t("Report", "रिपोर्ट", "अहवाल")} value={kind} onChange={event => {
            setKind(event.target.value);
            setPeriod(platform && event.target.value === "finance" ? "monthly" : "today");
          }}>
            {["operations", ...(finance ? ["finance"] : []), ...(platform ? ["notifications", "onboarding"] : [])].map(value =>
              <option key={value} value={value}>{label(value)}</option>)}
          </select>
        </label>
        <label className="grid gap-1">{t("Period", "अवधि", "कालावधी")}
          <select aria-label={t("Period", "अवधि", "कालावधी")} value={period} onChange={event => setPeriod(event.target.value)}>
            {periods.map((value, i) => <option value={value} key={value}>{t(...periodNames[i] as [string,string,string])}</option>)}
          </select>
        </label>
        {period === "custom" ? <>
          <label className="grid gap-1">{label("start")}<input type="date" name="start" required /></label>
          <label className="grid gap-1">{t("Last included date", "अंतिम शामिल दिनांक", "शेवटची समाविष्ट तारीख")}<input type="date" name="end" required /></label>
        </> : period !== "today" && <label className="grid gap-1">{t("Date in period", "अवधि की तारीख", "कालावधीतील तारीख")}<input type="date" name="anchor" /></label>}
        {platform && !!report?.options?.hospitals?.length && <label className="grid gap-1">
          {t("Hospital", "अस्पताल", "रुग्णालय")}
          <select name="hospital" value={hospital} onChange={event => setHospital(event.target.value)}>
            <option value="">{t("All authorized hospitals", "सभी अधिकृत अस्पताल", "सर्व अधिकृत रुग्णालये")}</option>
            {report.options.hospitals.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
          </select>
        </label>}
        {kind === "operations" && (!platform || report?.scope.hospital === hospital) && (["departments", "doctors"] as const).map(key =>
          !!report?.options?.[key]?.length && <label key={key} className="grid gap-1">
            {key === "doctors" ? t("Doctor", "डॉक्टर", "डॉक्टर") : t("Department", "विभाग", "विभाग")}
            <select name={key === "doctors" ? "doctor" : "department"} defaultValue={key === "doctors" ? report.scope.doctor ?? "" : report.scope.department ?? ""}>
              <option value="">{t("All authorized", "सभी अधिकृत", "सर्व अधिकृत")}</option>
              {report.options[key].map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
            </select>
          </label>)}
        <button type="submit" className="primary" disabled={offline}>{t("Load report", "रिपोर्ट देखें", "अहवाल पहा")}</button>
      </fieldset>
    </form>
    <div aria-live="polite">
      {busy && <p>{t("Checking reporting authority…", "रिपोर्ट की अनुमति जाँची जा रही है…", "अहवालाची परवानगी तपासत आहे…")}</p>}
      {offline && <p>{t("Offline. The last report may be out of date.", "ऑफ़लाइन। पिछली रिपोर्ट पुरानी हो सकती है।", "ऑफलाइन. शेवटचा अहवाल जुना असू शकतो.")}</p>}
      {dirty && report && <p>{t("Load the report to apply the new filters.", "नए फ़िल्टर लागू करने के लिए रिपोर्ट लोड करें।", "नवीन फिल्टर लागू करण्यासाठी अहवाल पहा.")}</p>}
    </div>
    {error && <p role="alert">{t("Report or export unavailable. Check your access and filters, then try again.", "रिपोर्ट या निर्यात उपलब्ध नहीं है। अनुमति और फ़िल्टर जाँचकर फिर प्रयास करें।", "अहवाल किंवा निर्यात उपलब्ध नाही. परवानगी व फिल्टर तपासून पुन्हा प्रयत्न करा.")}</p>}
    {report && <ReportResults report={report} language={language} />}
    {report && <div className="row" aria-label={t("Export report", "रिपोर्ट निर्यात", "अहवाल निर्यात")}>
      {(["pdf","xlsx","csv"] as const).map(format => <button type="button" className="secondary" key={format}
        disabled={busy || offline || dirty} onClick={() => void exportReport(format)}>{t("Export", "निर्यात", "निर्यात")} {format.toUpperCase()}</button>)}
    </div>}
  </section>;
}

function ReportResults({ report, language }: { report: Report; language: ReportLanguage }) {
  const t = (en: string, hi: string, mr: string) => ({en, hi, mr})[language];
  const label = (key: string) => reportLabel(key, language);
  const rows = reportRows(report, language, report.asOf).slice(8);
  const rush = report.data.rush as Record<string, { bucket: number; count: number }[]> | null | undefined;
  const metrics = report.data.totals as Record<string, number> | null | undefined;
  const headline = Object.entries(metrics ?? report.data).filter(([key, value]) => typeof value === "number" &&
    ["confirmed","active","completed","visitsWithOwnActivity","capturedUpiPaise","capturedCashPaise","logical","escalated"].includes(key));
  return <div className="stack">
    <header className="border-y border-slate-300 py-3">
      <h3 className="font-semibold">{label(report.scope.kind)}</h3>
      <p>{report.start} – {report.endExclusive} · {label("endExclusive")} · {report.zone}</p>
      <p>{label("asOf")} {reportTimestamp(report.asOf, language, report.zone)} · {report.definition}</p>
    </header>
    {report.data.suppression === "policy_required" && metrics === null && <p role="status">{label("policy_required")}</p>}
    {headline.length > 0 && <dl className="grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3">
      {headline.map(([key,value]) => <div className="border-s-4 border-teal-700 bg-slate-50 p-3" key={key}>
        <dt>{label(key)}</dt><dd className="text-xl font-semibold tabular-nums">{key.endsWith("Paise")
          ? new Intl.NumberFormat(language + "-IN",{ style: "currency", currency: "INR" }).format(Number(value)/100)
          : new Intl.NumberFormat(language + "-IN").format(Number(value))}</dd>
      </div>)}
    </dl>}
    {metrics?.confirmed === 0 && <p>{t("No confirmed visits in this period.", "इस अवधि में कोई पुष्ट मुलाकात नहीं।", "या कालावधीत निश्चित भेटी नाहीत.")}</p>}
    {Object.entries(rush ?? {}).map(([key, bins]) => <figure key={key} className="stack">
      <figcaption className="font-semibold">{label(key)} · {report.scope.hospital ? report.zone : t("Each hospital’s local time", "हर अस्पताल का स्थानीय समय", "प्रत्येक रुग्णालयाची स्थानिक वेळ")}</figcaption>
      <ul className="grid gap-1">
        {bins.map(({bucket,count}) => {
          const name = key === "bookingWeekday"
            ? new Intl.DateTimeFormat(language + "-IN",{ weekday:"long", timeZone:"UTC" }).format(Date.UTC(2024,0,bucket))
            : new Intl.DateTimeFormat(language + "-IN",{ hour:"numeric", hour12:true, timeZone:"UTC" }).format(Date.UTC(2024,0,1,bucket));
          return <li key={bucket} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-2">
            <span>{name}</span><meter aria-label={name} className="w-full accent-teal-700" min={0} max={Math.max(...bins.map(bin => bin.count))} value={count} />
            <span className="text-end tabular-nums">{count}</span>
          </li>;
        })}
      </ul>
    </figure>)}
    <details>
      <summary>{t("All metrics and data coverage", "सभी मापदंड और आँकड़ों की उपलब्धता", "सर्व मोजमाप आणि आकडेवारीची उपलब्धता")}</summary>
      <div className="overflow-x-auto"><table className="w-full text-start">
        <thead><tr><th scope="col">{t("Group", "समूह", "गट")}</th><th scope="col">{t("Metric", "मापदंड", "मोजमाप")}</th><th scope="col">{t("Value", "मूल्य", "मूल्य")}</th></tr></thead>
        <tbody>{rows.map((row,index) => <tr key={index} className="border-t border-slate-200">
          {row.map((cell,i) => <td key={i} className="px-2 py-1">{cell}</td>)}
        </tr>)}</tbody>
      </table></div>
    </details>
  </div>;
}
