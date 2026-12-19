"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useAuthLanguage } from "./auth-localization";
import { paymentCopy, paymentLabel } from "./payment-copy";
import { money, paymentRequest } from "./payment-ui";
import styles from "./payment-ui.module.css";

type Capture = {id:string;payment_ref:string;provider:string;amount_paise:number;received_at:string;
  discrepancies:string[];settled_paise:number;refund_review:boolean};
type Unmatched = {id:string;payment_ref:string;amount_paise:number;received_at:string;age_minutes:number;
  state:string;attempt_id?:string;conflicting:boolean};
type Proposal = {id:string;requester:string;kind:string;reference:string;amount_paise:number;status:string};
type Case = {id:string;category:string;status:string;evidence_id?:string;opened_by?:string;assigned_to?:string};
type Balance = {account:string;opening:number;movements:number;closing:number};
type Overview = {operator:string;mayRequest:boolean;mayReview:boolean; payments:Capture[];
  unmatched:Unmatched[];proposals:Proposal[];cases:Case[];balances:Balance[]};
type Copy = ReturnType<typeof paymentCopy>;
type Choice = {label:Parameters<Copy>[0]; action:string; context?:string; input?:Record<string,string>};
type Command = {action:string;request:string;input:Record<string,string>};

const correctionKinds=["duplicate_payment","wrong_amount","undelivered_service","hospital_disruption","required_exception"] as const;
const evidenceActions=new Set(["propose","unmatched_propose","refund_complete","case_open"]);

