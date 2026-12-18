"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthLanguage } from "./auth-localization";

type Receipt = { reference: string; issuer: string; service: string; hospital: string; localTime: string;
  token:number; method:string; amountPaise:number; currency:string; taxTreatment:string; environment:string; collector?:string };
type Payment = { id:string; state:string; amountPaise:number; method?:string; orderRef?:string; receipt?:Receipt; qr?:string };

async function paymentRequest<T>(action:string, input:object={}) {
  if (!navigator.onLine) throw new Error("offline");
  const result=await fetch("/api/payments",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json","X-OCAIS-Request":"1"},
    body:JSON.stringify({action,...input}),signal:AbortSignal.timeout(15000)});
  if (!result.ok) throw new Error(String(result.status));
  return result.json() as Promise<T>;
}

function receiptLines(r:Receipt) {
  return [r.issuer+" - "+r.service,"Reference: "+r.reference,"Hospital: "+r.hospital,"Local time: "+r.localTime,
    "Token: "+String(r.token).padStart(3,"0"),"Method: "+r.method,"Amount: INR "+(r.amountPaise/100).toFixed(2),
    r.taxTreatment,"Environment: "+r.environment,...(r.collector?["Collector: "+r.collector]:[])];
}

function ReceiptView({ receipt, intentId }: {receipt:Receipt;intentId:string}) {
  const [status,setStatus]=useState("");
  async function download() {
    try {
      const r=await paymentRequest<Receipt>("receipt",{intentId});
      const lines=receiptLines(r);
      if (lines.some(line=>/[^\x20-\x7e]/u.test(line))) {
        setStatus("Use Print / Save as PDF to retain the original Unicode receipt text.");return;
      }
      const stream=lines.map((line,i)=> (i?"0 -22 Td ":"")+ "(" +line.replace(/[\\()]/gu,"\\$&")+") Tj").join("\n");
      const content="BT /F1 12 Tf 48 790 Td\n"+stream+"\nET\n";
      const objects=["<< /Type /Catalog /Pages 2 0 R >>","<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>","<< /Length "+content.length+" >>\nstream\n"+content+"endstream"];
      let pdf="%PDF-1.4\n";const offsets=[0];
      objects.forEach((object,i)=>{offsets.push(pdf.length);pdf+=(i+1)+" 0 obj\n"+object+"\nendobj\n";});
      const start=pdf.length;pdf+="xref\n0 "+offsets.length+"\n0000000000 65535 f \n"+offsets.slice(1).map(offset=>String(offset).padStart(10,"0")+" 00000 n \n").join("")
        +"trailer\n<< /Size "+offsets.length+" /Root 1 0 R >>\nstartxref\n"+start+"\n%%EOF\n";
      const url=URL.createObjectURL(new Blob([pdf],{type:"application/pdf"}));
      const link=document.createElement("a");link.href=url;link.download="ocais-receipt-"+r.reference+".pdf";link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    } catch {setStatus("Receipt unavailable. Refresh and try again.");}
  }
  async function print() {
    try {
      const original=await paymentRequest<Receipt>("receipt",{intentId});
      const frame=document.createElement("iframe");
      frame.title="Printable payment receipt";
      frame.setAttribute("aria-hidden","true");
      frame.style.cssText="position:fixed;width:0;height:0;border:0";
      document.body.append(frame);
      const page=frame.contentDocument;
      const view=frame.contentWindow;
      if (!page || !view) {frame.remove();throw new Error("Print view unavailable");}
      page.title="OCAIS payment receipt";
      for (const line of receiptLines(original)) {
        const row=page.createElement("p");
        row.textContent=line;
        page.body.append(row);
      }
      view.addEventListener("afterprint",()=>frame.remove(),{once:true});
      try {view.print();} finally {setTimeout(()=>frame.remove(),60000);}
    } catch {setStatus("Receipt unavailable. Refresh and try again.");}
  }
  return <section className="stack" aria-label="Payment receipt">
    <h3>Payment receipt</h3>{receiptLines(receipt).map(line=><p key={line}>{line}</p>)}
    <button type="button" onClick={()=>void download()}>Download receipt PDF</button>
    <button type="button" onClick={()=>void print()}>Print receipt</button>
    {status && <p role="status">{status}</p>}
  </section>;
}

