import { createHash, randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import QRCode from 'qrcode';
import type { Receipt } from './payment-copy';
import { isId } from '@ocaise/auth';
import {
  clearCookieOptions, cookieOptions, createAuthService, createPatientPortal, createPatientRecovery, createPortalSessionStore,
  allowAuthAttempt, authKeyConfiguration, hashToken, logAuthFailure, platformEnrollment, readAuthRequest, readSessionToken, requestIp, type CookieTransport,
} from '@ocaise/auth/server';
import { createIsolatedAuthClient, getServerClient } from '@ocaise/database';
import type { StaffContextOption } from './staff-context-switcher';
import { syntheticProvider, verifyWebhook, type ProviderAttempt } from './payment-provider';
import { liveStream } from './live-stream';

export type HumanPortal = 'patient' | 'hospital' | 'admin';
const origins = { patient: 'OCAIS_PATIENT_ORIGIN', hospital: 'OCAIS_HOSPITAL_ORIGIN', admin: 'OCAIS_ADMIN_ORIGIN' } as const;
const roles = ['doctor', 'receptionist', 'admin'] as const;
const noStore = { 'Cache-Control': 'private, no-store', Pragma: 'no-cache', 'Referrer-Policy': 'no-referrer' };

function response(value: object, status = 200) {
  return NextResponse.json(value, { status, headers: noStore });
}

function transportFor(origin: string): CookieTransport {
  return process.env.NODE_ENV !== 'production' && /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/u.test(origin)
    ? 'local-http' : 'production';
}

function runtime(portal: HumanPortal) {
  const configured = process.env[origins[portal]];
  if (!configured || new URL(configured).origin !== configured ||
      (transportFor(configured) === 'production' && !configured.startsWith('https://'))) throw new Error('Missing auth origin');
  const db = getServerClient();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error('Missing Auth issuer');
  const issuer = new URL(url).origin + '/auth/v1';
  const { keyId, storageKeys, totpKeys, rateKey, rewrapProviderState } = authKeyConfiguration(process.env);
  const options = { service: db, createAuthClient: createIsolatedAuthClient, issuer, keyId, keys: storageKeys, totpKeys, rewrapProviderState };
  const auth = createAuthService({ ...options, rateLimitKey: rateKey, totpKeyId: keyId });
  const store = createPortalSessionStore(options, auth);
  return { auth, store, db, rateKey, origin: configured, transport: transportFor(configured),
    enrollment: platformEnrollment(db, totpKeys, keyId, process.env.OCAIS_PASSWORD_BLOCKLIST ?? ''),
    patient: createPatientPortal(options, store, rateKey), recovery: createPatientRecovery(options, rateKey) };
}

export async function loadPortalSession(portal: HumanPortal, header: string) {
  try {
    const { store, transport } = runtime(portal);
    const token = readSessionToken(header, portal, transport);
    return token ? await store.get(token, portal) : null;
  } catch {
    return null;
  }
}

export async function phase7dRequest(request: Request, portal: 'patient' | 'hospital') {
  try {
    const { store, origin, transport, db } = runtime(portal);
    const input = await readAuthRequest(request, origin, 24000);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, portal);
    if (!actor || !current) return response({ error: 'Sign in again' }, 401);
    if (current === 'refreshing') return response({ error: 'Retry shortly' }, 503);

    const { secret, ...command } = input;
    const raw = typeof secret === 'string' ? secret.trim().replace(/^ocais-card:/u, '') : '';
    const digest = /^[a-f0-9]{64}$/u.test(raw) ? createHash('sha256').update(raw).digest('hex') : null;
    if (portal === 'hospital') {
      if (command.action !== 'resolve' || !digest) return response({ error: 'Invalid request' }, 400);
      const result = await db.rpc('phase7d_resolve_card', { p_actor: actor, p_digest: digest });
      return result.error || !result.data ? response({ error: 'Card unavailable' }, 403) : response(result.data);
    }
    const result = await db.rpc('phase7d_patient', { p_actor: actor, p_input: { ...command, digest } });
    if (result.error || !result.data) return response({ error: 'Could not complete this request' }, 409);
    if (command.action === 'card_issue' && digest) {
      const qr = await QRCode.toDataURL('ocais-card:' + raw, { width: 240, margin: 4 });
      return response({ ...result.data, qr });
    }
    return response(result.data);
  } catch {
    return response({ error: 'Service unavailable' }, 503);
  }
}

