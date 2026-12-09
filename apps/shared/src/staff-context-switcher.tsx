'use client';

import { useEffect, useState } from 'react';
import { useAuthLanguage } from './auth-localization';

export interface StaffContextOption {
  hospitalId: string;
  hospitalName: string;
  role: 'admin' | 'doctor' | 'receptionist';
  active: boolean;
}

const channelName = 'ocais-hospital-context';
const roles = { admin: 'Hospital administration', doctor: 'Doctor dashboard', receptionist: 'Reception dashboard' } as const;

export function StaffContextSwitcher({ contexts }: { contexts: StaffContextOption[] }) {
  const { t } = useAuthLanguage();
  const [selected, setSelected] = useState('');
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(channelName);
    channel.onmessage = () => window.location.reload();
    return () => channel.close();
  }, []);

  const alternatives = contexts.filter((context) => !context.active);
  return <section className="mt-6 space-y-3" aria-label={t('Hospital and role')}>
    <p className="text-sm font-medium">{contexts.find((context) => context.active)?.hospitalName}</p>
    {alternatives.length > 0 && <form className="flex flex-wrap items-end gap-3" onSubmit={async (event) => {
      event.preventDefault();
      const target = alternatives.find((context) => context.hospitalId + ':' + context.role === selected);
      if (!target || pending) return;
      setPending(true);
      setFailed(false);
      try {
        const result = await fetch('/api/auth', { method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' },
          body: JSON.stringify({ action: 'switch-context', hospital: target.hospitalId, role: target.role }) });
        if (!result.ok) throw new Error('Context switch declined');
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel(channelName);
          channel.postMessage('changed');
          channel.close();
        }
        window.location.replace('/dashboard');
      } catch {
        setPending(false);
        setFailed(true);
      }
    }}>
      <label className="flex flex-col gap-1 text-sm font-medium">
        {t('Hospital and role')}
        <select required value={selected} onChange={(event) => setSelected(event.target.value)}
          className="min-h-10 rounded border border-slate-400 bg-white px-2">
          <option value="">{t('Select hospital and role')}</option>
          {alternatives.map((context) => {
            const key = context.hospitalId + ':' + context.role;
            return <option key={key} value={key}>{context.hospitalName} — {t(roles[context.role])}</option>;
          })}
        </select>
      </label>
      <button disabled={!selected || pending} className="min-h-10 rounded border border-slate-400 bg-white px-4 text-sm font-medium">
        {t('Switch context')}
      </button>
    </form>}
    {failed && <p role="alert" className="text-sm text-red-800">{t('Could not switch context. Sign in again if your session has changed.')}</p>}
  </section>;
}