export function PaymentCheckout({ reservationId, visitId, cash=false, onConfirmed }: {
  reservationId?:string;visitId?:string;cash?:boolean;onConfirmed?:()=>void;
}) {
  const {language}=useAuthLanguage();
  const t=(en:string,hi:string,mr:string)=>({en,hi,mr})[language];
  const [payment,setPayment]=useState<Payment>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const [received,setReceived]=useState(false);
  const guard=useRef(false);
  const revision=useRef(0);
  const load=useCallback(async(showError=false)=>{
    if (!navigator.onLine || guard.current) return;
    const current=++revision.current;
    try {
      const result=await paymentRequest<Payment>("status",{reservationId,visitId});
      if (revision.current===current) {setPayment(result);setError("");}
    } catch {
      if (showError && revision.current===current) setError("Payment status unavailable. Refresh to reconcile.");
    }
  },[reservationId,visitId]);
  useEffect(()=>{
    const reconnect=()=>void load();
    reconnect();
    window.addEventListener("online",reconnect);
    return()=>{revision.current++;window.removeEventListener("online",reconnect);};
  },[load]);
  async function command(action:string,input:object={}) {
    if (guard.current || !navigator.onLine) {setError("Reconnect before continuing.");return;}
    guard.current=true;revision.current++;setBusy(true);setError("");
    try {
      const result=await paymentRequest<Payment>(action,input);
      if (result.id) setPayment(result);
      else setError("Payment needs reconciliation.");
      if (result.state==="confirmed") onConfirmed?.();
    } catch {setError("Response unconfirmed. Recover the original payment before retrying.");}
    finally {guard.current=false;setBusy(false);}
  }
  function start(method:string) {
    void command("start",{reservationId,visitId,consent:true,method});
  }
  return <section className="stack" aria-label="Verified payment">
    <h2>{t("Paid service · INR 20","सशुल्क सेवा · ₹20","सशुल्क सेवा · ₹20")}</h2>
    <p>{t("Isolated payment simulation. No money is collected.","परीक्षण भुगतान। कोई धन नहीं लिया जाता।","चाचणी व्यवहार. पैसे घेतले जात नाहीत.")}</p>
    {error&&<p role="alert">{error}</p>}
    {(!payment || ["failed","no_debit"].includes(payment.state)) && <div className="row">
      <button disabled={busy} type="button" onClick={()=>start("upi")}>{t("Pay via UPI","UPI से भुगतान","UPI ने भरा")}</button>
      <button disabled={busy} type="button" onClick={()=>start("qr")}>{t("Dynamic UPI QR","डायनामिक UPI QR","डायनॅमिक UPI QR")}</button>
      <button disabled={busy} type="button" onClick={()=>start("link")}>{t("Secure UPI link","सुरक्षित UPI लिंक","सुरक्षित UPI लिंक")}</button>
      {cash&&<button disabled={busy} type="button" onClick={()=>start("cash")}>{t("Collect cash","नकद लें","रोख घ्या")}</button>}
    </div>}
    {payment&&<>
      <p role="status">{payment.state==="confirmed"?t("Payment verified","भुगतान सत्यापित","व्यवहार पडताळला"):payment.state}</p>
      {payment.orderRef&&<p className="break-all">{payment.orderRef}</p>}
      {payment.qr&&payment.state==="pending"&&<img src={payment.qr} alt="Isolated test payment QR" width={200} height={200}/>}
      {payment.method!=="cash"&&["pending","uncertain"].includes(payment.state)&&<div className="row">
        <button type="button" disabled={busy} onClick={()=>void command("simulate_capture",{intentId:payment.id})}>Confirm simulated capture</button>
        <button type="button" disabled={busy} onClick={()=>void command("simulate_no_debit",{intentId:payment.id})}>Verify simulated no debit</button>
      </div>}
      {cash&&payment.method==="cash"&&payment.state==="pending"&&<>
        <label><input type="checkbox" checked={received} onChange={e=>setReceived(e.target.checked)}/> I received exactly INR 20 in this isolated test.</label>
        <button type="button" disabled={!received||busy} onClick={()=>void command("cash_confirm",{intentId:payment.id,cashReceived:true})}>Confirm test cash receipt</button>
      </>}
      <button type="button" disabled={busy} onClick={()=>void load(true)}>Refresh payment status</button>
      {payment.receipt&&<ReceiptView receipt={payment.receipt} intentId={payment.id}/>}
      {reservationId&&payment.state==="confirmed"&&<button type="button" onClick={onConfirmed}>View confirmed visit</button>}
    </>}
  </section>;
}