export async function smartQueueLive(request: Request, portal: 'hospital' | 'patient') {
  try {
    const { store, origin, transport, db } = runtime(portal);
    const source = request.headers.get('origin');
    if ((source !== null && source !== origin) || request.headers.get('x-ocais-request') !== '1')
      return response({ error: 'Invalid request' }, 403);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const query = new URL(request.url).searchParams;
    const doctor = query.get('doctor');
    if (!actor || !token || (doctor && !isId(doctor))) return response({ error: 'Not authorized' }, 403);
    const fixture = process.env.NODE_ENV === 'development' && /^http:\/\/127\.0\.0\.1:\d+$/u.test(origin)
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
      ? process.env.OCAIS_7E_SYNTHETIC_KEY ?? '' : '';
    const read = async (signal: AbortSignal) => {
      const current = await store.get(token, portal);
      if (!current || current === 'refreshing' || signal.aborted) return null;
      const result = portal === 'hospital'
        ? await db.rpc('phase7g_queue', { p_actor: actor, p_input: { action: 'read', doctorId: doctor } }).abortSignal(signal)
        : await db.rpc('phase7h_patient_queue', { p_actor: actor, p_fixture_key: fixture }).abortSignal(signal);
      return result.error ? null : result.data;
    };
    if (query.get('live') === '1') return liveStream(request, read);
    const result = await read(request.signal);
    return result && typeof result === 'object' ? response(result) : response({ error: 'Queue unavailable' }, 403);
  } catch {
    return response({ error: 'Queue unavailable' }, 503);
  }
}

export async function phase7gRequest(request: Request) {
  try {
    const { store, origin, transport, db } = runtime('hospital');
    const input = await readAuthRequest(request, origin, 12000);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', 'hospital', transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, 'hospital');
    if (!actor || !current) return response({ error: 'Sign in again' }, 401);
    if (current === 'refreshing') return response({ error: 'Retry shortly' }, 503);
    const { data, error } = await db.rpc('phase7g_queue', { p_actor: actor, p_input: input });
    if (error) return response({ error: 'Confirmation unavailable' }, 503);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return response({ error: 'Action unavailable. Refresh the queue and review your access.' }, 409);
    }
    return response(data);
  } catch {
    return response({ error: 'Confirmation unavailable' }, 503);
  }
}

export async function phase7jRequest(request: Request, portal: HumanPortal) {
  try {
    const { origin,transport,store,db }=runtime(portal);
    const input=await readAuthRequest(request,origin);
    if (!input || typeof input.action!=='string') return response({error:'Invalid request'},400);
    const token=readSessionToken(request.headers.get('cookie')??'',portal,transport);
    const actor=hashToken(token);
    const current=token && await store.get(token,portal);
    if (!actor || !current || current==='refreshing') return response({error:'Unavailable'},401);
    const result=portal==='patient' ? await db.rpc('phase7j_notifications',{p_actor:actor,p_input:input})
      : input.action==='read' ? await db.rpc('phase7j_overview',{p_actor:actor,p_portal:portal}) : null;
    return result?.data && !result.error ? response(result.data as object) : response({error:'Unavailable'},403);
  } catch {return response({error:'Unavailable'},503);}
}

export async function phase7iWebhook(request: Request) {
  const fixture = process.env.OCAIS_7E_SYNTHETIC_KEY ?? '';
  const local = process.env.NODE_ENV === 'development' && /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    && /^[a-f0-9]{64}$/u.test(fixture);
  if (!local) return response({error:'Provider unavailable'},403);
  const signature = request.headers.get('x-razorpay-signature') ?? '';
  const eventId = request.headers.get('x-razorpay-event-id') ?? '';
  if (!request.body || !eventId || eventId.length>128) return response({error:'Invalid event'},400);
  const reader = request.body.getReader();
  const chunks:Uint8Array[]=[];
  let size=0;
  try {
    for (;;) {
      const chunk=await reader.read();
      if (chunk.done) break;
      size+=chunk.value.length;
      if (size>16384) { await reader.cancel(); return response({error:'Invalid event'},413); }
      chunks.push(chunk.value);
    }
    const raw=Buffer.concat(chunks);
    if (!verifyWebhook(raw,signature,fixture)) return response({error:'Invalid event'},403);
    const {data,error}=await getServerClient().rpc('phase7i_provider_event',{
      p_body:raw.toString('utf8'),p_signature:signature,p_event_id:eventId,p_fixture_key:fixture,
    });
    return error || !data ? response({error:'Event unavailable'},503) : response({accepted:true});
  } catch { return response({error:'Event unavailable'},503); }
}

