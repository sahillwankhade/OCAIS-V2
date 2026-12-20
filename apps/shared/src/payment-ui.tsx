"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthLanguage } from "./auth-localization";
import { paymentCopy, paymentLabel, receiptLines, type Receipt } from "./payment-copy";
import styles from "./payment-ui.module.css";

type Payment = { id:string; state:string; amountPaise:number; method?:string; orderRef?:string; receipt?:Receipt; qr?:string };

async function sendPayment(action:string, input:object) {
  if (!navigator.onLine) throw new Error("offline");
  const result=await fetch("/api/payments",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","X-OCAIS-Request":"1"},
    body:JSON.stringify({action,...input}),signal:AbortSignal.timeout(15000)});
  if (!result.ok) throw new Error(String(result.status));
  return result;
}

export async function paymentRequest<T>(action:string, input:object={}) {
  return (await sendPayment(action,input)).json() as Promise<T>;
}

function ReceiptView({ receipt, intentId }: {receipt:Receipt;intentId:string}) {
  const {language}=useAuthLanguage();
  const t=paymentCopy(language);
  const [error,setError]=useState(false);
  async function download() {
    try {
      const response=await sendPayment("receipt_pdf",{intentId,language});
      const url=URL.createObjectURL(await response.blob());
      const link=document.createElement("a");
      link.href=url;
      link.download="ocais-receipt-"+receipt.reference+".pdf";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      setError(false);
    } catch {setError(true);}
  }
  async function print() {
    try {
      const original=await paymentRequest<Receipt>("receipt",{intentId});
      const frame=document.createElement("iframe");
      frame.title=t("receipt");
      frame.setAttribute("aria-hidden","true");
      frame.style.cssText="position:fixed;width:0;height:0;border:0";
      document.body.append(frame);
      const page=frame.contentDocument;
      const view=frame.contentWindow;
      if (!page || !view) {frame.remove();throw new Error("print");}
      page.documentElement.lang=language;
      page.title=t("receipt");
      for (const line of receiptLines(original,language)) {
        const row=page.createElement("p");
        row.textContent=line;
        page.body.append(row);
      }
      view.addEventListener("afterprint",()=>frame.remove(),{once:true});
      try {view.print();} finally {setTimeout(()=>frame.remove(),60000);}
      setError(false);
    } catch {setError(true);}
  }
  return <section className="stack" aria-label={t("receipt")}>
    <h3>{t("receipt")}</h3>
    <ul className={styles.receipt}>{receiptLines(receipt,language).map(line=><li key={line}>{line}</li>)}</ul>
    <div className="row">
      <button className="secondary" type="button" onClick={()=>void download()}>{t("download")}</button>
      <button className="secondary" type="button" onClick={()=>void print()}>{t("print")}</button>
    </div>
    {error && <p role="alert">{t("receiptError")}</p>}
  </section>;
}