function FinancialTable({title,heads,children,empty}: {title:string;heads:string[];children:ReactNode[];empty:string}) {
  return <section className="stack" aria-label={title}>
    <h3>{title}</h3>
    {children.length>0 ? <div className={styles.table} tabIndex={0} role="region" aria-label={title}>
      <table aria-label={title}><thead><tr>{heads.map(head=><th key={head} scope="col">{head}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div> : <p>{empty}</p>}
  </section>;
}

export function FinancialReview() {
  const {language,ready}=useAuthLanguage();
  const t=paymentCopy(language);
  const [data,setData]=useState<Overview>();
  const [choice,setChoice]=useState<Choice>();
  const [pending,setPending]=useState<Command>();
  const [message,setMessage]=useState<"reviewError"|"retryMessage"|"commandDone"|"commandDenied">();
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const activeChoice=useRef<HTMLHeadingElement>(null);
  const label=(value:string)=>paymentLabel(language,value);
  const rupees=(value:number)=>money(value,language);
  const date=(value:string)=>new Date(value).toLocaleString(language+"-IN");
  const empty=t("empty");

  async function load() {
    const overview=await paymentRequest<Overview>("read");
    setData(overview);
    return overview;
  }
  async function open() {
    if (inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    try {
      const overview=await load();
      const original=sessionStorage.getItem("ocais-finance:"+overview.operator);
      setPending(original ? JSON.parse(original) as Command : undefined);
      setMessage(original ? "retryMessage" : undefined);
    } catch {setMessage("reviewError");}
    finally {inFlight.current=false;setBusy(false);}
  }
  async function submit(command:Command) {
    if (!data || inFlight.current) return;
    inFlight.current=true;
    setBusy(true);
    setPending(command);
    const key="ocais-finance:"+data.operator;
    try {
      sessionStorage.setItem(key,JSON.stringify(command));
      await paymentRequest(command.action,{...command.input,request:command.request});
      sessionStorage.removeItem(key);
      setPending(undefined);
      setChoice(undefined);
      setMessage("commandDone");
      try {await load();} catch {setMessage("reviewError");}
    } catch (error) {
      if (error instanceof Error && error.message==="409") {
        sessionStorage.removeItem(key);
        setPending(undefined);
        setMessage("commandDenied");
      } else {
        setMessage("retryMessage");
      }
    } finally {inFlight.current=false;setBusy(false);}
  }
  function choose(next:Choice) {
    setChoice(next);
    setMessage(undefined);
    requestAnimationFrame(()=>activeChoice.current?.focus());
  }
  function confirm(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!choice || pending) return;
    const {confirm,...values}=Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;
    if (!confirm) return;
    void submit({action:choice.action,request:crypto.randomUUID(),input:{...choice.input,...values}});
  }
  function control(labelKey:Choice["label"], action:string, context?:string, input?:Record<string,string>) {
    return <button className="secondary" disabled={busy||!!pending} type="button"
      onClick={()=>choose({label:labelKey,action,context,input})}>{t(labelKey)}</button>;
  }
  const balance=data?.balances.find(record=>record.account==="cash_due");
  return <section className="stack" aria-label={t("oversight")} aria-busy={busy}>
    <h2>{t("oversight")}</h2>
    <div className="row">
      <button className="secondary" disabled={!ready||busy} type="button" onClick={()=>void open()}>{t("loadFinance")}</button>
      {data?.mayRequest&&control("reconcile","reconcile")}
      {pending&&<button className="primary" disabled={busy} type="button" onClick={()=>void submit(pending)}>{t("retry")}</button>}
    </div>
    {message&&<p role={message==="commandDone"?"status":"alert"}>{t(message)}</p>}
    {choice&&!pending&&<form className="panel stack" aria-label={t(choice.label)} onSubmit={confirm}
      key={choice.action+choice.context+choice.input?.kind}>
      <h3 tabIndex={-1} ref={activeChoice}>{t(choice.label)}</h3>
      {choice.context&&<p className={styles.reference}>{choice.context}</p>}
      {choice.action==="propose"&&<>
        <p>{label(choice.input?.kind??"")}</p>
        <label>{t("amountPaise")}<input name="amountPaise" type="number" min={1} required /></label>
      </>}
      {["propose","refund_complete"].includes(choice.action)&&
        <label>{t("bankReference")}<input name="reference" maxLength={128} required /></label>}
      {choice.action==="case_open"&&<label>{t("category")}<select name="kind" required>
        {correctionKinds.map(key=><option key={key} value={key}>{t(key)}</option>)}
      </select></label>}
      {evidenceActions.has(choice.action)&&<label>{t("evidence")}<input name="evidence" maxLength={250} required /></label>}
      <label><input name="confirm" type="checkbox" required /> {t("confirm")}</label>
      <div className="row">
        <button className="primary" type="submit" disabled={busy}>{t("confirmAction")}</button>
        <button className="secondary" type="button" disabled={busy} onClick={()=>setChoice(undefined)}>{t("cancel")}</button>
      </div>
    </form>}
    {data&&<>
      <p>{t("outstanding")} · {rupees(balance?.closing??0)}</p>
      <FinancialTable title={t("payments")} heads={[t("reference"),t("amount"),t("discrepancies"),t("action")]} empty={empty}>
        {data.payments.map(row=><tr key={row.id}>
          <th scope="row" className={styles.reference}>{row.payment_ref}<br/><small>{date(row.received_at)} · {label(row.provider)}</small></th>
          <td>{rupees(row.amount_paise)}</td>
          <td>{row.discrepancies.length ? row.discrepancies.map(value=><div key={value}>{label(value)}</div>) : "—"}</td>
          <td>{data.mayRequest&&<div className="stack">
            {row.settled_paise<row.amount_paise&&control("propose","propose",row.payment_ref,
              {captureId:row.id,kind:row.provider==="cash"?"remittance":"settlement"})}
            {control("openCase","case_open",row.payment_ref,{captureId:row.id})}
            {row.refund_review&&control("refund","propose",row.payment_ref,{captureId:row.id,kind:"refund"})}
          </div>}</td>
        </tr>)}
      </FinancialTable>
      <FinancialTable title={t("unmatched")} heads={[t("reference"),t("amount"),t("age"),t("state"),t("action")]} empty={empty}>
        {data.unmatched.map(row=><tr key={row.id}>
          <th scope="row" className={styles.reference}>{row.payment_ref}<br/><small>{date(row.received_at)}</small></th>
          <td>{rupees(row.amount_paise)}</td><td>{row.age_minutes}</td>
          <td>{row.conflicting ? t("conflicting") : label(row.state)}</td>
          <td>{!row.conflicting&&row.attempt_id&&row.state==="unresolved"&&data.mayRequest&&
            control("selectResolution","unmatched_propose",row.payment_ref,{unmatchedId:row.id})}
            {!row.conflicting&&row.state==="reviewed"&&data.mayReview&&
              control("approveResolution","unmatched_approve",row.payment_ref,{unmatchedId:row.id})}</td>
        </tr>)}
      </FinancialTable>
      <FinancialTable title={t("proposals")} heads={[t("reference"),t("kind"),t("amount"),t("state"),t("action")]} empty={empty}>
        {data.proposals.map(row=><tr key={row.id}>
          <th scope="row" className={styles.reference}>{row.reference}</th>
          <td>{label(row.kind)}</td><td>{rupees(row.amount_paise)}</td><td>{label(row.status)}</td>
          <td>{data.mayReview&&row.requester!==data.operator&&<div className="stack">
            {row.status==="pending"&&<>
              {control("approve","approve",row.reference,{proposalId:row.id})}
              {control("reject","reject",row.reference,{proposalId:row.id})}
            </>}
            {row.kind==="refund"&&row.status==="approved"&&control("markUncertain","refund_unknown",row.reference,{proposalId:row.id})}
            {row.kind==="refund"&&["approved","refund_unknown"].includes(row.status)&&control("verifyRefund","refund_complete",row.reference,{proposalId:row.id})}
          </div>}</td>
        </tr>)}
      </FinancialTable>
      <FinancialTable title={t("cases")} heads={[t("category"),t("state"),t("action")]} empty={empty}>
        {data.cases.map(row=><tr key={row.id}>
          <th scope="row">{label(row.category)}</th><td>{label(row.status)}</td>
          <td>{data.mayReview&&row.status==="open"&&!row.assigned_to&&row.opened_by!==data.operator&&
            control("assignCase","case_assign",row.evidence_id,{caseId:row.id})}</td>
        </tr>)}
      </FinancialTable>
      <FinancialTable title={t("balances")} heads={[t("account"),t("opening"),t("movements"),t("closing")]} empty={empty}>
        {data.balances.map(row=><tr key={row.account}><th scope="row">{label(row.account)}</th>
          <td>{rupees(row.opening)}</td><td>{rupees(row.movements)}</td><td>{rupees(row.closing)}</td></tr>)}
      </FinancialTable>
    </>}
  </section>;
}