export async function phase7iRequest(request: Request, portal: HumanPortal) {
  try {
    const { store, origin, transport, db } = runtime(portal);
    const input = await readAuthRequest(request, origin);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, portal);
    if (!actor || !current) return response({ error: 'Sign in again' }, 401);
    if (current === 'refreshing') return response({ error: 'Retry shortly' }, 503);
    const fixture = process.env.OCAIS_7E_SYNTHETIC_KEY ?? '';
    const local = process.env.NODE_ENV === 'development' && /^http:\/\/127\.0\.0\.1:\d+$/u.test(origin)
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
      && /^[a-f0-9]{64}$/u.test(fixture);
    const action = input.action === 'receipt_pdf' && portal !== 'admin' ? 'receipt' : input.action;
    const data = { ...input, action, fixtureKey: local ? fixture : undefined };
    if (portal === 'admin') {
      const result = await db.rpc('phase7i_finance', { p_actor: actor, p_input: data });
      if (result.error) return response({ error: 'Financial operation unavailable' }, 503);
      if (!result.data) return response({ error: 'Financial operation unavailable' }, action === 'read' ? 403 : 409);
      return response(result.data as object);
    }
    if (['simulate_capture','simulate_no_debit','simulate_uncertain'].includes(input.action)) {
      if (!local || !isId(input.intentId)) return response({ error: 'Unavailable' }, 403);
      const status = await db.rpc('phase7i_payment', { p_actor: actor, p_input: { action: 'status', intentId: input.intentId, fixtureKey: fixture } });
      const attempt = status.data as { attemptId?: string; orderRef?: string; expiresAt?: string; method?: ProviderAttempt['method'] } | null;
      if (status.error || !isId(attempt?.attemptId) || !attempt?.orderRef || !attempt.expiresAt || !attempt.method
        || !( ['upi','qr','link'] as const).includes(attempt.method)) return response({ error: 'Unavailable' }, 403);
      const provider = syntheticProvider(fixture);
      const event = provider.event({ id: attempt.attemptId,orderRef: attempt.orderRef,method: attempt.method,expiresAt:attempt.expiresAt },
        input.action === 'simulate_capture' ? 'captured' : input.action === 'simulate_no_debit' ? 'no_debit' : 'uncertain');
      if (!verifyWebhook(Buffer.from(event.body),event.signature,fixture)) return response({ error: 'Invalid evidence' }, 403);
      const result = await db.rpc('phase7i_provider_event', { p_body: event.body,p_signature:event.signature,p_event_id:event.eventId,p_fixture_key:fixture });
      return result.error || !result.data ? response({ error: 'Payment confirmation unavailable' }, 503) : response(result.data as object);
    }
    if (!local && !['read','status','receipt'].includes(action)) return response({ error: 'Provider activation unavailable' }, 403);
    const result = await db.rpc('phase7i_payment', { p_actor: actor,p_input:data });
    if (result.error || !result.data) return response({ error: 'Payment unavailable' }, 409);
    if (input.action === 'receipt_pdf') {
      const receipt = result.data as Receipt;
      if (!isId(receipt.reference)) return response({ error: 'Receipt unavailable' }, 409);
      const language = input.language === 'hi' || input.language === 'mr' ? input.language : 'en';
      const { receiptPdf } = await import('./payment-receipt');
      const file = await receiptPdf(receipt, language);
      return new NextResponse(new Uint8Array(file), { headers: {
        ...noStore, 'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="ocais-receipt-' + receipt.reference + '.pdf"',
      } });
    }
    const value = result.data as { state?:string; attemptId?:string; orderRef?:string; method?:ProviderAttempt['method']; expiresAt?:string };
    if (local && value.state==='pending' && value.orderRef && value.attemptId && value.expiresAt && value.method) {
      const prepared = await db.rpc('phase7i_payment',{p_actor:actor,p_input:{action:'order_ready',intentId:(result.data as {id:string}).id,
        attemptId:value.attemptId,fixtureKey:fixture}});
      if (prepared.error || !prepared.data) return response({error:'Provider request uncertain'},503);
      const doc = syntheticProvider(fixture).recover({id:value.attemptId,orderRef:value.orderRef,method:value.method,expiresAt:value.expiresAt});
      return response({...value,qr:await QRCode.toDataURL(doc.payload,{width:200,margin:4}),synthetic:true});
    }
    return response(result.data as object);
  } catch {
    return response({ error: 'Payment confirmation unavailable' }, 503);
  }
}

export async function phase7fRequest(request: Request, portal: 'patient' | 'hospital') {
  try {
    const { store, origin, transport, db } = runtime(portal);
    const input = await readAuthRequest(request, origin);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, portal);
    if (!actor || !current) return response({ error: 'Sign in again' }, 401);
    if (current === 'refreshing') return response({ error: 'Retry shortly' }, 503);
    const key = process.env.OCAIS_7E_SYNTHETIC_KEY;
    const fixture = portal === 'hospital' && process.env.NODE_ENV === 'development'
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(origin)
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
      && /^[a-f0-9]{64}$/u.test(key ?? '');
    if (portal === 'hospital' &&
        (['payment_status', 'pay_online', 'test_capture', 'test_no_debit', 'cash_confirm', 'upgrade'].includes(input.action)
          || !fixture && input.action === 'book' && input.paid === true)) return response({ error: 'Operation unavailable' }, 403);
    const data = { ...input, fixtureKey: fixture ? key : undefined };
    const { data: result, error } = await db.rpc(portal === 'patient' ? 'phase7f_patient' : 'phase7f_desk', {
      p_actor: actor, p_input: data,
    });
    if (error || !result || typeof result !== 'object' || Array.isArray(result)) {
      return response({ error: 'Operation unavailable' }, 403);
    }
    if (input.action === 'read' && portal === 'hospital') return response({ ...result, syntheticCheckout: fixture });
    if (input.action === 'arrival_identifier' && input.lowData !== true && typeof result.identifier === 'string') {
      const qr = await QRCode.toDataURL(result.identifier, { width: 240, margin: 4 });
      return response({ ...result, qr });
    }
    return response(result);
  } catch {
    return response({ error: 'Service unavailable' }, 503);
  }
}

