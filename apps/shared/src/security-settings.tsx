'use client';

import { useEffect, useRef, useState } from 'react';
import { useAuthLanguage } from './auth-localization';

async function post(data: object) {
  const response = await fetch('/api/auth', { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout?.(30_000),
    headers: { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' }, body: JSON.stringify(data) });
  const value = await response.json();
  return response.ok ? value : { error: value.error ?? 'This request could not be completed.' };
}

const inputClass = 'rounded-lg border border-slate-400 bg-white px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700';
const buttonClass = 'rounded-lg bg-teal-800 px-4 py-2 font-semibold text-white hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700 disabled:opacity-50';

export function PatientMfaSettings() {
  const { t } = useAuthLanguage();
  const [factor, setFactor] = useState<string | null>(null);
  const [setup, setSetup] = useState<{ factor: string; qr: string; secret: string } | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [reload, setReload] = useState(0);
  const submitting = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setMessage('');
    const timer = setTimeout(() => {
      controller.abort();
      setMessage('Authenticator settings are unavailable.');
    }, 30_000);
    fetch('/api/auth?factors=1', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const value = await response.json();
        setFactor(value.factors[0] ?? null);
        setReady(true);
      }).catch(() => { if (!controller.signal.aborted) setMessage('Authenticator settings are unavailable.'); })
      .finally(() => clearTimeout(timer));
    return () => { clearTimeout(timer); controller.abort(); };
  }, [reload]);

  async function change(action: string, code?: FormDataEntryValue | null) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setMessage('');
    try {
      const result = await post({ action, factor: setup?.factor ?? factor, code });
      if (result.error) {
        setMessage(result.error);
        return;
      }
      if (action === 'enroll-factor') setSetup(result);
      if (action === 'verify-factor' && setup && result.verified === true) {
        setFactor(setup.factor);
        setSetup(null);
        setMessage('Authenticator enabled.');
      }
      if (result.next === 'login') window.location.assign('/login');
    } catch {
      setMessage('Try again after signing in.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return <section aria-labelledby="patient-security-title" aria-busy={busy || (!ready && !message)} className="mt-8 max-w-lg border-t border-slate-300 pt-5">
    <h2 id="patient-security-title" className="text-xl font-semibold">{t('Authenticator')}</h2>
    <p className="my-3 text-slate-700">{t('Sign in again if your session is more than five minutes old before you change this setting.')}</p>
    {!ready && !message && <p role="status">{t('Please wait…')}</p>}
    {ready && !setup && !factor && <button className={buttonClass} disabled={busy} onClick={() => void change('enroll-factor')}>{t(busy ? 'Please wait…' : 'Set up authenticator')}</button>}
    {setup && <div className="space-y-3">
      <img src={setup.qr} height="184" width="184" alt={t('Scan in your authenticator app')} />
      <p>{t('Manual setup key')} <code className="block break-all">{setup.secret}</code></p>
    </div>}
    {(setup || factor) && <form key={setup ? 'verify' : 'remove'} method="post" className="mt-3 grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      void change(setup ? 'verify-factor' : 'remove-factor', new FormData(event.currentTarget).get('code'));
    }}>
      <label className="grid gap-2">{t('Six-digit authenticator code')}
        <input name="code" disabled={busy} className={inputClass} inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" maxLength={6} required />
      </label>
      <button className={buttonClass} data-remove={!!factor} disabled={busy}>{t(busy ? 'Please wait…' : setup ? 'Verify and enable' : 'Remove authenticator and sign out')}</button>
    </form>}
    {message && <p className="mt-3" role="status">{t(message)}</p>}
    {!ready && message && <button className={buttonClass} onClick={() => setReload(value => value + 1)}>{t('Try again')}</button>}
  </section>;
}
