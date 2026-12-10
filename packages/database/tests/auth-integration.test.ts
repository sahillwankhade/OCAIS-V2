import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { isolatedAuthFetch } from '../src';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthService } from '../../auth/src/service';
import { createTotp, decryptTotp, encryptTotp } from '../../auth/src/totp';
import { createPatientPortal } from '../../auth/src/patient-portal';
import { createPortalSessionStore } from '../../auth/src/portal-session';
import { hashToken } from '../../auth/src/sessions';
import { hashPassword, hashPin } from '../../auth/src/credentials';

function localKeys() {
  const env = process.env;
  if (env.OCAIS_TEST_SUPABASE_URL && env.OCAIS_TEST_ANON_KEY && env.OCAIS_TEST_SERVICE_KEY) {
    return { API_URL: env.OCAIS_TEST_SUPABASE_URL, ANON_KEY: env.OCAIS_TEST_ANON_KEY, SERVICE_ROLE_KEY: env.OCAIS_TEST_SERVICE_KEY };
  }
  return JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }));
}

const keys = localKeys();
if (!/^http:\/\/127\.0\.0\.1:\d+$/u.test(keys.API_URL)) throw new Error('Authentication tests require localhost Supabase');
const options = { auth: { autoRefreshToken: false, persistSession: false } };
const publicClient = () => createClient(keys.API_URL, keys.ANON_KEY, options);
const database = createClient(keys.API_URL, keys.SERVICE_ROLE_KEY, options);
const key = randomBytes(32);
const auth = createAuthService({
  service: database,
  issuer: keys.API_URL + '/auth/v1',
  createAuthClient: publicClient,
  rateLimitKey: randomBytes(32),
  totpKeys: { test: key },
});

const staffId = randomUUID();
const scan = randomUUID();
const display = randomUUID();
const foreignDevice = randomUUID();
const revocableDevice = randomUUID();
const inconsistentDevice = randomUUID();
const stationDoctor = randomUUID();
const foreignDoctor = randomUUID();
const stationAppointment = randomUUID();
const unrelatedAppointment = randomUUID();
const familyAppointment = randomUUID();
const externalPatient = randomUUID();
const familyMember = randomUUID();
const patientPayment = randomUUID();
const unrelatedPayment = randomUUID();
let scanCredential: string;
let displayCredential: string;
const staffEmail = 'hospital-' + staffId + '@staff.ocais.invalid';
const factorId = randomUUID();
const own = randomUUID();
const other = randomUUID();
const pin = '58293741';
const secret = createTotp('Synthetic hospital operator').secret;
let staffUser: string;
let patientUser: string | undefined;

function asBearer(access: string) {
  return createClient(keys.API_URL, keys.ANON_KEY, { ...options,
    global: { headers: { Authorization: 'Bearer ' + access } } });
}