export async function phase7eRequest(request: Request, portal: 'patient' | 'hospital') {
  try {
    const { origin, transport, store, db } = runtime(portal);
    const input = await readAuthRequest(request, origin);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, portal);
    if (!actor || !current) return response({ error: 'Sign in again' }, 401);
    if (current === 'refreshing') return response({ error: 'Retry shortly' }, 503);
    const actions = portal === 'patient' ? ['read', 'quote', 'reserve', 'cancel', 'release']
      : ['reservation_policy', 'disrupt'];
    if (!actions.includes(input.action)) return response({ error: 'Unavailable' }, 403);
    const fixture = process.env.OCAIS_7E_SYNTHETIC_KEY;
    const checkout = process.env.NODE_ENV === 'development' && portal === 'patient'
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(origin)
      && /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
      && /^[a-f0-9]{64}$/u.test(fixture ?? '');
    const { action } = input;
    const result = await db.rpc('phase7e_booking', {
      p_actor: actor,
      p_input: { ...input, fixtureKey: undefined },
    });
    if (result.error || !result.data) return response({ error: 'Booking unavailable' }, 409);
    return response(action === 'read' ? { ...result.data, syntheticCheckout: checkout } : result.data);
  } catch {
    return response({ error: 'Booking service unavailable' }, 503);
  }
}

export function staffContextVersion(nativeId: string) {
  return createHash('sha256').update('hospital-live:' + nativeId).digest('hex');
}

export async function hospitalLive(request: Request) {
  try {
    const { store, origin, transport } = runtime('hospital');
    const source = request.headers.get('origin');
    if ((source !== null && source !== origin) || request.headers.get('x-ocais-request') !== '1') {
      return response({ error: 'Invalid request.' }, 403);
    }
    const token = readSessionToken(request.headers.get('cookie') ?? '', 'hospital', transport);
    const query = new URL(request.url).searchParams;
    const resource = query.get('appointment');
    if (!token || query.size > 1 || (query.size === 1 && !isId(resource))) return response({ error: 'Not authorized.' }, 403);
    return liveStream(request, async (signal) => {
      const current = await store.get(token, 'hospital');
      if (current === 'refreshing') throw new Error('Refreshing live session');
      if (!current || signal.aborted) return null;
      if (!resource) return { expiresAt: current.session.expiresAt, context: staffContextVersion(current.nativeId) };
      const { data, error } = await createIsolatedAuthClient(current.tokens.accessToken)
        .rpc('read_appointment_operations', { p_appointment_id: resource }).abortSignal(signal);
      return error ? null : data;
    });
  } catch {
    return response({ error: 'Live session unavailable.' }, 503);
  }
}

export async function loadStaffContexts(header: string, identity: Pick<StaffContextOption, 'hospitalId' | 'role'>): Promise<StaffContextOption[]> {
  try {
    const { db, transport } = runtime('hospital');
    const token = readSessionToken(header, 'hospital', transport);
    const digest = token && hashToken(token);
    if (!digest) return [];
    const { data, error } = await db.rpc('list_staff_contexts', { p_token_hash: digest });
    if (error || !Array.isArray(data)) return [];
    // An existing single-assignment session has no switchable grant rows.
    // Resolve only its validated hospital's public label, never another role.
    if (data.length === 0) {
      const { data: hospital, error: lookupError } = await createIsolatedAuthClient().from('hospitals')
        .select('name').eq('id', identity.hospitalId).is('deleted_at', null).maybeSingle();
      return !lookupError && hospital?.name
        ? [{ hospitalId: identity.hospitalId, hospitalName: hospital.name, role: identity.role, active: true }]
        : [];
    }
    return data.filter((item: unknown): item is StaffContextOption => {
      if (!item || typeof item !== 'object') return false;
      const { hospitalId, hospitalName, role, active } = item as Partial<StaffContextOption>;
      return isId(hospitalId) && typeof hospitalName === 'string' && !!role && roles.includes(role) && typeof active === 'boolean';
    });
  } catch {
    return [];
  }
}

function setState(res: NextResponse, portal: HumanPortal, transport: CookieTransport, type: 'challenge' | 'session', value: string, expires: Date) {
  const { name, options } = cookieOptions(portal, expires, transport);
  res.cookies.set(type === 'session' ? name : name + '-challenge', value, options);
}

function clearState(res: NextResponse, portal: HumanPortal, transport: CookieTransport, type: 'challenge' | 'session') {
  const { name, options } = clearCookieOptions(portal, transport);
  res.cookies.set(type === 'session' ? name : name + '-challenge', '', options);
}

function challengeFrom(request: Request, portal: HumanPortal, transport: CookieTransport) {
  const header = request.headers.get('cookie') ?? '';
  const { name } = cookieOptions(portal, new Date(0), transport);
  const prefix = name + '-challenge=';
  const matches = header.split(';').map((pair) => pair.trimStart()).filter((pair) => pair.startsWith(prefix));
  const value = matches.length === 1 ? matches[0]?.slice(prefix.length) : undefined;
  return value && hashToken(value) ? value : null;
}

