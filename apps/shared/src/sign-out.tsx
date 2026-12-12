'use client';

import { useEffect, useState } from 'react';
import { useAuthLanguage } from './auth-localization';

export function SignOut() {
  const { t } = useAuthLanguage();
  const [waiting, setWaiting] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [message, setMessage] = useState('');
  return <div>
    <button type="button" disabled={waiting || !ready} className="min-h-10 rounded-lg border border-slate-400 bg-white px-4 text-sm font-medium text-slate-950 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700" onClick={async () => {
      setWaiting(true);
      setMessage('');
      try {
        const result = await fetch('/api/auth', { method: 'POST', cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' },
          body: JSON.stringify({ action: 'logout' }) });
        if (!result.ok) throw new Error('Logout failed');
        window.location.assign('/login');
      } catch {
        setMessage('Could not sign out. Try again.');
        setWaiting(false);
      }
    }}>{t(waiting ? 'Signing out…' : 'Sign out')}</button>
    {message && <p className="mt-2 text-sm text-red-800" role="alert">{t(message)}</p>}
  </div>;
}