function totpCode(factorSecret = secret, timestamp = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(factorSecret, 'hex')).update(counter).digest();
  const offset = hmac.at(-1)! & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function updateHospital(bearer: string, hospitalId: string) {
  return fetch(keys.API_URL + '/rest/v1/hospitals?select=id&id=eq.' + hospitalId, {
    method: 'PATCH',
    headers: { apikey: keys.ANON_KEY, Authorization: 'Bearer ' + bearer,
      'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ opening_time: '08:15' }),
  });
}

beforeAll(async () => {
  const user = await database.auth.admin.createUser({
    email: staffEmail, password: randomBytes(32).toString('base64url'), email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
  });
  expect(user.error).toBeNull();
  staffUser = user.data.user!.id;
  const hospital = { name: 'Synthetic', address: 'Fixture', city: 'Fixture', state: 'Fixture',
    pincode: '000000', phone: '0000000000', email: 'fixture@example.test', timezone: 'UTC' };
  const { error: hospitalsError } = await database.from('hospitals').insert([{ id: own, ...hospital }, { id: other, ...hospital }]);
  expect(hospitalsError).toBeNull();
  const doctor = { full_name: 'Synthetic station doctor', specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'S-01' };
  expect((await database.from('doctors').insert([
    { id: stationDoctor, hospital_id: own, ...doctor }, { id: foreignDoctor, hospital_id: other, ...doctor },
  ])).error).toBeNull();
  expect((await database.from('hospital_devices').insert([
    { device_id: scan, hospital_id: own, doctor_id: stationDoctor, device_type: 'SCAN' },
    { device_id: display, hospital_id: own, doctor_id: stationDoctor, device_type: 'DISPLAY' },
    { device_id: foreignDevice, hospital_id: other, doctor_id: foreignDoctor, device_type: 'DISPLAY' },
    { device_id: revocableDevice, hospital_id: own, doctor_id: stationDoctor, device_type: 'DISPLAY' },
    { device_id: inconsistentDevice, hospital_id: own, doctor_id: foreignDoctor, device_type: 'DISPLAY' },
  ])).error).toBeNull();
  const { error: staffError } = await database.from('staff_accounts').insert({
    id: staffId, hospital_id: own, role: 'admin', full_name: 'Synthetic operator',
    pin_hash: await hashPin(pin), auth_user_id: staffUser,
  });
  expect(staffError).toBeNull();
  const { error: factorError } = await database.from('auth_factors').insert({
    id: factorId, portal: 'hospital', account_id: staffId, encrypted_secret: encryptTotp(secret, factorId, 'test', key),
  });
  expect(factorError).toBeNull();
}, 30_000);

afterAll(async () => {
  await database.from('payments').delete().in('id', [patientPayment, unrelatedPayment]);
  await database.from('appointments').delete().in('id', [stationAppointment, unrelatedAppointment, familyAppointment]);
  await database.from('family_members').delete().eq('id', familyMember);
  await database.from('patients').delete().eq('id', externalPatient);
  await database.rpc('invalidate_operator_sessions', { p_account_id: staffId, p_portal: 'hospital', p_reset_mfa: true });
  // Retain the synthetic device enrollment audit anchors; disable their issuer.
  await database.from('staff_accounts').update({ disabled_at: new Date().toISOString() }).eq('id', staffId);
  if (patientUser) {
    await database.from('patients').delete().eq('user_id', patientUser);
    await database.auth.admin.deleteUser(patientUser);
  }
});

describe('native Auth and application session binding', () => {
  it('requires MFA and uses only the bound signed session for hospital policy decisions and logout', async () => {
    const ip = '192.0.2.24';
    const challenge = await auth.beginOperatorChallenge('hospital', staffId, pin, ip);
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await auth.getSession(challenge!, 'hospital')).toBeNull();
    expect(await auth.completeOperatorChallenge('hospital', challenge!, 'abcdef', ip)).toBeNull();
    const code = totpCode();
    const results = await Promise.all([
      auth.completeOperatorChallenge('hospital', challenge!, code, ip),
      auth.completeOperatorChallenge('hospital', challenge!, code, ip),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    const session = results.find((result) => result !== null)!;
    const staffClocks = async () => (await database.from('app_sessions')
      .select('created_at,last_active_at,expires_at').eq('token_hash', hashToken(session.token)).single()).data!;
    const clocks = await staffClocks();
    expect(Date.parse(clocks.expires_at) - Date.parse(clocks.created_at)).toBe(16 * 60 * 60_000);
    await database.from('app_sessions').update({ last_active_at: new Date(Date.now() - 30 * 60_000).toISOString() })
      .eq('token_hash', hashToken(session.token));
    const idle = await staffClocks();
    expect(await auth.getSession(session.token, 'hospital')).not.toBeNull();
    expect(await staffClocks()).toEqual(idle);
    expect((await asBearer(session.accessToken).rpc('record_staff_activity', { p_token_hash: hashToken(session.token) })).error).not.toBeNull();
    expect((await database.rpc('record_staff_activity', { p_token_hash: hashToken(session.token) })).data).toBe(true);
    expect(Date.parse((await staffClocks()).last_active_at)).toBeGreaterThan(Date.parse(idle.last_active_at));
    expect(await auth.getSession(session.token, 'admin')).toBeNull();
    expect(await auth.getSession(session.token, 'hospital')).toMatchObject({
      identity: { role: 'admin', hospitalId: own, staffId }, portal: 'hospital',
    });
    const stored = await database.from('app_sessions').select('token_hash').eq('staff_id', staffId).single();
    expect(stored.data?.token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.data?.token_hash).not.toBe(session.token);

    const same = await updateHospital(session.accessToken, own);
    expect(same.status).toBe(200);
    expect(await same.json()).toHaveLength(1);
    const denied = await updateHospital(session.accessToken, other);
    expect(denied.status).toBe(200);
    expect(await denied.json()).toEqual([]);
    expect((await updateHospital('invalid-bearer', own)).status).toBe(401);
    const caller = asBearer(session.accessToken);
    expect((await caller.from('patients').select('id')).data).toEqual([]);
    expect((await caller.from('appointments').select('notes').limit(1)).error?.code).toBe('42501');
    expect((await caller.from('payments').update({ status: 'PAID' }).eq('id', randomUUID())).error?.code).toBe('42501');
    expect((await caller.from('hospital_devices').select('device_id')).error?.code).toBe('42501');
    expect((await caller.rpc('manage_station_lease', { p_device_id: foreignDevice, p_action: 'enroll' })).data).toBeNull();
    expect((await caller.rpc('manage_station_lease', { p_device_id: inconsistentDevice, p_action: 'enroll' })).data).toBeNull();
    const revocable = await caller.rpc('manage_station_lease', { p_device_id: revocableDevice, p_action: 'enroll' });
    expect(revocable.error).toBeNull();
    const revokedDeviceParams = { p_device_id: revocableDevice, p_credential: revocable.data?.credential };
    expect(Boolean((await database.rpc('read_station_display', revokedDeviceParams)).data)).toBe(true);
    expect((await caller.rpc('manage_station_lease', { p_device_id: revocableDevice, p_action: 'revoke' })).data?.revoked).toBe(true);
    expect((await database.rpc('read_station_display', revokedDeviceParams)).data).toBeNull();
    expect((await caller.rpc('manage_station_lease', { p_device_id: revocableDevice, p_action: 'renew' })).data === null).toBe(true);
    const [scanEnrollment, displayEnrollment] = await Promise.all([
      caller.rpc('manage_station_lease', { p_device_id: scan, p_action: 'enroll' }),
      caller.rpc('manage_station_lease', { p_device_id: display, p_action: 'enroll' }),
    ]);
    expect(scanEnrollment.error).toBeNull();
    expect(displayEnrollment.error).toBeNull();
    scanCredential = scanEnrollment.data?.credential;
    displayCredential = displayEnrollment.data?.credential;
    expect(typeof scanCredential === 'string' && scanCredential.length === 64).toBe(true);
    expect(typeof displayCredential === 'string' && displayCredential.length === 64).toBe(true);
    expect((await caller.rpc('manage_station_lease', { p_device_id: display, p_action: 'enroll' })).data === null).toBe(true);
    const renewed = await caller.rpc('manage_station_lease', { p_device_id: display, p_action: 'renew' });
    expect(renewed.error).toBeNull();
    expect(typeof renewed.data?.credential === 'string' && renewed.data.credential !== displayCredential).toBe(true);
    expect((await database.rpc('read_station_display', { p_device_id: display, p_credential: displayCredential })).data).toBeNull();
    displayCredential = renewed.data.credential;

    const link = await database.auth.admin.generateLink({ email: staffEmail, type: 'magiclink' });
    expect(link.error).toBeNull();
    const unbound = await publicClient().auth.verifyOtp({ token_hash: link.data.properties!.hashed_token, type: 'magiclink' });
    expect(unbound.error).toBeNull();
    const boundProof = await publicClient().auth.getClaims(session.accessToken);
    const freshProof = await publicClient().auth.getClaims(unbound.data.session!.access_token);
    expect(boundProof.error).toBeNull();
    expect(freshProof.error).toBeNull();
    expect(freshProof.data?.claims.sub).toBe(boundProof.data?.claims.sub);
    expect(freshProof.data?.claims.session_id).toBeTruthy();
    expect(freshProof.data?.claims.session_id).not.toBe(boundProof.data?.claims.session_id);
    const unboundWrite = await updateHospital(unbound.data.session!.access_token, own);
    expect(await unboundWrite.json()).toEqual([]);
    expect((await asBearer(unbound.data.session!.access_token).rpc('manage_station_lease', {
      p_device_id: display, p_action: 'renew',
    })).data === null).toBe(true);

    const recoveryTarget = randomUUID();
    try {
      expect((await database.from('staff_accounts').insert({
        id: recoveryTarget, hospital_id: own, full_name: 'Synthetic recovery target',
        role: 'receptionist', pin_hash: 'pending_phase_5',
      })).error).toBeNull();
      const targetFactor = randomUUID();
      expect((await database.from('auth_factors').insert({
        id: targetFactor, portal: 'hospital', account_id: recoveryTarget,
        encrypted_secret: encryptTotp(secret, targetFactor, 'test', key),
      })).error).toBeNull();
      const invite = () => randomBytes(32).toString('hex');
      const lostInvite = invite();
      const replacementInvite = invite();
      const params = (invitation: string) => ({
        p_actor_session_hash: hashToken(session.token), p_target_id: recoveryTarget,
        p_new_hash: null, p_invitation_hash: invitation, p_request_id: randomUUID(),
      });
      const faultedRecovery = (commit: boolean) => createClient(keys.API_URL, keys.SERVICE_ROLE_KEY, {
        ...options, global: { fetch: async (input, init) => {
          if (new URL(String(input)).pathname !== '/rest/v1/rpc/reset_hospital_operator') return fetch(input, init);
          if (commit) {
            const committed = await fetch(input, init);
            if (!committed.ok || await committed.json() !== true) throw new Error('Synthetic recovery did not commit');
          }
          return new Response('{}', { status: 502 });
        } },
      });
      const currentInvitation = () => database.from('auth_operator_invitations').select('token_hash')
        .eq('portal', 'hospital').eq('account_id', recoveryTarget).maybeSingle();
      expect((await faultedRecovery(false).rpc('reset_hospital_operator', params(invite()))).error).not.toBeNull();
      expect(Boolean((await database.from('auth_factors').select('id').eq('id', targetFactor).maybeSingle()).data))
        .toBe(true);
      expect((await currentInvitation()).data).toBeNull();
      expect((await faultedRecovery(true).rpc('reset_hospital_operator', params(lostInvite))).error).not.toBeNull();
      expect((await database.from('auth_factors').select('id').eq('id', targetFactor).maybeSingle()).data).toBeNull();
      expect((await currentInvitation()).data?.token_hash === lostInvite).toBe(true);
      const retried = await database.rpc('reset_hospital_operator', params(replacementInvite));
      expect(retried.error).toBeNull();
      expect(retried.data).toBe(true);
      expect((await currentInvitation()).data?.token_hash === replacementInvite).toBe(true);
    } finally {
      await database.rpc('invalidate_operator_sessions', { p_account_id: recoveryTarget, p_portal: 'hospital', p_reset_mfa: true });
      await database.from('auth_operator_invitations').delete().eq('account_id', recoveryTarget);
      await database.from('staff_accounts').delete().eq('id', recoveryTarget);
    }

    expect(await auth.revokeSession(session.token, 'admin')).toBe(false);
    const realtime = publicClient();
    await realtime.realtime.setAuth(session.accessToken);
    try {
      const denied = await new Promise<{ status: string; reason?: string }>((resolve) => {
        realtime.channel('ocais-hospital-' + own, { config: { private: true } })
          .on('broadcast', { event: 'snapshot' }, () => {})
          .subscribe((status, error) => resolve({ status, reason: error?.message }), 12_000);
      });
      expect(denied.status).toBe('CHANNEL_ERROR');
      expect(denied.reason).toMatch(/unauthorized|permissions/i);
    } finally {
      await realtime.removeAllChannels();
    }
    expect(await auth.revokeSession(session.token, 'hospital')).toBe(true);
    expect(await auth.getSession(session.token, 'hospital')).toBeNull();
    const revoked = await updateHospital(session.accessToken, own);
    expect(await revoked.json()).toEqual([]);
    const { data } = await publicClient().auth.refreshSession({ refresh_token: session.refreshToken });
    expect(data.session).toBeNull();
  }, 45_000);

  it('invalidates platform sessions on an operator epoch change and resets the factor atomically', async () => {
    const id = randomUUID();
    const factor = randomUUID();
    const password = 'synthetic orchard clouds across a quiet valley';
    const created = await database.auth.admin.createUser({
      email: 'admin-' + id + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'), email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
    });
    expect(created.error).toBeNull();
    const owner = created.data.user!.id;
    try {
      const { error: operatorError } = await database.from('platform_operators').insert({
        id, auth_user_id: owner, password_hash: await hashPassword(password, async () => false),
      });
      expect(operatorError).toBeNull();
      const { error: factorError } = await database.from('auth_factors').insert({
        id: factor, portal: 'admin', account_id: id, encrypted_secret: encryptTotp(secret, factor, 'test', key),
      });
      expect(factorError).toBeNull();
      const ip = '192.0.2.25';
      const challenge = await auth.beginOperatorChallenge('admin', id, password, ip);
      expect(challenge).not.toBeNull();
      const session = await auth.completeOperatorChallenge('admin', challenge!, totpCode(), ip);
      expect(session).not.toBeNull();
      expect(await auth.getSession(session!.token, 'admin')).toMatchObject({
        identity: { role: 'superadmin', operatorId: id },
      });
      expect(await auth.getSession(session!.token, 'hospital')).toBeNull();
      const platform = asBearer(session!.accessToken);
      expect((await platform.rpc('read_hospital_operations', { p_hospital_id: own })).data)
        .toEqual({ hospitalId: own, activeCount: 0 });
      expect((await platform.from('patients').select('id')).data).toEqual([]);
      expect((await platform.from('prescriptions').select('id')).error?.code).toBe('42501');
      expect((await platform.from('audit_logs').select('metadata')).error?.code).toBe('42501');

      const { error: epochError } = await database.from('platform_operators').update({ epoch: randomUUID() }).eq('id', id);
      expect(epochError).toBeNull();
      expect(await auth.getSession(session!.token, 'admin')).toBeNull();
      const afterEpoch = await updateHospital(session!.accessToken, own);
      expect(afterEpoch.status).toBe(200);
      expect(await afterEpoch.json()).toEqual([]);

      expect(await auth.revokeOperatorSessions(id, 'admin', true)).toBe(true);
      const { data: factorRow } = await database.from('auth_factors').select('id').eq('id', factor).maybeSingle();
      expect(factorRow).toBeNull();
      const { data: refreshed } = await publicClient().auth.refreshSession({ refresh_token: session!.refreshToken });
      expect(refreshed.session).toBeNull();
    } finally {
      await auth.revokeOperatorSessions(id, 'admin', true);
      await database.from('platform_operators').delete().eq('id', id);
      await database.auth.admin.deleteUser(owner);
    }
  }, 30_000);

  it('binds a verified phone OTP to an existing patient and cannot bootstrap it twice', async () => {
    const client = publicClient();
    const phone = '+15550100123';
    expect((await client.auth.signInWithOtp({ phone })).error).toBeNull();
    const { data, error } = await client.auth.verifyOtp({ phone, token: '709214', type: 'sms' });
    expect(error).toBeNull();
    patientUser = data.user!.id;
    const patientId = randomUUID();
    const { error: profileError } = await database.from('patients').insert({
      id: patientId, user_id: patientUser, phone, prn: randomUUID(), full_name: 'Synthetic patient', age: 25,
    });
    expect(profileError).toBeNull();
    const accessToken = data.session!.access_token;
    const appSession = await auth.openPatientSession(accessToken, false);
    expect(appSession?.expires.getTime()).toBeLessThanOrEqual(Date.now() + 8 * 60 * 60 * 1000);
    expect(await auth.openPatientSession(accessToken, true)).toBeNull();
    expect(await auth.getSession(appSession!.token, 'patient')).toMatchObject({
      identity: { role: 'patient', patientId, authUserId: patientUser },
    });
    const { data: visible, error: readError } = await client.from('patients').select('id').eq('id', patientId);
    expect(readError).toBeNull();
    expect(visible).toEqual([{ id: patientId }]);
    await assertStationAndPatientBoundaries(client, patientId);
    expect(await auth.revokeSession(appSession!.token, 'patient')).toBe(true);
    expect(await auth.openPatientSession(accessToken, false)).toBeNull();
  }, 30_000);

  it('denies a genuine patient OTP bearer until the exact application TOTP challenge is consumed once', async () => {
    const client = publicClient();
    const phone = '+15550100124';
    const tokenKey = randomBytes(32);
    const rateKey = randomBytes(32);
    const config = {
      service: database, issuer: keys.API_URL + '/auth/v1', createAuthClient: () => client,
      keyId: 'test', keys: { test: tokenKey }, totpKeys: { test: key },
    };
    const store = createPortalSessionStore(config, auth);
    const patient = createPatientPortal(config, store, rateKey);
    const otherWorker = createPatientPortal(config, createPortalSessionStore(config, auth), rateKey);
    const patientId = randomUUID();
    let userId: string | undefined;
    try {
      expect((await client.auth.signInWithOtp({ phone })).error).toBeNull();
      const firstOtpAt = Date.now();
      const first = await client.auth.verifyOtp({ phone, token: '968214', type: 'sms' });
      expect(first.error).toBeNull();
      userId = first.data.user!.id;
      const initial = first.data.session!;
      expect((await database.from('patients').insert({
        id: patientId, user_id: userId, phone, prn: randomUUID(), full_name: 'Synthetic MFA patient', age: 29,
      })).error).toBeNull();
      const initialApp = await auth.openPatientSession(initial.access_token, false);
      expect(Boolean(initialApp)).toBe(true);
      expect(await store.save(initialApp!.token, 'patient', {
        accessToken: initial.access_token, refreshToken: initial.refresh_token,
      })).toBe(true);
      const superseded = await store.changePatientFactor(initialApp!.token, 'enroll');
      expect(superseded?.kind).toBe('setup');
      const setup = await store.changePatientFactor(initialApp!.token, 'enroll');
      expect(setup?.kind).toBe('setup');
      if (setup?.kind !== 'setup') throw new Error('Patient enrollment unavailable');
      if (superseded?.kind !== 'setup') throw new Error('Earlier patient enrollment unavailable');
      expect(await store.changePatientFactor(initialApp!.token, 'verify', superseded.factorId, '000000')).toBeNull();
      const pendingFactor = await database.from('auth_challenges').select('encrypted_factor')
        .eq('factor_id', setup.factorId).eq('purpose', 'enroll_patient_mfa').single();
      expect(pendingFactor.error).toBeNull();
      const secretHex = decryptTotp(pendingFactor.data!.encrypted_factor, setup.factorId, { test: key });
      expect(Boolean(secretHex)).toBe(true);
      if (!secretHex) throw new Error('Patient enrollment envelope could not be opened');
      expect((await store.changePatientFactor(initialApp!.token, 'verify', setup.factorId,
        totpCode(secretHex, Date.now() - 30_000)))?.kind).toBe('verified');
      const protectedFactor = await database.from('auth_factors').select('encrypted_secret').eq('id', setup.factorId).single();
      expect(protectedFactor.error).toBeNull();
      expect(Boolean(protectedFactor.data?.encrypted_secret.startsWith('v1.test.') &&
        !protectedFactor.data.encrypted_secret.includes(secretHex))).toBe(true);

      // Respect the pinned local Auth SMS provider cooldown before issuing a second real session.
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, firstOtpAt + 5_100 - Date.now())));
      expect((await client.auth.signInWithOtp({ phone })).error).toBeNull();
      const login = await patient.verifyOtp(phone, '968214', false, '127.0.0.1');
      expect(login?.result?.next).toBe('mfa');
      const signed = (await client.auth.getSession()).data.session!.access_token;
      expect(Boolean(signed && signed !== initial.access_token)).toBe(true);
      expect((await client.auth.getUser(signed)).error).toBeNull();
      expect(await auth.openPatientSession(signed, false)).toBeNull();
      const directPatientRead = () => fetch(keys.API_URL + '/rest/v1/patients?select=id&id=eq.' + patientId, {
        headers: { apikey: keys.ANON_KEY, Authorization: 'Bearer ' + signed },
      });
      const denied = await directPatientRead();
      expect(denied.status).toBe(200);
      expect(await denied.json()).toEqual([]);

      const challenge = login!.token;
      const valid = totpCode(secretHex);
      const competing = await Promise.all([patient.verifyMfa(challenge, valid, '127.0.0.1'),
        otherWorker.verifyMfa(challenge, valid, '127.0.0.1')]);
      expect(competing.map((attempt) => attempt?.next ?? null).sort()).toEqual(['dashboard', null].sort());
      expect(await patient.verifyMfa(challenge, valid, '127.0.0.1')).toBeNull();
      const allowed = await directPatientRead();
      expect(allowed.status).toBe(200);
      expect(await allowed.json()).toEqual([{ id: patientId }]);
    } finally {
      await database.from('patients').delete().eq('id', patientId);
      if (userId) await database.auth.admin.deleteUser(userId);
    }
  }, 30_000);

  it('revokes interrupted or unpersisted refresh and prevents cross-worker resurrection after logout', async () => {
    const phone = '+15550100124';
    const keyId = 'rotation-test';
    const storageKey = randomBytes(32);
    let previousOtpAt = 0;
    let userId: string | undefined;
    const patientId = randomUUID();
    try {
      for (const fault of ['key rotation', 'network interruption', 'persistence failure', 'logout race'] as const) {
        await new Promise((resolve) => setTimeout(resolve, Math.max(0, previousOtpAt + 5_100 - Date.now())));
        const client = publicClient();
        expect((await client.auth.signInWithOtp({ phone })).error).toBeNull();
        previousOtpAt = Date.now();
        const signed = await client.auth.verifyOtp({ phone, token: '968214', type: 'sms' });
        expect(signed.error).toBeNull();
        const native = signed.data.session!;
        if (!userId) {
          userId = signed.data.user!.id;
          expect((await database.from('patients').insert({
            id: patientId, user_id: userId, phone, prn: randomUUID(), full_name: 'Synthetic refresh patient', age: 29,
          })).error).toBeNull();
        }
        const app = await auth.openPatientSession(native.access_token, false);
        expect(Boolean(app)).toBe(true);
        const config = { service: database, createAuthClient: publicClient,
          issuer: keys.API_URL + '/auth/v1', keyId, keys: { [keyId]: storageKey } };
        const writer = createPortalSessionStore(config, auth);
        expect(await writer.save(app!.token, 'patient', {
          accessToken: native.access_token, refreshToken: native.refresh_token,
        })).toBe(true);
        const digest = hashToken(app!.token)!;
        expect((await database.from('auth_provider_state').update({ access_expires_at: new Date(0).toISOString() })
          .eq('token_hash', digest)).error).toBeNull();

        let providerCalls = 0;
        let providerRotated = false;
        let persistenceCalls = 0;
        let persistenceEntered!: () => void;
        let allowPersistence!: () => void;
        const persistenceReached = new Promise<void>((resolve) => { persistenceEntered = resolve; });
        const persistenceReleased = new Promise<void>((resolve) => { allowPersistence = resolve; });
        const interruptedAuth = () => createClient(keys.API_URL, keys.ANON_KEY, {
          ...options, global: { fetch: isolatedAuthFetch(async (input, init) => {
            const url = new URL(String(input));
            if (url.pathname !== '/auth/v1/token' || url.searchParams.get('grant_type') !== 'refresh_token') {
              return fetch(input, init);
            }
            providerCalls++;
            if (fault === 'network interruption') throw new DOMException('Synthetic refresh connection interruption', 'AbortError');
            const response = await fetch(input, init);
            if (response.ok) {
              const refreshed = await response.clone().json();
              providerRotated = typeof refreshed.refresh_token === 'string' && refreshed.refresh_token !== native.refresh_token;
            }
            return response;
          }) },
        });
        const interruptedDatabase = createClient(keys.API_URL, keys.SERVICE_ROLE_KEY, {
          ...options, global: { fetch: async (input, init) => {
            const persist = new URL(String(input)).pathname === '/rest/v1/auth_provider_state' &&
              init?.method === 'PATCH' && typeof init.body === 'string' && Object.hasOwn(JSON.parse(init.body), 'encrypted_state');
            if (persist) {
              persistenceCalls++;
              persistenceEntered();
              if (fault === 'persistence failure') return new Response('{}', { status: 400 });
              if (fault === 'logout race') await persistenceReleased;
            }
            return fetch(input, init);
          } },
        });
        const nextKey = randomBytes(32);
        const rotatedConfig = { ...config, keyId: 'rotation-next', keys: { ...config.keys, 'rotation-next': nextKey } };
        const worker = createPortalSessionStore({
          ...(fault === 'key rotation' ? rotatedConfig : config),
          service: interruptedDatabase, createAuthClient: interruptedAuth,
        }, auth);
        const refresh = worker.get(app!.token, 'patient');
        if (fault === 'logout race') {
          try {
            const entered = await Promise.race([persistenceReached.then(() => true), refresh.then(() => false)]);
            expect(entered).toBe(true);
            expect(await auth.revokeSession(app!.token, 'patient')).toBe(true);
          } finally {
            allowPersistence();
          }
        }
        if (fault === 'key rotation') {
          expect(Boolean(await refresh)).toBe(true);
          expect(providerRotated).toBe(true);
          const saved = await database.from('auth_provider_state').select('encrypted_state').eq('token_hash', digest).single();
          expect(saved.error).toBeNull();
          expect(Boolean(saved.data?.encrypted_state.startsWith('v1.rotation-next.'))).toBe(true);
          const newOnly = createPortalSessionStore({ ...rotatedConfig, keys: { 'rotation-next': nextKey } }, auth);
          expect(Boolean(await newOnly.get(app!.token, 'patient'))).toBe(true);
          expect(await auth.revokeSession(app!.token, 'patient')).toBe(true);
          continue;
        }
        expect(await refresh).toBeNull();
        expect(providerCalls).toBe(1);
        expect(providerRotated).toBe(fault !== 'network interruption');
        expect(persistenceCalls).toBe(fault === 'network interruption' ? 0 : 1);
        expect(await writer.get(app!.token, 'patient')).toBeNull();
        expect((await database.from('auth_provider_state').select('token_hash').eq('token_hash', digest)
          .maybeSingle()).data).toBeNull();
        expect(Boolean((await publicClient().auth.refreshSession({ refresh_token: native.refresh_token })).data.session))
          .toBe(false);
      }
    } finally {
      await database.from('patients').delete().eq('id', patientId);
      if (userId) await database.auth.admin.deleteUser(userId);
    }
  }, 30_000);
});