function completed(portal: HumanPortal, transport: CookieTransport, state: { token: string; expires: Date }) {
  const res = response({ next: 'dashboard' });
  setState(res, portal, transport, 'session', state.token, state.expires);
  clearState(res, portal, transport, 'challenge');
  return res;
}

export async function portalAuthGet(request: Request, portal: HumanPortal) {
  if (portal === 'hospital' && new URL(request.url).searchParams.get('directory') === '1') {
    try {
      const { data, error } = await createIsolatedAuthClient().from('hospitals')
        .select('id, name, city').is('deleted_at', null).order('name').limit(250);
      return error ? response({ error: 'Hospital directory unavailable.' }, 503) : response({ hospitals: data });
    } catch {
      return response({ error: 'Hospital directory unavailable.' }, 503);
    }
  }
  if (portal === 'patient' && new URL(request.url).searchParams.get('factors') === '1') {
    try {
      const { store, transport } = runtime(portal);
      const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
      return token && await store.get(token, portal)
        ? response({ factors: await store.listPatientFactors(token) })
        : response({ error: 'Sign in to continue.' }, 401);
    } catch {
      return response({ error: 'Authenticator settings unavailable.' }, 503);
    }
  }
  const current = await loadPortalSession(portal, request.headers.get('cookie') ?? '');
  if (current === 'refreshing') return response({ error: 'Session refresh in progress. Try again.' }, 503);
  return current ? response({ session: current.session }) : response({ error: 'Sign in to continue.' }, 401);
}

