'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { HumanPortal } from './portal-auth';
import { AuthLanguagePicker, translate, useAuthLanguage } from './auth-localization';

type Step = 'phone' | 'otp' | 'begin' | 'mfa' | 'profile' | 'enrollment' | 'appointment' | 'appointment-mfa'
  | 'recovery' | 'recovery-code' | 'recovery-mfa';
interface Hospital { id: string; name: string; city: string; }

const label = 'grid gap-2 text-sm font-medium text-slate-800';
const field = 'h-12 w-full rounded-lg border border-slate-400 bg-white px-3 text-base text-slate-950 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';
const primary = 'min-h-12 w-full rounded-lg bg-teal-800 px-4 py-3 font-semibold text-white transition-colors hover:bg-teal-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-800 disabled:cursor-not-allowed disabled:opacity-60';
const link = 'min-h-10 rounded px-1 text-sm font-medium text-teal-800 underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700';

const titles: Record<Step, string> = {
  phone: 'Sign in with your mobile number',
  otp: 'Check your messages',
  begin: 'Sign in to your portal',
  mfa: 'Enter your authenticator code',
  profile: 'Set up your patient profile',
  enrollment: 'Set up your authenticator',
  appointment: 'Set up an approved account',
  'appointment-mfa': 'Set up your authenticator',
  recovery: 'Get help recovering your account',
  'recovery-code': 'Enter the recovery code, if you received one',
  'recovery-mfa': 'Set up your authenticator',
};