async function assertStationAndPatientBoundaries(client: ReturnType<typeof publicClient>, patientId: string) {
  const d = new Date().toISOString().slice(0, 10);
  expect((await database.from('patients').insert({
    id: externalPatient, phone: '+1' + String(Date.now()), prn: randomUUID(), full_name: 'Synthetic unrelated', age: 40,
  })).error).toBeNull();
  expect((await database.from('family_members').insert({
    id: familyMember, primary_patient_id: patientId, full_name: 'Synthetic adult family', relationship: 'SPOUSE', age: 40,
    phone: 'synthetic-private-contact',
  })).error).toBeNull();
  const booking = {
    slot_date: d, slot_start_time: '08:00', slot_end_time: '08:10', state: 'BOOKED',
    notes: 'Synthetic clinical note', payment_status: 'PAID', amount_paid: 2000,
  };
  expect((await database.from('appointments').insert([
    { ...booking, id: stationAppointment, hospital_id: own, doctor_id: stationDoctor, patient_id: patientId,
      token_number: 41, family_member_id: null },
    { ...booking, id: unrelatedAppointment, hospital_id: other, doctor_id: foreignDoctor, patient_id: externalPatient,
      token_number: 91, family_member_id: null },
    { ...booking, id: familyAppointment, hospital_id: own, doctor_id: stationDoctor, patient_id: patientId,
      token_number: 42, slot_start_time: '08:10', slot_end_time: '08:20', family_member_id: familyMember },
  ])).error).toBeNull();
  expect((await database.from('payments').insert([
    { id: patientPayment, appointment_id: stationAppointment, patient_id: patientId, amount: 2000, status: 'PAID' },
    // An inconsistent imported payment cannot gain disclosure via patient_id alone.
    { id: unrelatedPayment, appointment_id: unrelatedAppointment, patient_id: patientId, amount: 2000, status: 'PAID' },
  ])).error).toBeNull();
  expect((await client.from('patients').select('id').eq('id', externalPatient)).data).toEqual([]);
  expect((await client.from('appointments').select('id').in('id', [stationAppointment, unrelatedAppointment, familyAppointment])
    .order('token_number')).data).toEqual([{ id: stationAppointment }, { id: familyAppointment }]);
  expect((await client.from('family_members').select('id').eq('id', familyMember)).data).toEqual([{ id: familyMember }]);
  expect((await client.from('family_members').select('phone')).error?.code).toBe('42501');
  expect((await client.from('appointments').select('notes').eq('id', familyAppointment)).error?.code).toBe('42501');
  expect((await client.from('patients').update({ full_name: 'Not an authorized profile action' }).eq('id', patientId)).error?.code).toBe('42501');
  expect((await client.from('payments').select('id').in('id', [unrelatedPayment, patientPayment])).data).toEqual([{ id: patientPayment }]);
  expect((await client.from('payments').select('razorpay_signature')).error?.code).toBe('42501');
  expect((await client.from('queue_positions').select('position').eq('appointment_id', stationAppointment)).error?.code).toBe('42501');
  expect((await client.rpc('manage_station_lease', { p_device_id: display, p_action: 'renew' })).data === null).toBe(true);
  expect((await client.rpc('mint_station_identifier', { p_appointment_id: familyAppointment })).data === null).toBe(true);
  expect((await client.rpc('mint_station_identifier', { p_appointment_id: unrelatedAppointment })).data === null).toBe(true);
  const issued = await client.rpc('mint_station_identifier', { p_appointment_id: stationAppointment });
  expect(issued.error).toBeNull();
  const identifier = issued.data?.identifier as string;
  expect(typeof identifier === 'string' && identifier.length === 64).toBe(true);
  const scanParams = { p_device_id: scan, p_credential: scanCredential, p_identifier: identifier };
  expect((await client.rpc('verify_station_identifier', scanParams)).error?.code).toBe('42501');
  expect((await database.rpc('verify_station_identifier', { ...scanParams, p_identifier: '0'.repeat(64) })).data).toBeNull();
  expect((await database.rpc('verify_station_identifier', {
    ...scanParams, p_device_id: display, p_credential: displayCredential,
  })).data).toBeNull();
  const verified = await Promise.all([
    database.rpc('verify_station_identifier', scanParams), database.rpc('verify_station_identifier', scanParams),
  ]);
  expect(verified.map((x) => x.error)).toEqual([null, null]);
  expect(verified.flatMap((x) => x.data ?? [])).toEqual([{ verified: true, tokenNumber: 41 }]);
  expect((await database.from('appointments').select('state').eq('id', stationAppointment).single()).data?.state).toBe('BOOKED');
  expect((await client.rpc('mint_station_identifier', { p_appointment_id: stationAppointment })).data === null).toBe(true);
  const projection = await database.rpc('read_station_display', { p_device_id: display, p_credential: displayCredential });
  expect(projection.error).toBeNull();
  expect(projection.data).toEqual({
    doctorName: 'Synthetic station doctor', cabin: 'S-01', delayMinutes: 0, currentToken: null, upcomingTokens: [41, 42],
  });
}