export async function portalAuthPost(request: Request, portal: HumanPortal) {
  const denied = () => response({ error: 'We could not verify the details. Try again or use account recovery.' }, 401);
  try {
    const { auth, origin, transport, patient, store, db, rateKey, enrollment, recovery } = runtime(portal);
    const input = await readAuthRequest(request, origin);
    if (!input) return response({ error: 'Invalid authentication request.' }, 403);
    const sessionToken = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    if (portal !== 'patient' && input.action === 'request-patient-recovery') {
      const actor = hashToken(sessionToken);
      const reference = hashToken(input.reference);
      const operation = input.operation;
      if (!actor || !reference || !isId(input.patient) || !isId(input.evidence) || !isId(input.corroboration) ||
          (input.method !== 'attended' && input.method !== 'remote') ||
          (portal === 'admin' && operation !== 'contain' && operation !== 'replace_factor') ||
          (portal === 'hospital' && (operation !== 'historical_disposition' || !isId(input.hospital) || !isId(input.appointment)))) return denied();
      const result = await db.rpc('request_patient_recovery', {
        p_actor_hash: actor, p_intake_hash: reference, p_patient: input.patient, p_action: operation,
        p_hospital: portal === 'hospital' ? input.hospital : null, p_appointment: portal === 'hospital' ? input.appointment : null,
        p_method: input.method, p_evidence: input.evidence, p_corroboration: input.corroboration,
      });
      return !result.error && isId(result.data) ? response({ caseId: result.data }) : denied();
    }
    if (portal !== 'patient' && (input.action === 'review-patient-recovery' ||
        input.action === 'execute-patient-recovery' || input.action === 'revoke-patient-recovery')) {
      const actor = hashToken(sessionToken);
      if (!actor || !isId(input.caseId)) return denied();
      const proof = { p_actor_hash: actor, p_case: input.caseId };
      if (input.action === 'review-patient-recovery') {
        const revision = input.revision;
        const decision = input.decision;
        if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 1 || revision > 2147483647 ||
            (decision !== 'approve' && decision !== 'reject' && decision !== 'dispute')) return denied();
        const result = await db.rpc('review_patient_recovery', { ...proof, p_revision: revision, p_decision: decision });
        return !result.error && result.data === true ? response({ recorded: true }) : denied();
      }
      if (input.action === 'execute-patient-recovery' && !isId(input.execution)) return denied();
      const result = input.action === 'execute-patient-recovery'
        ? await db.rpc('execute_patient_recovery', { ...proof, p_execution: input.execution })
        : await db.rpc('revoke_patient_recovery', proof);
      return !result.error && result.data === true ? response({ recorded: true }) : denied();
    }
    if (portal === 'admin' && (input.action === 'prepare-appointment-enrollment' || input.action === 'confirm-appointment-enrollment')) {
      const ip = requestIp(request, transport === 'local-http', process.env.OCAIS_AUTH_IP_HEADER);
      const proof = hashToken(input.action === 'prepare-appointment-enrollment' ? input.invitation : input.enrollment);
      if (!isId(input.appointment) || !ip || !proof ||
          !await allowAuthAttempt(db, rateKey, 'platformEnrollment', proof, ip)) return denied();
      if (input.action === 'prepare-appointment-enrollment') {
        if (!isId(input.account)) return denied();
        const setup = await enrollment.prepare(input.appointment, input.account, input.invitation, input.contactProof, input.password);
        if (!setup) return denied();
        const secret = new URL(setup.uri).searchParams.get('secret');
        return response({ next: 'appointment-mfa', enrollment: setup.enrollment, secret,
          qr: await QRCode.toDataURL(setup.uri, { margin: 2, width: 220 }) });
      }
      const outcome = await enrollment.confirm(input.appointment, input.enrollment, input.code);
      if (outcome === 'pending') return response({ next: 'reconcile' }, 409);
      return outcome === 'activated' ? response({ next: 'login' }) : denied();
    }

    if (portal === 'admin' && input.action === 'request-appointment') {
      const proof = hashToken(sessionToken);
      if (!proof || !isId(input.nominee) || !isId(input.evidence)) return denied();
      const result = await db.rpc('request_platform_appointment', {
        p_actor_hash: proof, p_nominee: input.nominee, p_evidence: input.evidence,
      });
      return !result.error && isId(result.data) ? response({ appointment: result.data }) : denied();
    }
    if (portal === 'admin' && (input.action === 'review-appointment' || input.action === 'revise-appointment')) {
      const proof = hashToken(sessionToken);
      if (!proof || !isId(input.appointment)) return denied();
      if (input.action === 'review-appointment') {
        if (typeof input.revision !== 'number' || !Number.isInteger(input.revision) ||
            input.revision < 1 || input.revision > 2147483647 || typeof input.approve !== 'boolean') return denied();
        const result = await db.rpc('review_platform_appointment', {
          p_actor_hash: proof, p_case: input.appointment, p_revision: input.revision, p_approve: input.approve,
        });
        return !result.error && result.data === true ? response({ recorded: true }) : denied();
      }
      if (input.evidence !== null && !isId(input.evidence)) return denied();
      const result = await db.rpc('revise_platform_appointment', {
        p_actor_hash: proof, p_case: input.appointment, p_evidence: input.evidence,
      });
      return !result.error && result.data === true ? response({ recorded: true }) : denied();
    }
    async function signedIn(state: { token: string; expires: Date }) {
      const active = await auth.getSession(state.token, portal);
      if (!active) return denied();
      const identity = active.identity;
      const actorId = 'staffId' in identity ? identity.staffId
        : identity.role === 'patient' ? identity.patientId : identity.role === 'superadmin' ? identity.operatorId : undefined;
      await auth.recordAudit({ action: 'session_created', role: identity.role, requestId: randomUUID(),
        ...(actorId && { actorId }), ...('hospitalId' in identity && { hospitalId: identity.hospitalId }),
      }).catch(() => logAuthFailure(portal, 'login_audit_failed'));
      return completed(portal, transport, state);
    }

    if (input.action === 'logout' || (portal === 'hospital' && input.action === 'lock')) {
      if (sessionToken) {
        const current = await store.get(sessionToken, portal);
        if (input.action === 'logout' && current && current !== 'refreshing') {
          await db.auth.admin.signOut(current.tokens.accessToken, 'local').catch(() => {});
        }
        await auth.revokeSession(sessionToken, portal);
        await auth.recordAudit({ action: 'session_revoked', role: current && current !== 'refreshing' ? current.session.identity.role : 'unknown',
          requestId: randomUUID() }).catch(() => logAuthFailure(portal, 'logout_audit_failed'));
      }
      const res = response({ next: 'login' });
      clearState(res, portal, transport, 'session');
      clearState(res, portal, transport, 'challenge');
      return res;
    }

    if (portal === 'hospital' && input.action === 'record-activity') {
      const digest = sessionToken && hashToken(sessionToken);
      if (!sessionToken || !digest) return denied();
      const current = await store.get(sessionToken, portal);
      if (current === 'refreshing') return response({ error: 'Session refresh in progress. Try again.' }, 503);
      if (!current || input.context !== staffContextVersion(current.nativeId)) return denied();
      const { data, error } = await db.rpc('record_staff_activity', { p_token_hash: digest });
      return !error && data === true ? response({ ok: true }) : denied();
    }

    const ip = requestIp(request, transport === 'local-http', process.env.OCAIS_AUTH_IP_HEADER);
    if (!ip) return response({ error: 'Authentication is temporarily unavailable.' }, 503);
    if ((portal === 'hospital' && (input.action === 'manage-station' || input.action === 'appointment-operations')) ||
        (portal !== 'patient' && input.action === 'hospital-operations') ||
        (portal === 'patient' && input.action === 'mint-station-identifier')) {
      if (!sessionToken || !isId(input.resource)) return denied();
      const current = await store.get(sessionToken, portal);
      if (!current || current === 'refreshing') return denied();
      // Use the caller's exact signed session, not the service-role database.
      const scoped = createIsolatedAuthClient(current.tokens.accessToken);
      if (input.action === 'manage-station') {
        if (input.operation !== 'enroll' && input.operation !== 'renew' && input.operation !== 'revoke') return denied();
        const result = await scoped.rpc('manage_station_lease', { p_device_id: input.resource, p_action: input.operation });
        return result.error || !result.data ? denied() : response({ result: result.data });
      }
      const result = input.action === 'hospital-operations'
        ? await scoped.rpc('read_hospital_operations', { p_hospital_id: input.resource })
        : input.action === 'appointment-operations'
          ? await scoped.rpc('read_appointment_operations', { p_appointment_id: input.resource })
          : await scoped.rpc('mint_station_identifier', { p_appointment_id: input.resource });
      return result.error || !result.data ? denied() : response({ result: result.data });
    }
    if (portal === 'hospital' && input.action === 'switch-context') {
      const role = roles.find((candidate) => candidate === input.role);
      if (!sessionToken || !isId(input.hospital) || !role) return denied();
      const state = await store.switchStaff(sessionToken, { hospitalId: input.hospital, role }, ip);
      // The previous cookie is never rebound to the selected scope.
      return state ? completed(portal, transport, state) : denied();
    }
    if (portal === 'patient') {
      if (input.action === 'recovery-intake') {
        const reference = await recovery.intake(ip);
        return reference ? response({ reference }, 202) : response({ error: 'This request could not be completed. Try again.' }, 429);
      }
      if (input.action === 'recovery-appeal' || input.action === 'recovery-status' || input.action === 'recovery-otp') {
        if (input.action === 'recovery-appeal') await recovery.appeal(input.reference, ip);
        if (input.action === 'recovery-otp') await recovery.requestOtp(input.reference, input.invitation, ip);
        return response({ received: true }, 202);
      }
      if (input.action === 'recovery-prepare') {
        const setup = await recovery.prepare(input.reference, input.invitation, input.code, ip);
        if (!setup) return denied();
        return response({ next: 'recovery-mfa', enrollment: setup.enrollment,
          secret: new URL(setup.uri).searchParams.get('secret'),
          qr: await QRCode.toDataURL(setup.uri, { margin: 2, width: 220 }) });
      }
      if (input.action === 'recovery-confirm') {
        return await recovery.confirm(input.reference, input.enrollment, input.code, ip)
          ? response({ next: 'login' }) : denied();
      }
      if (input.action === 'enroll-factor' || input.action === 'verify-factor' || input.action === 'remove-factor') {
        if (!sessionToken) return denied();
        const active = await store.get(sessionToken, portal);
        if (!active || active === 'refreshing' || active.session.identity.role !== 'patient' ||
            !await allowAuthAttempt(db, rateKey, 'patientMfaSettings', active.session.identity.authUserId, ip)) return denied();
        const action = input.action === 'enroll-factor' ? 'enroll' : input.action === 'verify-factor' ? 'verify' : 'remove';
        const result = await store.changePatientFactor(sessionToken, action,
          isId(input.factor) ? input.factor : undefined, typeof input.code === 'string' ? input.code : undefined);
        if (!result) return denied();
        if (result.kind === 'setup') return response({
          factor: result.factorId, secret: result.secret, qr: await QRCode.toDataURL(result.uri, { margin: 2, width: 220 }),
        });
        if (result.kind === 'removed') {
          const res = response({ next: 'login' });
          clearState(res, portal, transport, 'session');
          return res;
        }
        return response({ verified: true });
      }
      if (input.action === 'request-otp') return await patient.requestOtp(input.phone, ip, input.channel ?? "whatsapp")
        ? response({ next: 'otp' })
        : response({ error: 'Enter a valid mobile number.' }, 400);
      if (input.action === 'verify-otp') {
        const attempt = await patient.verifyOtp(input.phone, input.code, input.remember === true, ip);
        if (!attempt?.result) return denied();
        if (attempt.result.next === 'dashboard') return signedIn(attempt.result);
        const res = response({ next: attempt.result.next });
        setState(res, portal, transport, 'challenge', attempt.token, new Date(Date.now() + 300_000));
        return res;
      }
      const token = challengeFrom(request, portal, transport);
      if (!token) return denied();
      if (input.action === 'verify-mfa') {
        const result = await patient.verifyMfa(token, input.code, ip);
        if (!result || result.next === 'mfa') return denied();
        return result.next === 'dashboard' ? signedIn(result) : response({ next: 'profile' });
      }
      if (input.action === 'register' && typeof input.name === 'string' && input.name.trim().length >= 2 &&
          input.name.trim().length <= 100 && !/[\p{Cc}\p{Cs}]/u.test(input.name) &&
          typeof input.age === 'number' && Number.isInteger(input.age) && input.age >= 0 && input.age <= 125 &&
          input.acknowledged === true &&
          (input.gender === 'MALE' || input.gender === 'FEMALE' || input.gender === 'OTHER' || input.gender === 'PREFER_NOT_TO_SAY')) {
        const result = await patient.complete(token, { name: input.name, age: input.age, gender: input.gender, acknowledged: true });
        if (result?.next === 'dashboard') return signedIn(result);
        return response({ error: 'We could not create this profile. Contact the hospital if you have an existing record.' }, 409);
      }
      return denied();
    }

    if (input.action === 'begin' && isId(input.account) && typeof input.credential === 'string' && input.credential.length <= 512) {
      const role = roles.find((candidate) => candidate === input.role);
      if (portal === 'hospital' && (!isId(input.hospital) || !role)) return denied();
      const scope = portal === 'hospital' && isId(input.hospital) && role
        ? { hospitalId: input.hospital, role } : undefined;
      const token = await auth.beginOperatorChallenge(portal, input.account, input.credential, ip, scope);
      if (!token) return denied();
      let res = response({ next: 'mfa' });
      if (portal === 'hospital' && typeof input.invitation === 'string' && input.invitation.length > 0) {
        const setup = await auth.prepareOperatorEnrollment(portal, token, input.invitation);
        if (!setup) return denied();
        const secret = new URL(setup.uri).searchParams.get('secret');
        if (!secret) return denied();
        res = response({ next: 'enrollment', secret, qr: await QRCode.toDataURL(setup.uri, { margin: 2, width: 220 }) });
      }
      setState(res, portal, transport, 'challenge', token, new Date(Date.now() + 300_000));
      return res;
    }

    const challenge = challengeFrom(request, portal, transport);
    if (input.action === 'verify-mfa' && challenge && typeof input.code === 'string') {
      const next = await auth.completeOperatorChallenge(portal, challenge, input.code, ip);
      if (!next) return denied();
      if (!await store.save(next.token, portal, next)) {
        await auth.revokeSession(next.token, portal);
        return response({ error: 'Sign-in was interrupted. Start again.' }, 503);
      }
      return signedIn(next);
    }
    return denied();
  } catch {
    logAuthFailure(portal, 'request_failed');
    return response({ error: 'Authentication is temporarily unavailable.' }, 503);
  }
}

