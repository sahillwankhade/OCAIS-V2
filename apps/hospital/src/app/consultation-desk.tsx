"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useQueueLive } from "@ocaise/apps-shared/queue-live";
import { Button } from "@ocaise/ui";
import type { Role } from "./workspace";

type Visit = {
  id: string;
  token: number;
  state: "waiting" | "called" | "missed" | "held" | "consulting" | "completed" | "disrupted";
  arrived_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  note_status: "pending" | "documented" | null;
  grace_seconds: number | null;
  first_held_at: string | null;
  position: number | null;
  earliest: string | null;
  latest: string | null;
};
type Restriction = { id: string; kind: "break" | "booking_stop"; version: number; hospitalWide: boolean; deferred: boolean; endsAt: string | null };
type View = { waitingCount: number; congested: boolean | null; disrupted: boolean; revision: number; asOf: string; current: string | null; next: string | null; admissionPaused: boolean; rows: Visit[]; restrictions: Restriction[] };
type Doctor = { id: string; name: string };
type Note = { revision: number; body: string | null; followupOn: string | null };
type Result = { state: string };
type Pending = { visit: Visit; action: "entry" | "arrival" | "recall" | "hold" | "unhold" | "expire_hold" };

const actions = {
  entry: ["Confirm entry", "I verified the patient and saw them enter the cabin."],
  arrival: ["Record arrival", "I verified the patient is physically present."],
  recall: ["Verify and recall", "I verified the patient is present and ready."],
  hold: ["Hold visit", "I verified the absence or the patient requested a deferral."],
  unhold: ["Verify and return", "I verified the patient has returned and is ready."],
  expire_hold: ["Review expired hold", "I verified absence, continuity and all return evidence."],
} as const;

const results: Record<string, string> = {
  consulting: "Consultation started.", completed: "Consultation finished.", arrived: "Arrival recorded.",
  called: "Patient called.", missed: "Visit marked missed.", waiting: "Visit returned to the queue.",
  held: "Visit held.", started: "Restriction started.", deferred: "Break scheduled after consultation.",
  no_show: "No-show recorded.", disruption: "Facility interruption recorded.", restored: "Facility connection restored.",
  ended: "Restriction ended.", documented: "Note saved.", recommended: "Follow-up recommendation saved.",
};

class QueueError extends Error {
  constructor(readonly status: number) { super(String(status)); }
}