describe('shared staff context (real Supabase-issued bearers)', () => {
  const anchor = randomUUID();
  const approver = randomUUID();
  const siteA = randomUUID();
  const siteB = randomUUID();
  const membershipA = randomUUID();
  const membershipB = randomUUID();
  const doctor = randomUUID();
  const anotherDoctor = randomUUID();
  const branchBDoctor = randomUUID();
  const assignedVisit = randomUUID();
  const unrelatedVisit = randomUUID();
  const receptionVisit = randomUUID();
  const ineligibleVisit = randomUUID();
  const siteDetails = { name: 'Scoped synthetic site', address: 'Fixture', city: 'Fixture', state: 'Fixture',
    pincode: '000000', phone: '0000000000', email: 'scope@example.test', timezone: 'UTC' };
  const adminA = randomUUID();
  const doctorA = randomUUID();
  const receptionA = randomUUID();
  const receptionB = randomUUID();
  const adminB = randomUUID();
  const secondary = randomUUID();
  const secondaryMember = randomUUID();
  const secondaryGrant = randomUUID();
  const secondarySecret = createTotp('Synthetic second shared staff').secret;
  const isolatedSecret = createTotp('Synthetic shared staff').secret;
  const envelopeKey = randomBytes(32);
  const store = createPortalSessionStore({ service: database, createAuthClient: publicClient,
    issuer: keys.API_URL + '/auth/v1', keyId: 'test', keys: { test: envelopeKey } }, auth);
  let subject: string;

  async function ok(result: PromiseLike<{ error: unknown }>) {
    expect((await result).error).toBeNull();
  }

  async function audit(action: string, entity: string, hospitalId?: string, platform = true) {
    const id = randomUUID();
    await ok(database.from('audit_logs').insert({ id, entity_type: 'authentication', entity_id: entity, action,
      hospital_id: hospitalId ?? null, user_id: approver, role: platform ? 'superadmin' : 'admin' }));
    return id;
  }

  async function scope(bearer: string) {
    const asCaller = createClient(keys.API_URL, keys.ANON_KEY, {
      ...options, global: { headers: { Authorization: 'Bearer ' + bearer } },
    });
    const { data, error } = await asCaller.rpc('current_user_role');
    expect(error).toBeNull();
    return data;
  }

  async function nativeCandidate(target: { hospitalId: string; role: 'admin' | 'doctor' | 'receptionist' }, token: string) {
    const candidate = await auth.prepareStaffSwitch(hashToken(token)!, target, '192.0.2.71');
    expect(candidate?.native.proof.userId).toBe(subject);
    expect(await scope(candidate!.native.accessToken)).toBeNull();
    return candidate!;
  }

  async function switchRpc(
    token: string, candidate: Awaited<ReturnType<typeof nativeCandidate>>, newToken: string, breakPersistence = false,
  ) {
    const digest = hashToken(newToken)!;
    const { native, grantId } = candidate;
    return database.rpc('switch_staff_context', {
      p_token_hash: hashToken(token), p_grant_id: grantId, p_new_token_hash: digest,
      p_new_native_id: native.proof.sessionId, p_access_expires_at: new Date(native.proof.expiresAt).toISOString(),
      p_encrypted_state: breakPersistence ? null : store.pack({
        accessToken: native.accessToken, refreshToken: native.refreshToken,
      }, 'hospital', digest),
    });
  }

  beforeAll(async () => {
    const addUser = (prefix: 'admin' | 'hospital', id: string) => database.auth.admin.createUser({
      email: prefix + '-' + id + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'),
      email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
    });
    const operator = await addUser('admin', approver);
    expect(operator.error).toBeNull();
    await ok(database.from('platform_operators').insert({ id: approver, auth_user_id: operator.data.user!.id, password_hash: 'synthetic-no-login' }));
    await ok(database.from('hospitals').insert([{ id: siteA, ...siteDetails }, { id: siteB, ...siteDetails }]));
    await ok(database.from('doctors').insert({ id: doctor, hospital_id: siteA, full_name: 'Scoped synthetic doctor',
      specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'C-1' }));
    await ok(database.from('doctors').insert([
      { id: anotherDoctor, hospital_id: siteA, full_name: 'Other synthetic doctor', specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'C-2' },
      { id: branchBDoctor, hospital_id: siteB, full_name: 'Synthetic branch B doctor', specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'C-1' },
    ]));
    const sourcePatient = randomUUID();
    await ok(database.from('patients').insert({ id: sourcePatient, full_name: 'Synthetic staff matrix patient',
      phone: '+1' + String(Date.now()), prn: randomUUID(), age: 35 }));
    const sample = { patient_id: sourcePatient, slot_date: new Date().toISOString().slice(0, 10),
      slot_start_time: '08:00', slot_end_time: '08:10', state: 'BOOKED', notes: 'Synthetic restricted note' };
    await ok(database.from('appointments').insert([
      { ...sample, id: assignedVisit, hospital_id: siteA, doctor_id: doctor, token_number: 1 },
      { ...sample, id: unrelatedVisit, hospital_id: siteA, doctor_id: anotherDoctor, token_number: 1 },
      { ...sample, id: receptionVisit, hospital_id: siteB, doctor_id: branchBDoctor, token_number: 1 },
      { ...sample, id: ineligibleVisit, hospital_id: siteB, doctor_id: branchBDoctor, token_number: 2,
        state: 'CANCELLED', slot_start_time: '08:10', slot_end_time: '08:20' },
    ]));
    const user = await addUser('hospital', anchor);
    expect(user.error).toBeNull();
    subject = user.data.user!.id;
    await ok(database.from('staff_accounts').insert({
      id: anchor, hospital_id: siteA, role: 'receptionist', full_name: 'Scoped synthetic operator',
      pin_hash: await hashPin(pin), auth_user_id: subject,
    }));
    const factor = randomUUID();
    await ok(database.from('auth_factors').insert({
      id: factor, portal: 'hospital', account_id: anchor, encrypted_secret: encryptTotp(isolatedSecret, factor, 'test', key),
    }));
    await ok(database.from('staff_identities').insert({ staff_id: anchor, verified_audit_id: await audit('staff_identity_verified', anchor) }));
    const otherUser = await addUser('hospital', secondary);
    expect(otherUser.error).toBeNull();
    await ok(database.from('staff_accounts').insert({ id: secondary, hospital_id: siteA, role: 'receptionist',
      full_name: 'Another synthetic shared operator', pin_hash: await hashPin(pin), auth_user_id: otherUser.data.user!.id }));
    const otherFactor = randomUUID();
    await ok(database.from('auth_factors').insert({
      id: otherFactor, portal: 'hospital', account_id: secondary, encrypted_secret: encryptTotp(secondarySecret, otherFactor, 'test', key),
    }));
    await ok(database.from('staff_identities').insert({
      staff_id: secondary, verified_audit_id: await audit('staff_identity_verified', secondary),
    }));
    for (const [id, hospitalId] of [[membershipA, siteA], [membershipB, siteB]]) {
      await ok(database.from('staff_memberships').insert({
        id, staff_id: anchor, hospital_id: hospitalId, employee_id: 'SYN-01',
        approval_audit_id: await audit('staff_membership_approved', id, hospitalId),
      }));
    }
    await ok(database.from('staff_memberships').insert([
      { id: randomUUID(), staff_id: secondary, hospital_id: siteA, employee_id: 'SYN-SECOND', approval_audit_id: null },
      { id: secondaryMember, staff_id: secondary, hospital_id: siteB, employee_id: 'SYN-SECOND',
        approval_audit_id: await audit('staff_membership_approved', secondaryMember, siteB) },
    ]));
    await ok(database.from('staff_role_grants').insert({ id: secondaryGrant, membership_id: secondaryMember, hospital_id: siteB,
      role: 'receptionist', approval_audit_id: await audit('staff_role_approved', secondaryGrant, siteB) }));
    for (const [id, membershipId, hospitalId, role, doctorId] of [
      [adminA, membershipA, siteA, 'admin', null],
      [doctorA, membershipA, siteA, 'doctor', doctor],
      [receptionA, membershipA, siteA, 'receptionist', null],
      [receptionB, membershipB, siteB, 'receptionist', null],
    ]) {
      await ok(database.from('staff_role_grants').insert({ id, membership_id: membershipId, hospital_id: hospitalId,
        role, doctor_id: doctorId, approval_audit_id: await audit('staff_role_approved', id!, hospitalId!) }));
    }
    await ok(database.from('staff_role_grants').insert({ id: adminB, membership_id: membershipB, hospital_id: siteB, role: 'admin' }));
  }, 30_000);

  afterAll(async () => {
    // Canonical history intentionally cannot be removed by the service role.
    // Disable the synthetic credential and invalidate its native sessions.
    await database.from('staff_identities').update({ revoked_at: new Date().toISOString() }).in('staff_id', [anchor, secondary]);
    await database.rpc('invalidate_operator_sessions', { p_account_id: anchor, p_portal: 'hospital', p_reset_mfa: true });
    await database.rpc('invalidate_operator_sessions', { p_account_id: secondary, p_portal: 'hospital', p_reset_mfa: true });
    await database.from('platform_operators').update({ disabled_at: new Date().toISOString() }).eq('id', approver);
  });

  it('enforces employee IDs, tenant-local doctor assignments, protected approval and unresolved identity handling', async () => {
    const extraBranch = randomUUID();
    await ok(database.from('hospitals').insert({ id: extraBranch, ...siteDetails }));
    await ok(database.from('staff_memberships').insert({ staff_id: anchor, hospital_id: extraBranch, employee_id: 'SYN-01' }));
    const pendingMember = randomUUID();
    const membership = await database.from('staff_memberships').insert({
      id: pendingMember, staff_id: secondary, hospital_id: extraBranch, employee_id: 'SYN-01',
    });
    expect(membership.error?.code).toBe('23505');
    expect(membership.error?.message).toContain('hospital_id_employee_id');
    await ok(database.from('staff_memberships').insert({
      id: pendingMember, staff_id: secondary, hospital_id: extraBranch, employee_id: 'SYN-PENDING',
    }));
    const pendingGrant = randomUUID();
    await ok(database.from('staff_role_grants').insert({ id: pendingGrant, membership_id: pendingMember,
      hospital_id: extraBranch, role: 'receptionist', approval_audit_id: await audit('staff_role_approved', pendingGrant, extraBranch) }));
    expect((await database.rpc('resolve_staff_login_grant', {
      p_staff_id: secondary, p_hospital_id: extraBranch, p_role: 'receptionist',
    })).data).toBeNull();
    expect((await database.from('staff_role_grants').insert({
      membership_id: membershipB, hospital_id: siteB, role: 'doctor', doctor_id: doctor,
    })).error?.code).toBe('23503');
    const forgedApproval = await audit('staff_role_approved', adminB, siteB, false);
    expect((await database.from('staff_role_grants').update({ approval_audit_id: forgedApproval }).eq('id', adminB)).error).not.toBeNull();
    await expect(auth.beginOperatorChallenge('hospital', anchor, pin, '192.0.2.72', { hospitalId: siteB, role: 'admin' })).resolves.toBeNull();
    const unresolved = randomUUID();
    await ok(database.from('staff_accounts').insert({ id: unresolved, hospital_id: siteB, role: 'admin',
      full_name: 'Scoped synthetic operator', pin_hash: 'pending_phase_5' }));
    expect((await database.from('staff_identities').insert({ staff_id: unresolved,
      verified_audit_id: await audit('staff_identity_verified', unresolved) })).error).not.toBeNull();
    // The unresolved same-name actor remains and is not merged or activated.
    expect((await database.from('staff_accounts').select('id').eq('id', unresolved).single()).data?.id).toBe(unresolved);
    // All seven nonempty combinations are independent approved grants, not role inheritance.
    const roleNames = ['receptionist', 'doctor', 'admin'] as const;
    for (let mask = 1; mask <= 7; mask++) {
      const branch = randomUUID();
      const member = randomUUID();
      const assignment = randomUUID();
      await ok(database.from('hospitals').insert({ id: branch, ...siteDetails }));
      await ok(database.from('doctors').insert({ id: assignment, hospital_id: branch, full_name: 'Synthetic assignment',
        specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'C-1' }));
      await ok(database.from('staff_memberships').insert({ id: member, staff_id: anchor, hospital_id: branch,
        employee_id: 'SYN-01', approval_audit_id: await audit('staff_membership_approved', member, branch) }));
      for (const [position, role] of roleNames.entries()) {
        const enabled = Boolean(mask & 1 << position);
        const id = randomUUID();
        if (enabled) await ok(database.from('staff_role_grants').insert({ id, membership_id: member, hospital_id: branch,
          role, doctor_id: role === 'doctor' ? assignment : null, approval_audit_id: await audit('staff_role_approved', id, branch) }));
        const result = await database.rpc('resolve_staff_login_grant', { p_staff_id: anchor, p_hospital_id: branch, p_role: role });
        expect(result.error).toBeNull();
        expect(result.data).toBe(enabled ? id : null);
      }
    }
  });

  it('switches exact bindings atomically, preserves clocks, isolates roles, and fences refresh, logout and revocations', async () => {
    const ip = '192.0.2.73';
    const challenge = await auth.beginOperatorChallenge('hospital', anchor, pin, ip, { hospitalId: siteA, role: 'admin' });
    expect(challenge).toBeTruthy();
    const first = await auth.completeOperatorChallenge('hospital', challenge!, totpCode(isolatedSecret), ip);
    expect(first).toBeTruthy();
    expect(await store.save(first!.token, 'hospital', first!)).toBe(true);
    expect(await scope(first!.accessToken)).toBe('admin');
    expect(await (await updateHospital(first!.accessToken, siteA)).json()).toHaveLength(1);
    expect(await (await updateHospital(first!.accessToken, siteB)).json()).toEqual([]);
    const actor = createClient(keys.API_URL, keys.ANON_KEY, {
      ...options, global: { headers: { Authorization: 'Bearer ' + first!.accessToken } },
    });
    expect((await actor.from('staff_role_grants').update({ revoked_at: null }).eq('id', adminB)).error).not.toBeNull();
    expect((await actor.from('audit_logs').insert({ entity_id: adminB, entity_type: 'authentication', action: 'staff_role_approved', role: 'superadmin' })).error).not.toBeNull();
    expect((await actor.rpc('read_appointment_operations', { p_appointment_id: assignedVisit })).data?.id).toBe(assignedVisit);
    expect((await actor.rpc('read_appointment_operations', { p_appointment_id: receptionVisit })).data).toBeNull();
    expect((await actor.from('patients').select('id')).data).toEqual([]);
    expect((await actor.from('payments').select('amount')).data).toEqual([]);

    const originalHash = hashToken(first!.token)!;
    const denial = await database.rpc('reset_hospital_operator', {
      p_actor_session_hash: originalHash, p_target_id: secondary, p_new_hash: null,
      p_invitation_hash: randomBytes(32).toString('hex'), p_request_id: randomUUID(),
    });
    expect(denial.error).toBeNull();
    expect(denial.data).toBe(false);
    const clocks = 'created_at,last_active_at,expires_at';
    const original = (await database.from('app_sessions').select(clocks).eq('token_hash', originalHash).single()).data;
    expect(original).toBeTruthy();
    expect(await store.switchStaff(first!.token, { hospitalId: siteB, role: 'admin' }, ip)).toBeNull();
    const target = { hospitalId: siteB, role: 'receptionist' } as const;
    const next = await nativeCandidate(target, first!.token);
    const brokenToken = randomBytes(32).toString('base64url');
    expect((await switchRpc(first!.token, next, brokenToken, true)).error).not.toBeNull();
    expect(await scope(first!.accessToken)).toBe('admin');
    expect(await scope(next.native.accessToken)).toBeNull();
    expect((await database.from('app_sessions').select(clocks).eq('token_hash', originalHash).single()).data).toEqual(original);

    // A refresh lease fences the switch; when cleared, two candidates still have one winner.
    const lease = randomUUID();
    await ok(database.from('auth_provider_state').update({ refresh_lease: lease,
      refresh_started_at: new Date().toISOString() }).eq('token_hash', originalHash));
    expect((await switchRpc(first!.token, next, brokenToken)).data).toBeNull();
    await ok(database.from('auth_provider_state').update({ refresh_lease: null, refresh_started_at: null }).eq('token_hash', originalHash));
    const rival = await nativeCandidate({ hospitalId: siteA, role: 'doctor' }, first!.token);
    const rivalToken = randomBytes(32).toString('base64url');
    const results = await Promise.all([switchRpc(first!.token, next, brokenToken), switchRpc(first!.token, rival, rivalToken)]);
    expect(results.map((result) => result.error)).toEqual([null, null]);
    expect(results.filter((result) => result.data)).toHaveLength(1);
    const winning = results[0]!.data ? { native: next.native, token: brokenToken, role: 'receptionist' }
      : { native: rival.native, token: rivalToken, role: 'doctor' };
    await (results[0]!.data ? rival.native : next.native).discard();
    const observed = (await database.from('app_sessions').select(clocks).eq('token_hash', hashToken(winning.token)).single()).data;
    expect(observed).toEqual(original);
    expect(await scope(first!.accessToken)).toBeNull();
    expect((await actor.rpc('read_appointment_operations', { p_appointment_id: assignedVisit })).data).toBeNull();
    expect(await (await updateHospital(first!.accessToken, siteB)).json()).toEqual([]);
    expect((await publicClient().auth.refreshSession({ refresh_token: first!.refreshToken })).error).not.toBeNull();
    expect(await scope(winning.native.accessToken)).toBe(winning.role);
    expect(await (await updateHospital(winning.native.accessToken, siteA)).json()).toEqual([]);
    expect(await (await updateHospital(winning.native.accessToken, siteB)).json()).toEqual([]);

    async function verifyResourceRole(accessToken: string, role: string) {
      const caller = asBearer(accessToken);
      const operation = (id: string) => caller.rpc('read_appointment_operations', { p_appointment_id: id });
      const denied = role === 'doctor' ? [unrelatedVisit, receptionVisit] : [assignedVisit, ineligibleVisit];
      const permitted = role === 'doctor' ? assignedVisit : receptionVisit;
      const result = await operation(permitted);
      expect(result.data?.id).toBe(permitted);
      expect(result.data?.manualArrivalEligible).toBe(role === 'receptionist');
      expect(Object.keys(result.data).sort()).toEqual(['doctorId', 'id', 'manualArrivalEligible', 'slotDate', 'state', 'tokenNumber']);
      for (const visit of denied) expect((await operation(visit)).data).toBeNull();
      expect((await caller.from('patients').select('id')).data).toEqual([]);
      expect((await caller.from('appointments').update({ state: 'CHECKED_IN' }).eq('id', permitted)).error?.code).toBe('42501');
      expect((await caller.rpc('manage_station_lease', { p_device_id: display, p_action: 'renew' })).data === null).toBe(true);
    }
    await verifyResourceRole(winning.native.accessToken, winning.role);
    const alternate = winning.role === 'doctor' ? { hospitalId: siteB, role: 'receptionist' } as const
      : { hospitalId: siteA, role: 'doctor' } as const;
    const active = await store.switchStaff(winning.token, alternate, ip);
    expect(active).toBeTruthy();
    await verifyResourceRole(active!.accessToken, alternate.role);
    const losingOldCookie = await auth.getSession(first!.token, 'hospital');
    expect(losingOldCookie).toBeNull();
    const targetNext = await nativeCandidate({ hospitalId: siteA, role: 'receptionist' }, active!.token);
    await ok(database.from('staff_role_grants').update({ revoked_at: new Date().toISOString() }).eq('id', receptionA));
    const denied = await switchRpc(active!.token, targetNext, randomBytes(32).toString('base64url'));
    expect(denied.error).toBeNull();
    expect(denied.data).toBeNull();
    expect(await scope(targetNext.native.accessToken)).toBeNull();
    await targetNext.native.discard();
    const [logout, lateSwitch] = await Promise.all([
      auth.revokeSession(first!.token, 'hospital'),
      store.switchStaff(active!.token, { hospitalId: siteA, role: 'admin' }, ip),
    ]);
    expect(logout).toBe(true);
    expect(await scope(active!.accessToken)).toBeNull();
    if (lateSwitch) expect(await scope(lateSwitch.accessToken)).toBeNull();
  }, 45_000);

  it('revokes branch and account scopes from signed authorization without a legacy fallback', async () => {
    const ip = '192.0.2.74';
    const oldChallenge = await auth.beginOperatorChallenge('hospital', anchor, pin, ip, { hospitalId: siteA, role: 'admin' });
    expect(oldChallenge).toBeTruthy();
    await ok(database.from('staff_memberships').update({ employee_id: 'SYN-02' }).eq('id', membershipA));
    expect(await auth.completeOperatorChallenge('hospital', oldChallenge!, totpCode(isolatedSecret, Date.now() + 30_000), ip)).toBeNull();
    const candidate = await auth.beginOperatorChallenge('hospital', anchor, pin, ip, { hospitalId: siteA, role: 'admin' });
    expect(candidate).toBeTruthy();
    const session = await auth.completeOperatorChallenge('hospital', candidate!,
      totpCode(isolatedSecret, Date.now() + 30_000), ip);
    expect(session).toBeTruthy();
    expect(await store.save(session!.token, 'hospital', session!)).toBe(true);
    expect(await scope(session!.accessToken)).toBe('admin');
    const stamp = new Date().toISOString();
    await ok(database.from('staff_memberships').update({ revoked_at: stamp }).eq('id', membershipB));
    expect((await database.rpc('resolve_staff_login_grant', {
      p_staff_id: anchor, p_hospital_id: siteB, p_role: 'receptionist',
    })).data).toBeNull();
    expect(await scope(session!.accessToken)).toBe('admin');

    expect((await database.from('staff_role_grants').update({ revoked_at: stamp }).eq('id', adminB)).error).not.toBeNull();
    const revocation = await audit('staff_role_revoked', adminB, siteB);
    await ok(database.from('staff_role_grants').update({ revoked_at: stamp, revocation_audit_id: revocation }).eq('id', adminB));
    expect((await database.rpc('resolve_staff_login_grant', {
      p_staff_id: anchor, p_hospital_id: siteA, p_role: 'doctor',
    })).data).toBe(doctorA);
    expect(await scope(session!.accessToken)).toBe('admin');
    await ok(database.from('staff_identities').update({ revoked_at: stamp }).eq('staff_id', anchor));
    const grants = await database.rpc('resolve_staff_login_grant', { p_staff_id: anchor, p_hospital_id: siteA, p_role: 'doctor' });
    expect(grants.error).toBeNull();
    expect(grants.data).toBeNull();
    expect(await scope(session!.accessToken)).toBeNull();
    expect((await asBearer(session!.accessToken).rpc('read_appointment_operations', { p_appointment_id: assignedVisit })).data).toBeNull();
    expect(await auth.getSession(session!.token, 'hospital')).toBeNull();
    expect(await (await updateHospital(session!.accessToken, siteA)).json()).toEqual([]);
    const actorRow = await database.from('staff_accounts').select('id, hospital_id, role').eq('id', anchor).single();
    expect(actorRow.data).toEqual({ id: anchor, hospital_id: siteA, role: 'receptionist' });
  }, 45_000);

  it('cuts off signed access on active role and membership revocation without reviving old sessions on reapproval', async () => {
    const ip = '192.0.2.75';
    const target = { hospitalId: siteB, role: 'receptionist' } as const;
    async function signIn(offset: number) {
      const challenge = await auth.beginOperatorChallenge('hospital', secondary, pin, ip, target);
      expect(challenge).toBeTruthy();
      const bound = await auth.completeOperatorChallenge('hospital', challenge!,
        totpCode(secondarySecret, Date.now() + offset), ip);
      expect(bound).toBeTruthy();
      expect(await scope(bound!.accessToken)).toBe(target.role);
      return bound!;
    }
    const first = await signIn(0);
    const operations = (accessToken: string) => asBearer(accessToken).rpc('read_appointment_operations', { p_appointment_id: receptionVisit });
    expect((await operations(first.accessToken)).data?.id).toBe(receptionVisit);
    await ok(database.from('staff_role_grants').update({ revoked_at: new Date().toISOString() }).eq('id', secondaryGrant));
    expect(await scope(first.accessToken)).toBeNull();
    expect((await operations(first.accessToken)).data).toBeNull();
    await ok(database.from('staff_role_grants').update({ revoked_at: null,
      approval_audit_id: await audit('staff_role_approved', secondaryGrant, siteB) }).eq('id', secondaryGrant));
    expect(await scope(first.accessToken)).toBeNull();
    const second = await signIn(30_000);
    await ok(database.from('staff_memberships').update({ revoked_at: new Date().toISOString() }).eq('id', secondaryMember));
    expect(await scope(second.accessToken)).toBeNull();
    expect((await operations(second.accessToken)).data).toBeNull();
    expect(await auth.getSession(second.token, 'hospital')).toBeNull();
  }, 45_000);
});
