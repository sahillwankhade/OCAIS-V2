"use client";

import { MaintenanceNotices } from "../../../shared/src/maintenance-ui";

import { useState, type FormEvent } from "react";
import { useQueueLive } from "../../../shared/src/queue-live";

type Queue = { doctorName: string; cabin: string; delayMinutes: number; currentToken: number | null; upcomingTokens: number[] };

export default function DisplayHomePage() {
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
      <h1 className="text-3xl font-bold">Queue display</h1><MaintenanceNotices key={credentials?.device ?? "public"} station device={credentials?.device} credential={credentials?.token} />
      {!credentials ? <form className="grid gap-4" onSubmit={connect}>
        <label>Station ID<input className="block w-full rounded border p-2" name="device" required maxLength={36} /></label>
        <label>Station credential<input className="block w-full rounded border p-2" name="credential" type="password" required maxLength={64} /></label>
        <button className="rounded border p-2" type="submit">Connect display</button>
      </form> : <button className="rounded border p-2" onClick={() => {setCredentials(undefined); setQueue(undefined);}}>Disconnect display</button>}
      {stale && <p role="alert">Connection interrupted. Last known display only.</p>}
      {credentials && !queue && !stale && <p role="status">Connecting authorized station…</p>}
      {queue && <section className="space-y-4" aria-label="Anonymous queue">
        <h2 className="text-xl font-bold">{queue.doctorName} · Cabin {queue.cabin}</h2>
        <p>Current token</p><p className="text-5xl font-bold">{queue.currentToken === null ? "—" : token(queue.currentToken)}</p>
        <h3 className="text-xl">Upcoming tokens</h3>
        <ul className="flex flex-wrap gap-4">{queue.upcomingTokens.map((number, i) => <li key={i} className="text-2xl">{token(number)}</li>)}</ul>
      </section>}
    </div>
  </main>;
}
