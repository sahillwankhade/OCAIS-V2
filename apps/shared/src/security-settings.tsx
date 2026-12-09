'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useAuthLanguage } from './auth-localization';

async function post(data: object) {
  const response = await fetch('/api/auth', { method: 'POST', cache: 'no-store',
    headers: { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' }, body: JSON.stringify(data) });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? 'This request could not be completed.');
  return value;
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
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/auth?factors=1', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const value = await response.json();
        setFactor(value.factors[0] ?? null);
        setReady(true);
      }).catch(() => { if (!controller.signal.aborted) setMessage(t('Authenticator settings are unavailable.')); });
    return () => controller.abort();
  }, []);

  async function change(action: string, code?: FormDataEntryValue | null) {
    if (busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await post({ action, factor: setup?.factor ?? factor, code });
      if (action === 'enroll-factor') setSetup(result);
      if (action === 'verify-factor' && setup) {
        setFactor(setup.factor);
        setSetup(null);
        setMessage(t('Authenticator enabled.'));
      }
      if (result.next === 'login') window.location.assign('/login');
    } catch (error) {
      setMessage(t(error instanceof Error ? error.message : 'Try again after signing in.'));
    } finally {
      setBusy(false);
    }
  }

  return <section aria-labelledby="patient-security-title" className="mt-8 max-w-lg border-t border-slate-300 pt-5">
    <h2 id="patient-security-title" className="text-xl font-semibold">{t('Authenticator')}</h2>
    <p className="my-3 text-slate-700">{t('Sign in again if your session is more than five minutes old before you change this setting.')}</p>
    {ready && !setup && !factor && <button className={buttonClass} disabled={busy} onClick={() => void change('enroll-factor')}>{t('Set up authenticator')}</button>}
    {setup && <div className="space-y-3">
      <img src={setup.qr} height="184" width="184" alt={t('Scan in your authenticator app')} />
      <p>{t('Manual setup key')} <code className="block break-all">{setup.secret}</code></p>
    </div>}
    {(setup || factor) && <form className="mt-3 grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      void change(setup ? 'verify-factor' : 'remove-factor', new FormData(event.currentTarget).get('code'));
    }}>
      <label className="grid gap-2">{t('Six-digit authenticator code')}
        <input name="code" className={inputClass} inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" maxLength={6} required />
      </label>
      <button className={buttonClass} disabled={busy}>{t(setup ? 'Verify and enable' : 'Remove authenticator and sign out')}</button>
    </form>}
    {message && <p className="mt-3" role="status">{message}</p>}
  </section>;
}

export function HospitalRecovery() {
  const { t } = useAuthLanguage();
  const [action, setAction] = useState('reset-pin');
  const [note, setNote] = useState('');
  const [invitation, setInvitation] = useState('');
  const [busy, setBusy] = useState(false);

  async function recover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setNote('');
    setInvitation('');
    try {
      const result = await post({ action, target: data.get('target'), confirmation: data.get('confirmation'), newPin: data.get('newPin') });
      form.reset();
      if (result.invitation) setInvitation(result.invitation);
      setNote(t('Previous sessions were revoked.'));
    } catch (error) {
      setNote(t(error instanceof Error ? error.message : 'Recovery could not be completed.'));
    } finally {
      setBusy(false);
    }
  }

  return <details className="mt-8 max-w-lg border-t border-slate-300 pt-5">
    <summary className="cursor-pointer text-lg font-semibold">{t('Staff account recovery')}</summary>
    <form className="mt-4 grid gap-3" onSubmit={recover} aria-busy={busy}>
      <label className="grid gap-2">{t('Recovery action')}
        <select className={inputClass} value={action} onChange={(event) => setAction(event.target.value)}>
          <option value="reset-pin">{t('Reset staff PIN')}</option><option value="reset-mfa">{t('Reset authenticator')}</option>
        </select>
      </label>
      <label className="grid gap-2">{t('Staff account ID')}<input name="target" className={inputClass} maxLength={36} required /></label>
      <label className="grid gap-2">{t('Your administrator PIN')}
        <input className={inputClass} name="confirmation" type="password" inputMode="numeric" maxLength={16} autoComplete="current-password" required />
      </label>
      {action === 'reset-pin' && <label className="grid gap-2">{t('New staff PIN')}
        <input className={inputClass} name="newPin" type="password" inputMode="numeric" minLength={8} maxLength={16} autoComplete="new-password" required />
      </label>}
      <button className={buttonClass} disabled={busy}>{t('Confirm recovery')}</button>
    </form>
    {note && <p role="status" className="mt-3">{note}</p>}
    {invitation && <p className="mt-3">{t('Share this one-time invitation with the verified employee through the approved channel.')}
      <code className="block break-all">{invitation}</code>
    </p>}
  </details>;
}
