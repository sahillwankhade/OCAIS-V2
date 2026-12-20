'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useAuthLanguage } from './auth-localization';
import { readStaffLiveFrame } from './live-frame';

const actionHeaders = { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' };

export function StaffSession({ version, children }: { version: string; children: ReactNode }) {
  const { t } = useAuthLanguage();
  const [live, setLive] = useState(false);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stream: AbortController | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let freshness: ReturnType<typeof setTimeout> | undefined;
    let authorizedUntil = 0;

    function pause() {
      stream?.abort();
      clearTimeout(retry);
      clearTimeout(freshness);
      authorizedUntil = 0;
      setLive(false);
    }

    async function connect(continuing = false) {
      if (!continuing) pause();
      if (document.hidden || !navigator.onLine) { pause(); return; }
      const active = new AbortController();
      stream = active;
      let retryAfter = 10_000;
      const remaining = continuing ? authorizedUntil - Date.now() : 0;
      if (remaining <= 0) { authorizedUntil = 0; setLive(false); }
      freshness = setTimeout(() => { setLive(false); active.abort(); }, remaining > 0 ? remaining : 10_000);
      try {
        const response = await fetch('/api/live', { signal: active.signal, cache: 'no-store',
          headers: { 'X-OCAIS-Request': '1' } });
        if (active !== stream || active.signal.aborted) return;
        if (response.status === 403) {
          setLive(false);
          window.location.reload();
          return;
        }
        if (!response.ok || !response.body) return;
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        let sequence = 0;
        try {
          while (!active.signal.aborted) {
            const { value, done } = await reader.read();
            if (active !== stream || active.signal.aborted || done) break;
            buffer += value;
            if (buffer.length > 8192) break;
            const frames = buffer.split('\n');
            buffer = frames.pop()!;
            for (const line of frames) {
              const frame = readStaffLiveFrame(line, version, sequence, Date.now());
              if (!frame) continue;
              if (frame.kind === 'reconnect') {
                retryAfter = 0;
                return;
              }
              if (frame.kind === 'unavailable' || frame.kind === 'changed') {
                setLive(false);
                // A fresh server render distinguishes a changed context from a
                // terminated login, including when BroadcastChannel was asleep.
                if (frame.kind === 'changed') window.location.replace('/dashboard');
                else window.location.reload();
                return;
              }
              if (frame.kind !== 'snapshot') continue;
              sequence = frame.sequence;
              clearTimeout(freshness);
              authorizedUntil = Date.now() + frame.freshFor;
              freshness = setTimeout(() => { setLive(false); active.abort(); }, frame.freshFor);
              setLive(true);
            }
          }
        } finally {
          void reader.cancel().catch(() => {});
        }
      } catch {
        // No authorization or protected state is retained during disconnects.
      } finally {
        if (active === stream) {
          clearTimeout(freshness);
          if (retryAfter === 0 && !document.hidden && navigator.onLine) {
            // A planned rotation can reuse only the unexpired, already authorized lease.
            void connect(authorizedUntil > Date.now());
          } else {
            authorizedUntil = 0;
            setLive(false);
            if (!document.hidden && navigator.onLine) retry = setTimeout(() => void connect(), retryAfter);
          }
        }
      }
    }

    function wake() { void connect(); }
    window.addEventListener('pageshow', wake);
    window.addEventListener('pagehide', pause);
    window.addEventListener('online', wake);
    window.addEventListener('offline', pause);
    document.addEventListener('visibilitychange', wake);
    wake();
    return () => {
      pause();
      stream = undefined;
      window.removeEventListener('pageshow', wake);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('online', wake);
      window.removeEventListener('offline', pause);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [version]);

  async function act(action: 'lock' | 'record-activity') {
    setPending(true);
    setFailed(false);
    try {
      const response = await fetch('/api/auth', { method: 'POST', cache: 'no-store', headers: actionHeaders,
        body: JSON.stringify({ action, context: version }) });
      if (response.status === 401 || (response.ok && action === 'lock')) {
        setLive(false);
        window.location.replace('/dashboard');
      } else if (!response.ok) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return <>
    <div className="mt-4 flex flex-wrap gap-3">
      <button type="button" className="min-h-10 rounded border border-slate-400 px-3" disabled={!live || pending}
        onClick={(event) => {
          if (event.isTrusted && !document.hidden) void act('record-activity');
        }}>{t('Keep session active')}</button>
      <button type="button" className="min-h-10 rounded border border-slate-400 px-3" disabled={pending}
        onClick={() => void act('lock')}>{t('Lock session')}</button>
    </div>
    {(!live || failed) && <p role="status" className="mt-4 text-sm">
      {t(failed ? 'This request could not be completed. Try again.' : 'Checking session. Protected access is paused.')}
    </p>}
    {live && children}
  </>;
}