export function AuthScreen({ portal, expired, patientBrand, patientIntent }: {
  portal: HumanPortal;
  expired: boolean;
  patientBrand?: ReactNode;
  patientIntent?: 'find' | 'doctors' | 'hospitals';
}) {
  const { t, ready, language } = useAuthLanguage();
  const patient = portal === 'patient';
  const [step, setStep] = useState<Step>(portal === 'patient' ? 'phone' : 'begin');
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  const submitting = useRef(false);
  const [phone, setPhone] = useState('');
  const [remember, setRemember] = useState(false);
  const [visible, setVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [enrollment, setEnrollment] = useState<{ secret: string; qr: string } | null>(null);
  const [appointment, setAppointment] = useState<{ id: string; receipt: string } | null>(null);
  const [recoveryReference, setRecoveryReference] = useState('');
  const [recoveryProof, setRecoveryProof] = useState('');
  const [hospitals, setHospitals] = useState<Hospital[] | null>(null);
  const [setupId, setSetupId] = useState('');
  const [directoryError, setDirectoryError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [otpChannel,setOtpChannel]=useState<'whatsapp'|'sms'>('whatsapp');

  useEffect(() => {
    if (patient && previous.current !== step) heading.current?.focus();
    previous.current = step;
  }, [patient, step]);

  useEffect(() => {
    if (portal !== 'hospital') return;
    const controller = new AbortController();
    setDirectoryError(false);
    fetch('/api/auth?directory=1', { cache: 'no-store', signal: controller.signal })
      .then(async (result) => {
        if (!result.ok) throw new Error('Directory unavailable');
        const payload = await result.json();
        setHospitals(payload.hospitals);
      })
      .catch(() => { if (!controller.signal.aborted) setDirectoryError(true); });
    return () => controller.abort();
  }, [portal, retry]);

  useEffect(() => {
    if (!resendAt) return;
    const tick = () => setSeconds(Math.max(0, Math.ceil((resendAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);

  async function submit(data: Record<string, unknown>) {
    if (pending || submitting.current) return;
    submitting.current = true;
    let redirecting = false;
    setPending(true);
    setMessage('');
    setNotice('');
    try {
      const result = await fetch('/api/auth', { method: 'POST', cache: 'no-store',
        signal: patient ? AbortSignal.timeout?.(30_000) : undefined,
        headers: { 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' }, body: JSON.stringify(data) });
      const payload = await result.json();
      if (!result.ok) {
        setMessage(payload.next === 'reconcile' ? 'Account setup could not be confirmed. Contact your authorized platform operator.'
          : payload.error ?? 'This request could not be completed. Try again.');
        return;
      }
      if (payload.next === 'dashboard') {
        window.location.assign(patient && patientIntent ? '/dashboard#' + patientIntent : '/dashboard');
        redirecting = patient;
        return;
      }
      if (payload.next === 'login') {
        window.location.replace('/login');
        redirecting = patient;
        return;
      }
      if (data.action === 'recovery-intake' && typeof payload.reference === 'string') {
        setRecoveryReference(payload.reference);
        setNotice('Give this reference to authorized hospital staff. You can still request care without account access.');
      }
      if (data.action === 'recovery-appeal') {
        setNotice('An eligible appeal will be reviewed. You can ask the hospital for help in person.');
      }
      if (data.action === 'recovery-otp' && typeof data.invitation === 'string') {
        setRecoveryProof(data.invitation);
        setStep('recovery-code');
      }
      if (payload.next === 'recovery-mfa') {
        setRecoveryProof(payload.enrollment);
        setEnrollment({ secret: payload.secret, qr: payload.qr });
        setStep('recovery-mfa');
      }
      if (payload.next === 'appointment-mfa' && typeof data.appointment === 'string') {
        setAppointment({ id: data.appointment, receipt: payload.enrollment });
        setEnrollment({ secret: payload.secret, qr: payload.qr });
        setStep('appointment-mfa');
      }
      if (payload.next === 'otp') {
        setSeconds(30);
        setResendAt(Date.now() + 30_000);
      }
      if (payload.next === 'enrollment') setEnrollment({ secret: payload.secret, qr: payload.qr });
      if (payload.next === 'profile' || payload.next === 'otp' || payload.next === 'mfa' || payload.next === 'enrollment') {
        setStep(payload.next);
      }
    } catch (error) {
      setMessage(patient && error instanceof DOMException && error.name === 'TimeoutError'
        ? 'The request timed out. Check your connection and sign in again.'
        : 'The portal could not connect. Try again.');
    } finally {
      if (!redirecting) {
        submitting.current = false;
        setPending(false);
      }
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (step === 'phone') void submit({ action: 'request-otp', phone, channel: otpChannel });
    if (step === 'otp') void submit({ action: 'verify-otp', code: form.get('code'), phone, remember });
    if (step === 'mfa' || step === 'enrollment') void submit({ action: 'verify-mfa', code: form.get('code') });
    if (step === 'appointment') void submit({ action: 'prepare-appointment-enrollment', appointment: form.get('appointment'),
      account: form.get('account'), password: form.get('credential'), invitation: form.get('invitation'), contactProof: form.get('contact') });
    if (step === 'appointment-mfa' && appointment) void submit({ action: 'confirm-appointment-enrollment',
      appointment: appointment.id, enrollment: appointment.receipt, code: form.get('code') });
    if (step === 'recovery') void submit({ action: 'recovery-otp', reference: recoveryReference, invitation: form.get('invitation') });
    if (step === 'recovery-code') void submit({ action: 'recovery-prepare', reference: recoveryReference,
      invitation: recoveryProof, code: form.get('code') });
    if (step === 'recovery-mfa') void submit({ action: 'recovery-confirm', reference: recoveryReference,
      enrollment: recoveryProof, code: form.get('code') });
    if (step === 'profile') void submit({ action: 'register', name: form.get('name'), age: Number(form.get('age')), gender: form.get('gender'), acknowledged: form.has('privacy') });
    if (step === 'begin') void submit({ action: 'begin', account: form.get('account'), credential: form.get('credential'),
      role: form.get('role'), hospital: setupId || form.get('hospital'), invitation: form.get('invitation') });
  }

  const portalName = { patient: 'Patient portal', hospital: 'Hospital portal', admin: 'Platform administration' }[portal];
  const phoneError = message === 'Enter a valid mobile number.';
  const codeError = message === 'Enter all six digits.' || message === 'We could not verify the details. Try again or use account recovery.';
  return (
    <main className={patient ? 'patient-auth' : 'min-h-screen bg-slate-50 px-4 py-4 text-[0.9375rem] text-slate-950 sm:px-6 sm:py-5'}>
      <header className="mx-auto flex max-w-5xl items-center justify-between border-b border-slate-300 pb-3">
        <a className="font-semibold tracking-tight text-slate-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700" href="/">{patient ? patientBrand ?? 'OCAIS' : portal === 'hospital' ? 'OCAIS' : 'OCAIS V2'}</a>
        <div className="flex flex-wrap items-center gap-3">{!patient && <p className="text-sm text-slate-700">{t(portalName)}</p>}<AuthLanguagePicker /></div>
      </header>
      <section className="mx-auto mt-5 max-w-md sm:mt-6" aria-labelledby="auth-heading">
        <h1 id="auth-heading" ref={heading} tabIndex={patient ? -1 : undefined} className="text-2xl font-semibold leading-tight tracking-tight">{t(titles[step])}</h1>
        {step === 'phone' && <p>{t('Use a one-time code to sign in or create a patient profile.')}</p>}
        {patient && <noscript>{(['en', 'hi', 'mr'] as const).map(language =>
          <p key={language} lang={language}>{translate(language, 'Enable JavaScript to sign in or ask hospital staff for help in person.')}</p>
        )}</noscript>}
        {step === 'otp' && <p>{t('Use the six-digit code sent to {phone}.', { phone: '•••• ' + phone.replace(/\D/gu, '').slice(-4) })}</p>}
        {step === 'mfa' && <p className="mt-3 leading-relaxed text-slate-700">{t('Open your authenticator app and enter the current six-digit code.')}</p>}
        {step === 'recovery' && <p className="mt-3 leading-relaxed text-slate-700">
          {t('Create a reference for staffed help. If you have an approved invitation, use it with your reference.')}
        </p>}
        {expired && (!patient || step === 'phone') && <p className="mt-4 text-sm text-slate-800" role="status">{t('Your session ended. Sign in again to continue.')}</p>}
        {message && <p id="auth-error" className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-900" role="alert">{t(message)}</p>}
        {notice && <p className="mt-4 text-sm text-slate-800" role="status">{t(notice)}</p>}
        <form key={step} method={patient ? 'post' : undefined} className="mt-7 space-y-5" onSubmit={onSubmit} aria-busy={pending}>
          {step === 'phone' && <>
            <label className={label}>{t('Mobile number')}
              <input className={field} value={phone} disabled={!ready || pending} aria-invalid={phoneError}
                aria-describedby={phoneError ? 'auth-error' : undefined}
                onChange={(event) => { setPhone(event.target.value); setMessage(''); }}
                type="tel" name="phone" autoComplete="tel" placeholder="+91" maxLength={32} required />
            </label>
            <label className="flex items-center gap-3 text-sm leading-relaxed text-slate-800">
              <input type="checkbox" name="remember" disabled={!ready || pending} checked={remember} onChange={(event) => setRemember(event.target.checked)} className="h-4 w-4 accent-teal-800" /> {t('Keep me signed in on this device for up to 30 days')}
            </label>
          </>}
          {(step === 'begin' || step === 'appointment') && <>
            {portal === 'hospital' && <>
              <div className={label}><label htmlFor="auth-hospital">{t('Hospital')}</label>
                <select id="auth-hospital" name="hospital" required={!setupId} defaultValue="" className={field} disabled={!hospitals}>
                  <option value="">{hospitals ? t('Select your hospital') : t('Loading hospitals')}</option>
                  {hospitals?.map((hospital) => <option key={hospital.id} value={hospital.id}>{hospital.name} · {hospital.city}</option>)}
                </select>
              </div>
              {process.env.NODE_ENV === 'development' && <>
                <label className={label}>{language==='hi'?'सेटअप शाखा आईडी':language==='mr'?'सेटअप शाखा क्रमांक':'Setup branch ID'}
                  <input className={field} value={setupId} onChange={event=>setSetupId(event.target.value.trim())} maxLength={36}/>
                </label>
                <a href="/enroll" className={link}>{language==='hi'?'प्रशासक निमंत्रण':language==='mr'?'प्रशासक निमंत्रण':'Administrator invitation'}</a>
              </>}
              {directoryError && <button className={link} type="button" onClick={() => setRetry(retry + 1)}>{t('Retry hospital directory')}</button>}
              <div className={label}><label htmlFor="auth-role">{t('Role')}</label>
                <select id="auth-role" className={field} name="role" defaultValue="doctor">
                  <option value="doctor">{t('Doctor')}</option><option value="receptionist">{t('Receptionist')}</option><option value="admin">{t('Hospital administrator')}</option>
                </select>
              </div>
            </>}
            <label className={label}>{t(portal === 'hospital' ? 'Staff account ID' : 'Administrator account ID')}
              <input name="account" className={field} autoComplete="username" required maxLength={36} />
            </label>
            <label className={label}>{t(portal === 'hospital' ? 'PIN' : 'Password')}
              <input name="credential" className={field} type={visible ? 'text' : 'password'} autoComplete={step === 'begin' ? 'current-password' : 'new-password'} maxLength={portal === 'hospital' ? 16 : 512} inputMode={portal === 'hospital' ? 'numeric' : 'text'} required />
            </label>
            <button className={link} type="button" onClick={() => setVisible(!visible)} aria-pressed={visible}>
              {t(visible ? 'Hide' : 'Show')} {t(portal === 'hospital' ? 'PIN' : 'password')}
            </button>
            {portal === 'hospital' && <details>
              <summary className="cursor-pointer text-sm text-slate-800">{t('Setting up this account for the first time?')}</summary>
              <label className={label + ' mt-3'}>{t('Enrollment invitation')}
                <input name="invitation" className={field} type="password" autoComplete="off" maxLength={43} />
              </label>
            </details>}
            {step === 'appointment' && <>
              <label className={label}>{t('Appointment case ID')}
                <input name="appointment" className={field} autoComplete="off" maxLength={36} required />
              </label>
              <label className={label}>{t('Enrollment invitation')}
                <input name="invitation" className={field} type="password" autoComplete="off" maxLength={43} required />
              </label>
              <label className={label}>{t('Contact verification code')}
                <input name="contact" className={field} type="password" autoComplete="off" maxLength={43} required />
              </label>
            </>}
          </>}
          {step === 'recovery' && <>
            <label className={label}>{t('Recovery reference')}
              <input name="reference" className={field} disabled={pending} value={recoveryReference}
                onChange={event => setRecoveryReference(event.target.value)} autoComplete="off" maxLength={43} required />
            </label>
            <label className={label}>{t('Enrollment invitation')}
              <input name="invitation" className={field} type="password" disabled={pending} autoComplete="off" maxLength={43} required />
            </label>
          </>}
          {(step === 'enrollment' || step === 'appointment-mfa' || step === 'recovery-mfa') && enrollment && <div className="space-y-3">
            {/* The QR is generated internally and rendered as an inert image. */}
            <img src={enrollment.qr} width="184" height="184" alt={t('QR code for authenticator setup')} />
            <p className="text-sm text-slate-800">{t('Manual setup key')} <code className="block break-all font-semibold">{enrollment.secret}</code></p>
          </div>}
          {(step === 'otp' || step === 'mfa' || step === 'enrollment' || step === 'appointment-mfa' ||
              step === 'recovery-code' || step === 'recovery-mfa') &&
            <label className={label}>{t('Six-digit code')}
              <input key={step} className={field + ' tabular-nums tracking-widest'} name="code" type="text" inputMode="numeric"
                disabled={patient && pending} aria-invalid={patient && codeError} aria-describedby={patient && codeError ? 'auth-error' : undefined}
                onInvalid={patient ? () => setMessage('Enter all six digits.') : undefined}
                onChange={patient ? () => setMessage('') : undefined}
                autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
            </label>}
          {step === 'profile' && <>
            <label className={label}>{t('Full name')}<input className={field} name="name" disabled={pending} autoComplete="name" minLength={2} maxLength={100} required /></label>
            <label className={label}>{t('Age')}<input className={field} name="age" disabled={pending} inputMode="numeric" type="number" min={0} max={125} step={1} required /></label>
            <label className={label}>{t('Gender')}<select className={field} name="gender" disabled={pending} defaultValue="" required>
              <option value="" disabled>{t('Select an option')}</option><option value="FEMALE">{t('Female')}</option><option value="MALE">{t('Male')}</option><option value="OTHER">{t('Other')}</option>
              <option value="PREFER_NOT_TO_SAY">{t('Prefer not to say')}</option>
            </select></label>
            <small id="gender-note">{t('“Prefer not to say” is not available yet. You can ask for help at the hospital.')}</small>
            <p>{t('OCAIS uses these details and your verified mobile number to create your profile.')} <a href="/#privacy" target="_blank" rel="noopener">{t('Privacy')}</a></p>
            <label className={label}><span>
              {language === 'hi' ? '\u092e\u0948\u0902\u0928\u0947 \u0917\u094b\u092a\u0928\u0940\u092f\u0924\u093e \u0938\u0942\u091a\u0928\u093e \u092a\u0922\u093c \u0932\u0940 \u0939\u0948\u0964' :
                language === 'mr' ? '\u092e\u0940 \u0917\u094b\u092a\u0928\u0940\u092f\u0924\u093e \u0938\u0942\u091a\u0928\u093e \u0935\u093e\u091a\u0932\u0940 \u0906\u0939\u0947.' : 'I have read the privacy notice.'}
            </span><input type="checkbox" name="privacy" required disabled={pending} /></label>
          </>}
          <button className={primary} type="submit" disabled={pending || (patient && !ready) || (portal === 'hospital' && step === 'begin' && !setupId && !hospitals?.length)}>
            {t(pending ? 'Please wait…' : step === 'phone' || step === 'recovery' ? 'Send code' : step === 'profile' ? 'Create profile'
              : step === 'begin' || step === 'appointment' ? 'Continue' : 'Verify code')}
          </button>
        </form>
        {portal === 'admin' && step === 'begin' && <button type="button" className={link + ' mt-3'} disabled={pending}
          onClick={() => { setVisible(false); setMessage(''); setStep('appointment'); }}>{t('Set up an approved account')}</button>}
        {portal === 'admin' && (step === 'appointment' || step === 'appointment-mfa') &&
          <a href="/login" className={link + ' mt-3 inline-flex items-center'}>{t('Back to sign in')}</a>}
        {patient && step === 'phone' && <button type="button" className={link + ' mt-3'} disabled={!ready || pending}
          onClick={() => { setMessage(''); setStep('recovery'); }}>{t('Get help recovering your account')}</button>}
        {step === 'recovery' && <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={link} disabled={pending}
            onClick={() => void submit({ action: 'recovery-intake' })}>{t('Create recovery reference')}</button>
          <button type="button" className={link} disabled={pending || !recoveryReference}
            onClick={() => void submit({ action: 'recovery-appeal', reference: recoveryReference })}>{t('Submit an appeal')}</button>
        </div>}
        {(step === 'recovery' || step === 'recovery-code' || step === 'recovery-mfa') &&
          <a href="/login" className={link + ' mt-3 inline-flex items-center'}>{t('Back to sign in')}</a>}
        {patient && (step === 'phone' || step === 'otp') && <label className="mt-3 block">
          {t('OTP delivery preference')}
          <select aria-label={t('OTP delivery preference')} value={otpChannel} disabled={!ready||pending} onChange={event=>setOtpChannel(event.target.value==='sms'?'sms':'whatsapp')}>
            <option value="whatsapp">{t('WhatsApp preferred (local SMS fixture)')}</option>
            <option value="sms">{t('SMS alternative')}</option>
          </select>
        </label>}
        {step === 'otp' && <div className="mt-3 flex flex-wrap justify-between gap-2">
          <button className={link + ' disabled:text-slate-600'} type="button" disabled={pending || seconds > 0}
            onClick={() => void submit({ action: 'request-otp', phone, channel: otpChannel })}>{seconds > 0 ? t('Resend in {seconds}s', { seconds }) : t('Resend code')}</button>
          <button className={link} type="button" disabled={pending} onClick={() => { setStep('phone'); setMessage(''); }}>{t('Change mobile number')}</button>
        </div>}
        <details className="mt-8 border-t border-slate-300 pt-4 text-sm leading-relaxed text-slate-800">
          <summary className="cursor-pointer font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-700">{t('Can’t sign in?')}</summary>
          {patient && <p>{t('This version uses SMS. WhatsApp with an SMS fallback is not available yet.')}</p>}
          <p className="mt-3">{portal === 'patient'
            ? t('Contact your hospital if you lost the phone or authenticator or have an existing patient record. Staff will need to verify your identity before making any changes.')
            : portal === 'admin'
              ? t('Contact the authorized platform operator through your approved recovery channel.')
              : t('Contact your hospital administrator for credential recovery and a new enrollment invitation.')}</p>
        </details>
      </section>
    </main>
  );
}