export function PaymentHistory() {
  const [records,setRecords]=useState<Payment[]>();
  const [error,setError]=useState(false);
  const [balance,setBalance]=useState<number>();
  async function read(){try{const result=await paymentRequest<{payments:Payment[];hospitalBalancePaise?:number}>("read");setRecords(result.payments);setBalance(result.hospitalBalancePaise);setError(false);}catch{setError(true);}}
  return <section className="stack" aria-label="Payment history">
    <h2>Payment history</h2><button type="button" onClick={()=>void read()}>Load authorized payments</button>
    {error&&<p role="alert">Payment history unavailable.</p>}
    {balance!=null&&<p>Outstanding hospital remittance: INR {(balance/100).toFixed(2)}</p>}
    {records?.map(payment=><article key={payment.id} className="panel stack"><p>INR {(payment.amountPaise/100).toFixed(2)} · {payment.state}</p>
      {payment.receipt&&<ReceiptView receipt={payment.receipt} intentId={payment.id}/>}</article>)}
  </section>;
}

export function FinancialReview() {
  const [data,setData]=useState<unknown>();
  const [error,setError]=useState("");
  return <section className="stack" aria-label="Financial oversight">
    <h2>Financial oversight</h2>
    <button type="button" onClick={async()=>{try{setData(await paymentRequest("read"));setError("");}catch{setError("Current financial delegation required.");}}}>Load financial reconciliation</button>
    {error&&<p role="alert">{error}</p>}
    {data!=null&&<><pre className="whitespace-pre-wrap break-all text-sm">{JSON.stringify(data,null,2)}</pre>
      <form className="stack" onSubmit={async e=>{
        e.preventDefault();const fields=Object.fromEntries(new FormData(e.currentTarget));
        try {setData(await paymentRequest(String(fields.operation),{...fields,request:crypto.randomUUID()}));setError("");}
        catch{setError("Financial review unavailable. Confirm scope and evidence.");}
      }}>
        <label>Operation<select name="operation"><option value="propose">Propose financial correction</option><option value="approve">Independent approval</option>
          <option value="reject">Reject</option><option value="refund_unknown">Refund uncertain</option><option value="refund_complete">Verify refund completion</option>
          <option value="reconcile">Run reconciliation</option><option value="case_open">Open documented exception</option><option value="case_assign">Assign case to me</option></select></label>
        <label>Kind<select name="kind"><option value="settlement">Settlement</option><option value="remittance">Remittance</option><option value="refund">Refund</option><option value="duplicate_payment">Duplicate payment</option><option value="wrong_amount">Wrong amount</option><option value="undelivered_service">Undelivered service</option><option value="hospital_disruption">Hospital disruption</option><option value="required_exception">Required exception</option></select></label>
        <label>Capture reference<input name="captureId"/></label><label>Proposal reference<input name="proposalId"/></label><label>Support case reference<input name="caseId"/></label>
        <label>Bank/provider reference<input name="reference" maxLength={128}/></label><label>Amount in paise<input name="amountPaise" type="number" min={1}/></label>
        <label>Evidence reference<input name="evidence" maxLength={250}/></label><button type="submit">Submit review command</button>
      </form></>}
  </section>;
}