async function post<T>(action: string, input: object = {}): Promise<T> {
  if (!navigator.onLine) throw new QueueError(0);
  const response = await fetch("/api/consultation", {
    method: "POST", cache: "no-store",
    headers: { "Content-Type": "application/json", "X-OCAIS-Request": "1" },
    body: JSON.stringify({ ...input, action }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new QueueError(response.status);
  return response.json();
}

export function ConsultationDesk({ role, hospitalId }: { role: Role; hospitalId: string }) {
  const [doctors, setDoctors] = useState<Doctor[]>();
  const [doctorId, setDoctorId] = useState("");
  const [view, setView] = useState<View>();
  const [pending, setPending] = useState<Pending>();
  const [noteVisit, setNoteVisit] = useState<Visit>();
  const [note, setNote] = useState<Note>();
  const [hospitalWide, setHospitalWide] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const interrupted = useRef<string>(undefined);
  const epoch = useRef(0);
  const storageKey = ["ocais-consultation-receipt", hospitalId, role, doctorId].join(":");
  const selection = doctorId || null;
  const wide = hospitalWide || !selection;

  useQueueLive<View>(doctors ? "/api/consultation?doctor=" + encodeURIComponent(doctorId) : null,
    (latest) => {
      if (locked.current) return;
      setView(previous => previous && Date.parse(previous.asOf)>Date.parse(latest.asOf) ? previous : latest);
      setError("");
    },
    () => { setView(undefined); setPending(undefined); setNote(undefined); setError("Queue connection interrupted. Rechecking authority."); });

  const refresh = useCallback(async () => {
    const attempt = ++epoch.current;
    setView(undefined);
    try {
      const latest = await post<View>("read", { doctorId: selection });
      if (epoch.current !== attempt) return;
      setView(latest);
      setError("");
    } catch {
      if (epoch.current === attempt) setError("The queue is unavailable. Reconnect or refresh to check current visits.");
    }
  }, [selection]);

  const receipt = useCallback((request?: string) => {
    interrupted.current = request;
    try {
      if (request) sessionStorage.setItem(storageKey, request);
      else sessionStorage.removeItem(storageKey);
    } catch { /* Recovery remains available in the current view when storage is disabled. */ }
  }, [storageKey]);

  const reconcile = useCallback(async () => {
    const request = interrupted.current;
    if (!request) return;
    try {
      const result = await post<Result>("reconcile", { doctorId: selection, request });
      if (request !== interrupted.current) return;
      if (result.state === "unconfirmed") {
        setMessage("The previous action has no confirmed result. Review the refreshed queue before trying again.");
      } else {
        setMessage(results[result.state] ?? "The previous action was confirmed.");
      }
      receipt();
    } catch {
      setMessage("The previous action is still unconfirmed.");
    }
  }, [receipt, selection]);

  useEffect(() => {
    let active = true;
    function listDoctors() {
      void post<{ doctors: Doctor[] }>("doctors").then(({ doctors: options }) => {
        if (!active) return;
        setDoctors(options);
        setDoctorId((value) => options.some((doctor) => doctor.id === value) ? value : options[0]?.id ?? "");
      }).catch(() => {
        if (active) setError("Consultation access is unavailable. Check your connection and active staff role.");
      });
    }
    listDoctors();
    window.addEventListener("online", listDoctors);
    return () => { active = false; window.removeEventListener("online", listDoctors); };
  }, []);

  useEffect(() => {
    if (!doctors) return;
    interrupted.current = undefined;
    try { interrupted.current = sessionStorage.getItem(storageKey) ?? undefined; } catch { /* Storage is optional. */ }
    function sync() {
      void reconcile();
      void refresh();
    }
    function disconnected() {
      ++epoch.current;
      setView(undefined);
      setPending(undefined);
      setNoteVisit(undefined);
      setNote(undefined);
      setError("Connection lost. Queue actions are paused.");
    }
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", disconnected);
    return () => {
      ++epoch.current;
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", disconnected);
    };
  }, [doctors, storageKey, reconcile, refresh]);

  async function run(action: string, input: object = {}) {
    if (!view || locked.current || !navigator.onLine) return;
    locked.current = true;
    if (interrupted.current) {
      await reconcile();
      if (interrupted.current) {
        locked.current = false;
        return;
      }
    }
    setBusy(true);
    setPending(undefined);
    setError("");
    setMessage("");
    const request = crypto.randomUUID();
    receipt(request);
    try {
      const data = await post<Result>(action, {
        doctorId: selection, revision: view.revision, expectedCurrent: view.current, request, ...input,
      });
      receipt();
      setMessage(results[data.state] ?? "Action confirmed.");
      if (action === "note_save" || action === "followup") {
        setNoteVisit(undefined);
        setNote(undefined);
      }
    } catch (failure) {
      if (failure instanceof QueueError && failure.status >= 400 && failure.status < 500) {
        receipt();
        setMessage("Action declined. Review the current queue and check your access.");
      } else {
        setMessage("Action unconfirmed. Checking the server for the result.");
        await reconcile();
      }
    } finally {
      await refresh();
      locked.current = false;
      setBusy(false);
    }
  }

  async function openNote(visit: Visit) {
    const attempt = epoch.current;
    setNoteVisit(undefined);
    setNote(undefined);
    try {
      const latest = await post<Note>("note_read", { doctorId: selection, visitId: visit.id });
      if (epoch.current !== attempt) return;
      setNote(latest);
      setNoteVisit(visit);
    } catch {
      setMessage("Documentation is unavailable for this visit.");
    }
  }

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending && new FormData(event.currentTarget).get("verified")) {
      void run(pending.action, { visitId: pending.visit.id, verified: true, continuityVerified: pending.action === "expire_hold" });
    }
  }

  function restrict(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const minutes = data.get("minutes");
    void run("start_break", { hospitalWide: wide, minutes: minutes ? Number(minutes) : null, afterConsultation: data.has("defer") });
  }

  const scoped = view?.restrictions.filter((record) => record.hospitalWide === wide) ?? [];
  const activeBreak = scoped.some((record) => record.kind === "break");
  const stopped = scoped.some((record) => record.kind === "booking_stop");
  const stamp = (value: string) => new Date(value).toLocaleString();
  const holdExpired = (visit: Visit) => !!view && !!visit.first_held_at
    && Date.parse(visit.first_held_at) + 30 * 60 * 1000 <= Date.parse(view.asOf);
  const token = (visit: Visit) => String(visit.token).padStart(3, "0");

  return <div className="stack">
    <div className="row">
      {!!doctors?.length && <label>Doctor <select value={doctorId} disabled={busy} onChange={(event) => {
        setView(undefined);
        setPending(undefined);
        setNoteVisit(undefined);
        setNote(undefined);
        setMessage("");
        setDoctorId(event.target.value);
      }}>{doctors.map((doctor) => <option value={doctor.id} key={doctor.id}>{doctor.name}</option>)}</select></label>}
      <Button kind="secondary" type="button" disabled={busy} onClick={() => { void reconcile(); void refresh(); }}>Refresh queue</Button>
    </div>
    <div role="status" aria-live="polite">{message || (!error && !view ? "Checking queue…" : "")}</div>
    {error && <p role="alert">{error}</p>}
    {view && <>
      <p>Updated {stamp(view.asOf)}. {view.waitingCount} waiting or called. {view.admissionPaused ? "Consultation entry is paused." : null}</p>
      {view.congested && <p role="status">Estimated queue exceeds the remaining operating period.</p>}
      <section className="panel stack" aria-label="Breaks and booking">
        <h2>Breaks and booking</h2>
        {role !== "doctor" && <Button kind="secondary" disabled={busy} onClick={() => {
          if (window.confirm(view.disrupted ? "Confirm facility operations are restored?" : "Confirm the entire facility is disrupted?"))
            void run(view.disrupted ? "disruption_end" : "disruption_start", { hospitalWide: true, verified: true });
        }}>{view.disrupted ? "Confirm facility restored" : "Report facility disruption"}</Button>}
        {role !== "doctor" && <label>Scope <select value={wide ? "hospital" : "doctor"}
          onChange={(event) => setHospitalWide(event.target.value === "hospital")}>
          <option value="doctor" disabled={!selection}>Selected doctor</option><option value="hospital">Entire hospital</option>
        </select></label>}
        {view.restrictions.map((record) => <div className="row" key={record.id}>
          <span>{record.hospitalWide ? "Entire hospital" : "Selected doctor"} · {record.kind === "break"
            ? record.deferred ? "Break after consultation" : record.endsAt ? "Break until " + stamp(record.endsAt) : "Indefinite break"
            : "New bookings stopped"}</span>
          {(role !== "doctor" || !record.hospitalWide) && <Button kind="secondary" type="button" disabled={busy}
            onClick={() => void run(record.kind === "break" ? "end_break" : "set_booking_stop", {
              hospitalWide: record.hospitalWide, restrictionId: record.id, version: record.version, stopped: false,
            })}>{record.kind === "break" ? "End break" : "Resume new bookings"}</Button>}
        </div>)}
        {(role !== "doctor" || selection) && <form className="row" onSubmit={restrict}>
          <label>Break minutes <input name="minutes" type="number" min="1" max="480" placeholder="Indefinite" disabled={busy || activeBreak} /></label>
          <label><input type="checkbox" name="defer" disabled={busy || activeBreak} /> After consultation</label>
          <Button type="submit" disabled={busy || activeBreak}>Start break</Button>
          <Button kind="secondary" type="button" disabled={busy || stopped} onClick={() => void run("set_booking_stop", { hospitalWide: wide, stopped: true })}>Stop new bookings</Button>
        </form>}
      </section>
      {(selection || role === "doctor") && <section className="stack" aria-label="Consultation queue">
        <h2>{role === "admin" ? "Documentation status" : "Consultation queue"}</h2>
        {!view.rows.length && <p>No visits in this queue.</p>}
        {[...view.rows].sort((left,right) =>
          (left.id===view.current ? 0 : left.position ?? Number.MAX_SAFE_INTEGER)
          - (right.id===view.current ? 0 : right.position ?? Number.MAX_SAFE_INTEGER)
          || left.token-right.token).map((visit) => <article className="panel stack" key={visit.id} aria-label={"Token " + token(visit)}>
          <h3>Token {token(visit)} · {visit.state}</h3>
          {view.next === visit.id && <p>Next eligible</p>}
          {visit.position !== null && <p>Position {visit.position} · {visit.earliest && visit.latest
            ? stamp(visit.earliest) + " – " + stamp(visit.latest) : "Estimate unavailable"}</p>}
          {visit.state === "held" && visit.first_held_at && <p>Hold ends {stamp(new Date(Date.parse(visit.first_held_at)+1800000).toISOString())}</p>}
          {visit.arrived_at && <p>Arrival recorded at {stamp(visit.arrived_at)}</p>}
          {visit.started_at && <p>Started {stamp(visit.started_at)}{visit.finished_at ? " · Finished " + stamp(visit.finished_at)
            + " · " + Math.floor((Date.parse(visit.finished_at)-Date.parse(visit.started_at))/60000) + " min" : ""}</p>}
          {visit.state === "called" && visit.grace_seconds !== null && <p>{visit.grace_seconds} seconds of call grace at refresh</p>}
          {visit.state === "held" && holdExpired(visit) && <p>The hold deadline passed. The visit needs authorized review.</p>}
          {visit.note_status && <p>{visit.note_status === "pending" ? "Documentation pending" : "Documented"}</p>}
          {role !== "admin" && <div className="row">
            {view.next === visit.id && visit.state === "waiting" &&
              <Button kind="secondary" type="button" disabled={busy} onClick={() => void run("call", { visitId: visit.id })}>Call patient</Button>}
            {view.next === visit.id && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => setPending({ visit, action: "entry" })}>Confirm entry</Button>}
            {["waiting", "called", "held", "missed"].includes(visit.state) && !visit.arrived_at &&
              <Button kind="secondary" type="button" disabled={busy} onClick={() => setPending({ visit, action: "arrival" })}>Record arrival</Button>}
            {visit.state === "missed" && visit.grace_seconds === 0 && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => void run("mark_missed", { visitId: visit.id })}>Mark missed</Button>}
            {visit.state === "missed" && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => setPending({ visit, action: "recall" })}>Verify and recall</Button>}
            {(visit.state === "waiting" || visit.state === "missed" || visit.state === "called") && !holdExpired(visit) && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => setPending({ visit, action: "hold" })}>Hold visit</Button>}
            {visit.state === "held" && !holdExpired(visit) && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => setPending({ visit, action: "unhold" })}>Verify and return</Button>}
            {visit.state === "held" && holdExpired(visit) && <Button kind="secondary" disabled={busy}
              onClick={() => setPending({ visit, action: "expire_hold" })}>Review expired hold</Button>}
            {view.current === visit.id && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => void run("finish")}>Finish consultation</Button>}
            {role === "doctor" && visit.note_status && <Button kind="secondary" type="button" disabled={busy}
              onClick={() => void openNote(visit)}>Consultation note</Button>}
          </div>}
          {pending?.visit.id === visit.id && <form className="stack" onSubmit={confirm} key={pending.action}>
            <label><input type="checkbox" name="verified" required /> {actions[pending.action][1]}</label>
            <div className="row"><Button type="submit" disabled={busy}>{actions[pending.action][0]} for token {token(visit)}</Button>
              <Button kind="secondary" type="button" onClick={() => setPending(undefined)}>Cancel</Button></div>
          </form>}
          {note && noteVisit?.id === visit.id && <div className="stack">
            <form className="stack" onSubmit={(event) => {
              event.preventDefault();
              const fields = new FormData(event.currentTarget);
              void run("note_save", { visitId: visit.id, noteRevision: note.revision, body: fields.get("body"), reason: fields.get("reason") });
            }}>
              <label>Short consultation note <textarea required name="body" defaultValue={note.body ?? ""} maxLength={2000} rows={4} /></label>
              {note.revision > 0 && <label>Reason for correction <input required name="reason" maxLength={250} /></label>}
              <Button type="submit" disabled={busy}>{note.revision ? "Save correction" : "Finalize note"}</Button>
            </form>
            {note.followupOn ? <p>Follow-up recommended for {note.followupOn}</p> :
              <form className="row" onSubmit={(event) => {
                event.preventDefault();
                void run("followup", { visitId: visit.id, recommendedOn: new FormData(event.currentTarget).get("date") });
              }}>
                <label>Follow-up date <input type="date" name="date" required /></label>
                <Button type="submit" disabled={busy}>Recommend follow-up</Button>
              </form>}
            <Button kind="secondary" type="button" onClick={() => { setNoteVisit(undefined); setNote(undefined); }}>Close note</Button>
          </div>}
        </article>)}
      </section>}
    </>}
  </div>;
}