export function PaymentCheckout({ reservationId, visitId, cash=false, onConfirmed }: {
  reservationId?:string;visitId?:string;cash?:boolean;onConfirmed?:()=>void;
}) {
  const {language,ready}=useAuthLanguage();
  const t=paymentCopy(language);
  const [payment,setPayment]=useState<Payment>();
  const [error,setError]=useState<"recover"|"reconnect"|"statusError"|"reconcile_state">();
  const [busy,setBusy]=useState(false);
  const [received,setReceived]=useState(false);
  const guard=useRef(false);
  const revision=useRef(0);
  const load=useCallback(async(showError=false)=>{
    if (!navigator.onLine || guard.current) return;
    const current=++revision.current;
    try {
      const result=await paymentRequest<Payment>("status",{reservationId,visitId});
      if (revision.current===current) {setPayment(result);setError(undefined);}
    } catch {
      if (showError && revision.current===current) setError("statusError");
    }
  },[reservationId,visitId]);
  useEffect(()=>{
    const reconnect=()=>void load();
    reconnect();
    window.addEventListener("online",reconnect);
    return()=>{revision.current++;window.removeEventListener("online",reconnect);};
  },[load]);
  async function command(action:string,input:object={}) {
    if (guard.current) return;
    if (!navigator.onLine) {setError("reconnect");return;}
    guard.current=true;revision.current++;setBusy(true);setError(undefined);
    try {
      const result=await paymentRequest<Payment>(action,input);
      if (result.id) setPayment(result);
      else setError("reconcile_state");
      if (result.state==="confirmed") onConfirmed?.();
    } catch {setError("recover");}
    finally {guard.current=false;setBusy(false);}
  }
  function start(method:string) {
    void command("start",{reservationId,visitId,consent:true,method});
  }
  return <section className="panel stack" aria-label={t("checkout")} aria-busy={busy}>
    <h2>{t("fee")}</h2>
    <p>{t("simulation")}</p>
    {error&&<p role="alert">{t(error)}</p>}
    {(!payment || ["failed","no_debit"].includes(payment.state)) && <div className="row">
      <button className="primary" disabled={!ready||busy} type="button" onClick={()=>start("upi")}>{t("upi")}</button>
      <button className="secondary" disabled={!ready||busy} type="button" onClick={()=>start("qr")}>{t("qr")}</button>
      <button className="secondary" disabled={!ready||busy} type="button" onClick={()=>start("link")}>{t("link")}</button>
      {cash&&<button className="secondary" disabled={!ready||busy} type="button" onClick={()=>start("cash")}>{t("cash")}</button>}
    </div>}
    {payment&&<>
      <p role="status">{paymentLabel(language,payment.state)}</p>
      {payment.orderRef&&<p className={styles.reference}>{payment.orderRef}</p>}
      {payment.qr&&payment.state==="pending"&&<img src={payment.qr} alt={t("qrAlt")} width={200} height={200}/>}
      {payment.method!=="cash"&&["pending","uncertain"].includes(payment.state)&&<div className="row">
        <button className="primary" type="button" disabled={!ready||busy} onClick={()=>void command("simulate_capture",{intentId:payment.id})}>{t("simulateCapture")}</button>
        <button className="secondary" type="button" disabled={!ready||busy} onClick={()=>void command("simulate_no_debit",{intentId:payment.id})}>{t("simulateNoDebit")}</button>
      </div>}
      {cash&&payment.method==="cash"&&payment.state==="pending"&&<>
        <label><input type="checkbox" checked={received} onChange={e=>setReceived(e.target.checked)}/> {t("exactCash")}</label>
        <button className="primary" type="button" disabled={!received||busy} onClick={()=>void command("cash_confirm",{intentId:payment.id,cashReceived:true})}>{t("confirmCash")}</button>
      </>}
      {payment.receipt&&<ReceiptView receipt={payment.receipt} intentId={payment.id}/>}
      {reservationId&&payment.state==="confirmed"&&<button className="primary" type="button" onClick={onConfirmed}>{t("visit")}</button>}
    </>}
    {(payment || error)&&<button className="secondary" type="button" disabled={!ready||busy} onClick={()=>void load(true)}>{t("refreshPayment")}</button>}
  </section>;
}

export function PaymentHistory() {
  const {language,ready}=useAuthLanguage();
  const t=paymentCopy(language);
  const [records,setRecords]=useState<Payment[]>();
  const [error,setError]=useState(false);
  const [balance,setBalance]=useState<number>();
  const [busy,setBusy]=useState(false);
  async function read(){
    setBusy(true);
    try {
      const result=await paymentRequest<{payments:Payment[];hospitalBalancePaise?:number}>("read");
      setRecords(result.payments);setBalance(result.hospitalBalancePaise);setError(false);
    } catch {setError(true);}
    finally {setBusy(false);}
  }
  return <section className="stack" aria-label={t("history")} aria-busy={busy}>
    <h2>{t("history")}</h2>
    <button className="secondary" disabled={!ready||busy} type="button" onClick={()=>void read()}>{t("loadHistory")}</button>
    {error&&<p role="alert">{t("historyError")}</p>}
    {balance!=null&&<p>{t("outstanding")} · {money(balance,language)}</p>}
    {records?.length===0&&<p>{t("empty")}</p>}
    {records?.map(payment=><article key={payment.id} className="panel stack">
      <p>{money(payment.amountPaise,language)} · {paymentLabel(language,payment.state)}</p>
      {payment.receipt&&<ReceiptView receipt={payment.receipt} intentId={payment.id}/>}
    </article>)}
  </section>;
}

export function money(paise:number,language:string) {
  return new Intl.NumberFormat(language+"-IN",{style:"currency",currency:"INR"}).format(paise/100);
}