export async function phase7kRequest(request: Request, portal: HumanPortal) {
  try {
    const { origin, transport, store, db } = runtime(portal);
    const input = await readAuthRequest(request, origin, 8192);
    if (!input || typeof input.action !== 'string') return response({ error: 'Invalid request' }, 400);
    const token = readSessionToken(request.headers.get('cookie') ?? '', portal, transport);
    const actor = hashToken(token);
    const current = token && await store.get(token, portal);
    if (!actor || !current || current === 'refreshing') return response({ error: 'Unavailable' }, 401);
    if (input.action === 'read') {
      const { data, error } = await db.rpc('phase7k_report', { p_actor: actor, p_portal: portal, p_input: input });
      return data && !error ? response(data as object) : response({ error: 'Report unavailable' }, 403);
    }
    if (input.action === 'notice') {
      if (!input.notice || typeof input.notice !== 'object' || Array.isArray(input.notice)) return response({ error: 'Invalid request' }, 400);
      const { data, error } = await db.rpc('phase7k_notices', { p_actor: actor, p_portal: portal, p_input: input.notice });
      return data && !error ? response({ notice: data }) : response({ error: 'Notice unavailable' }, 403);
    }
    if (!['request', 'generate', 'download'].includes(input.action)) return response({ error: 'Invalid request' }, 400);
    const localFixture = process.env.NODE_ENV === 'development' &&
      /^http:\/\/127\.0\.0\.1:\d+$/u.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? '') &&
      /^[a-f0-9]{64}$/u.test(process.env.OCAIS_7E_SYNTHETIC_KEY ?? '');
    const { data, error } = await db.rpc('phase7k_export', { p_actor: actor, p_portal: portal, p_input: { ...input, localFixture } });
    if (!data || error) return response({ error: 'Export unavailable' }, 403);
    if (input.action !== 'download') return response(data as object);
    const { snapshot, format, language, generatedAt } = data as unknown as {
      snapshot: import('./report-copy').ReportData; format: 'pdf' | 'csv' | 'xlsx';
      language: import('./report-copy').ReportLanguage; generatedAt: string;
    };
    const { reportRows } = await import('./report-copy');
    const rows = reportRows(snapshot, language, generatedAt);
    const { csvReport, xlsxReport } = await import('./report-files');
    const { unicodePdf } = await import('./payment-receipt');
    const content = format === 'csv' ? csvReport(rows) : format === 'xlsx' ? xlsxReport(rows)
      : await unicodePdf(String(rows[0][0]), language, rows.map(row => row.join(' · ')));
    const contentTypes = {
      csv: 'text/csv; charset=utf-8', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      pdf: 'application/pdf',
    } as const;
    return new Response(typeof content === 'string' ? content : new Uint8Array(content), {
      headers: { ...noStore, 'X-Content-Type-Options': 'nosniff', 'Content-Type': contentTypes[format],
        'Content-Disposition': 'attachment; filename="ocais-report.' + format + '"' },
    });
  } catch {
    return response({ error: 'Unavailable' }, 503);
  }
}

export async function phase7kStationNotices(request: Request, portal: 'scan' | 'display') {
  try {
    const language = new URL(request.url).searchParams.get('language') ?? 'en';
    const device = request.headers.get('x-ocais-device');
    const credential = /^Bearer ([0-9a-f]{64})$/u.exec(request.headers.get('authorization') ?? '')?.[1];
    const db = getServerClient();
    const { data, error } = await db.rpc('phase7k_notices', { p_actor: '', p_portal: portal, p_input: {action:'active', language,
      ...(isId(device) && credential ? {device, credential} : {})} });
    return error || !data ? response({ notice: [] }, 503) : response({ notice: data });
  } catch {
    return response({ notice: [] }, 503);
  }
}
