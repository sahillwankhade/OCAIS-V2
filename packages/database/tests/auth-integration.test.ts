import { execFileSync } from 'node:child_process';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { isolatedAuthFetch } from '../src';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthService } from '../../auth/src/service';
import { createTotp, decryptTotp, encryptTotp, rewrapTotp } from '../../auth/src/totp';
import { createPatientPortal } from '../../auth/src/patient-portal';
import { createPatientRecovery, deliverPatientRecoveryInvitation } from '../../auth/src/patient-recovery';
import { createPortalSessionStore } from '../../auth/src/portal-session';
import { hashToken, issueOpaqueToken } from '../../auth/src/sessions';
import { platformEnrollment } from '../../auth/src/platform-enrollment';
import { hashPassword, hashPin } from '../../auth/src/credentials';
import {
  fixtureLiteral, removeSyntheticHospitalFactor, removeSyntheticPlatformOperator, seedSyntheticHospitalFactor,
  seedSyntheticHospitalStaff, syntheticAuthSql, syntheticAuthSqlAsync, syntheticPlatformOperator,
} from '../../../tools/synthetic-platform';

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
  seedSyntheticHospitalStaff(keys.API_URL, {
    id: staffId, hospital_id: own, role: 'admin', full_name: 'Synthetic operator',
    pin_hash: await hashPin(pin), auth_user_id: staffUser,
  });
  seedSyntheticHospitalFactor(keys.API_URL, staffId, factorId, encryptTotp(secret, factorId, 'test', key));
}, 30_000);

afterAll(async () => {
  // A successful station scan retains Phase 7F arrival evidence on the fixture visit.
  policyFixtureSql('DELETE FROM ocais_private.desk_arrivals WHERE appointment_id=' + fixtureLiteral(stationAppointment));
  expect((await database.from('payments').delete().in('id', [patientPayment, unrelatedPayment])).error).toBeNull();
  expect((await database.from('appointments').delete().in('id', [stationAppointment, unrelatedAppointment, familyAppointment])).error).toBeNull();
  await database.from('family_members').delete().eq('id', familyMember);
  await database.from('patients').delete().eq('id', externalPatient);
  await database.rpc('invalidate_operator_sessions', { p_account_id: staffId, p_portal: 'hospital', p_reset_mfa: false });
  removeSyntheticHospitalFactor(keys.API_URL, staffId);
  // Retain the synthetic device enrollment audit anchors; disable their issuer.
  policyFixtureSql("UPDATE public.staff_accounts SET disabled_at=clock_timestamp() WHERE id=" + fixtureLiteral(staffId));
  if (patientUser) {
    expect((await database.from('patients').delete().eq('user_id', patientUser)).error).toBeNull();
    expect((await database.auth.admin.deleteUser(patientUser)).error).toBeNull();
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
    const targetFactor = randomUUID();
    try {
      expect((await database.from('staff_accounts').insert({
        id: recoveryTarget, hospital_id: own, full_name: 'Synthetic recovery target',
        role: 'receptionist', pin_hash: 'pending_phase_5',
      })).error).toBeNull();
      seedSyntheticHospitalFactor(keys.API_URL, recoveryTarget, targetFactor, encryptTotp(secret, targetFactor, 'test', key));
      const params = (invitation: string) => ({
        p_actor_session_hash: hashToken(session.token), p_target_id: recoveryTarget,
        p_new_hash: null, p_invitation_hash: invitation, p_request_id: randomUUID(),
      });
      const withLostResponse = (forward: boolean) => createClient(keys.API_URL, keys.SERVICE_ROLE_KEY, {
        ...options, global: { fetch: async (input, init) => {
          if (new URL(String(input)).pathname !== '/rest/v1/rpc/reset_hospital_operator') return fetch(input, init);
          if (forward) {
            const denied = await fetch(input, init);
            expect(denied.ok).toBe(true);
            expect(await denied.json()).toBe(false);
          }
          return new Response('{}', { status: 502 });
        } },
      });
      for (const forward of [false, true]) {
        const result = await withLostResponse(forward).rpc('reset_hospital_operator', params(randomBytes(32).toString('hex')));
        expect(result.status).toBe(502);
      }
      const retry = await database.rpc('reset_hospital_operator', params(randomBytes(32).toString('hex')));
      expect(retry.error).toBeNull();
      expect(retry.data).toBe(false);
      expect((await database.from('auth_factors').select('id').eq('id', targetFactor).single()).data?.id).toBe(targetFactor);
      expect((await database.from('auth_operator_invitations').select('account_id')
        .eq('portal', 'hospital').eq('account_id', recoveryTarget)).data).toEqual([]);
    } finally {
      removeSyntheticHospitalFactor(keys.API_URL, recoveryTarget);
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

  it('invalidates platform sessions on an epoch change without permitting a service-only factor reset', async () => {
    const id = randomUUID();
    const factor = randomUUID();
    const password = 'synthetic orchard clouds across a quiet valley';
    const owner = await syntheticPlatformOperator(database, keys.API_URL, id, await hashPassword(password, async () => false), {
      id: factor, encrypted: encryptTotp(secret, factor, 'test', key),
    });
    try {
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

      expect((await database.from('platform_operators').update({ epoch: randomUUID() }).eq('id', id)).error).not.toBeNull();
      policyFixtureSql("UPDATE public.platform_operators SET epoch=gen_random_uuid() WHERE id=" + fixtureLiteral(id));
      expect(await auth.getSession(session!.token, 'admin')).toBeNull();
      const afterEpoch = await updateHospital(session!.accessToken, own);
      expect(afterEpoch.status).toBe(200);
      expect(await afterEpoch.json()).toEqual([]);

      expect(await auth.revokeOperatorSessions(id, 'admin', true)).toBe(false);
      expect(await auth.revokeOperatorSessions(id, 'admin')).toBe(true);
      const { data: factorRow } = await database.from('auth_factors').select('id').eq('id', factor).maybeSingle();
      expect(factorRow?.id).toBe(factor);
      const { data: refreshed } = await publicClient().auth.refreshSession({ refresh_token: session!.refreshToken });
      expect(refreshed.session).toBeNull();
    } finally {
      await auth.revokeOperatorSessions(id, 'admin');
      removeSyntheticPlatformOperator(keys.API_URL, id);
      await database.auth.admin.deleteUser(owner);
    }
  }, 30_000);

  it('probes exact-subject phone mutation, explicit native revocation and historical isolation', async () => {
    syntheticAuthSql(keys.API_URL, 'SELECT 1');
    const original = '+15550100123';
    const proposed = '+15550100124';
    const patientId = randomUUID();
    const newPatientId = randomUUID();
    const appointmentId = randomUUID();
    const users = new Set<string>();
    let nextOtpAt = 0;

    async function addPhoneUser(phone: string) {
      const result = await database.auth.admin.createUser({ phone });
      expect(result.error).toBeNull();
      if (!result.data.user) throw new Error('Synthetic number is not available');
      users.add(result.data.user.id);
      return result.data.user.id;
    }

    async function send(client: ReturnType<typeof publicClient>, phone: string) {
      const remaining = nextOtpAt - performance.now();
      if (remaining > 0) await new Promise(resolve => setTimeout(resolve, remaining));
      const sent = await client.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } });
      nextOtpAt = performance.now() + 5_100;
      expect(sent.error).toBeNull();
    }

    async function verified(phone: string, code: string, subject: string) {
      const client = publicClient();
      await send(client, phone);
      const signed = await client.auth.verifyOtp({ phone, token: code, type: 'sms' });
      expect(signed.error).toBeNull();
      expect(signed.data.user?.id).toBe(subject);
      if (!signed.data.session) throw new Error('Expected a genuine synthetic native session');
      return signed.data.session;
    }

    const client = publicClient();
    const config = {
      service: database, issuer: keys.API_URL + '/auth/v1', createAuthClient: () => client,
      keyId: 'test', keys: { test: randomBytes(32) }, totpKeys: { test: key },
    };
    const store = createPortalSessionStore(config, auth);
    const patient = createPatientPortal(config, store, randomBytes(32));
    const profile = (id: string, subject: string, phone: string) =>
      ({ id, user_id: subject, phone, prn: randomUUID(), full_name: 'Synthetic contact transition', age: 29 });
    const viewPatient = (bearer: string, id: string) => asBearer(bearer).from('patients').select('id').eq('id', id);
    const canonical = () => database.from('patients').select('id,user_id,phone').eq('id', patientId).single();

    try {
      const subject = await addPhoneUser(original);
      const occupant = await addPhoneUser(proposed);
      const first = await verified(original, '709214', subject);
      expect((await database.from('patients').insert(profile(patientId, subject, original))).error).toBeNull();
      expect((await database.from('appointments').insert({
        id: appointmentId, hospital_id: own, doctor_id: stationDoctor, patient_id: patientId, token_number: 1,
        slot_date: '2099-04-01', slot_start_time: '10:00', slot_end_time: '10:15', state: 'BOOKED',
      })).error).toBeNull();

      const app = await auth.openPatientSession(first.access_token, false);
      if (!app) throw new Error('Expected an ordinary synthetic patient session');
      expect(await store.save(app.token, 'patient', {
        accessToken: first.access_token, refreshToken: first.refresh_token,
      })).toBe(true);
      const setup = await store.changePatientFactor(app.token, 'enroll');
      if (setup?.kind !== 'setup') throw new Error('Synthetic factor setup unavailable');
      const envelope = await database.from('auth_challenges').select('encrypted_factor')
        .eq('factor_id', setup.factorId).eq('purpose', 'enroll_patient_mfa').single();
      expect(envelope.error).toBeNull();
      const originalFactor = envelope.data && decryptTotp(envelope.data.encrypted_factor, setup.factorId, { test: key });
      if (!originalFactor) throw new Error('Synthetic factor envelope unavailable');
      expect((await store.changePatientFactor(app.token, 'verify', setup.factorId,
        totpCode(originalFactor, Date.now() - 30_000)))?.kind).toBe('verified');
      expect((await viewPatient(first.access_token, patientId)).data).toEqual([{ id: patientId }]);

      const second = await verified(original, '709214', subject);
      const other = await verified(proposed, '968214', occupant);
      expect(second.access_token).not.toBe(first.access_token);
      const collision = await database.auth.admin.updateUserById(subject, { phone: proposed });
      expect(collision.error).not.toBeNull();
      expect((await database.auth.admin.getUserById(subject)).data.user?.phone).toBe(original.slice(1));
      expect((await database.auth.admin.getUserById(occupant)).data.user?.phone).toBe(proposed.slice(1));
      expect((await canonical()).data).toEqual({ id: patientId, user_id: subject, phone: original });

      // The supported logout here uses a genuine existing JWT; it is not a subject-ID-only API.
      expect((await database.auth.admin.signOut(first.access_token, 'global')).error).toBeNull();
      expect(await auth.getSession(app.token, 'patient')).toBeNull();
      for (const old of [first, second]) {
        expect((await publicClient().auth.refreshSession({ refresh_token: old.refresh_token })).data.session).toBeNull();
        const denied = await viewPatient(old.access_token, patientId);
        expect(denied.error).toBeNull();
        expect(denied.data).toEqual([]);
      }
      expect((await publicClient().auth.refreshSession({ refresh_token: other.refresh_token })).data.session?.user.id)
        .toBe(occupant);
      expect((await database.auth.admin.deleteUser(occupant)).error).toBeNull();
      users.delete(occupant);

      // Provider write capability only. No phone_confirm, replacement-contact proof or recovery endpoint.
      const changed = await database.auth.admin.updateUserById(subject, { phone: proposed });
      expect(changed.error).toBeNull();
      const readback = await database.auth.admin.getUserById(subject);
      expect(readback.error).toBeNull();
      expect(readback.data.user).toMatchObject({ id: subject, phone: proposed.slice(1) });

      // Pause after the provider write. It neither writes the OCAIS row nor reassigns history.
      expect((await canonical()).data).toEqual({ id: patientId, user_id: subject, phone: original });
      expect(await auth.getSession(app.token, 'patient')).toBeNull();
      const reconcile = () => database.from('patients').update({ phone: proposed }).eq('id', patientId)
        .eq('user_id', subject).eq('phone', original).select('id,user_id,phone').maybeSingle();
      const reconciled = await reconcile();
      expect(reconciled.error).toBeNull();
      expect(reconciled.data).toEqual({ id: patientId, user_id: subject, phone: proposed });
      const duplicate = await reconcile();
      expect(duplicate.error).toBeNull();
      expect(duplicate.data).toBeNull();
      expect((await database.from('auth_factors').select('id').eq('patient_id', patientId).single()).data?.id)
        .toBe(setup.factorId);

      await send(client, proposed);
      const pending = await patient.verifyOtp(proposed, '968214', false, '192.0.2.182');
      expect(pending?.result?.next).toBe('mfa');
      const fresh = (await client.auth.getSession()).data.session;
      if (!pending || !fresh) throw new Error('Expected a provisional synthetic patient login');
      expect(fresh.user.id).toBe(subject);
      expect((await viewPatient(fresh.access_token, patientId)).data).toEqual([]);
      const completed = await patient.verifyMfa(pending.token, totpCode(originalFactor), '192.0.2.182');
      expect(completed?.next).toBe('dashboard');
      expect((await viewPatient(fresh.access_token, patientId)).data).toEqual([{ id: patientId }]);

      const released = await addPhoneUser(original);
      expect(released).not.toBe(subject);
      const reused = await verified(original, '709214', released);
      expect((await database.from('patients').insert(profile(newPatientId, released, original))).error).toBeNull();
      expect(await auth.openPatientSession(reused.access_token, false)).not.toBeNull();
      expect((await viewPatient(reused.access_token, newPatientId)).data).toEqual([{ id: newPatientId }]);
      expect((await viewPatient(reused.access_token, patientId)).data).toEqual([]);
      const foreign = await asBearer(reused.access_token).from('appointments').select('id').eq('id', appointmentId);
      expect(foreign.error).toBeNull();
      expect(foreign.data).toEqual([]);
      expect((await database.from('appointments').select('patient_id').eq('id', appointmentId).single()).data?.patient_id)
        .toBe(patientId);
      expect((await canonical()).data).toEqual({ id: patientId, user_id: subject, phone: proposed });
    } finally {
      await database.from('appointments').delete().eq('id', appointmentId);
      await database.from('patients').delete().in('id', [patientId, newPatientId]);
      for (const user of users) await database.auth.admin.deleteUser(user);
    }
  }, 75_000);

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
    doctorName: 'Synthetic station doctor', cabin: 'S-01', delayMinutes: 0, currentToken: null, upcomingTokens: [41, 42], breakState: 'none', calledToken: null, missedToken: null, recalledToken: null,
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
    policyFixtureSql("INSERT INTO public.platform_operators(id,auth_user_id,password_hash) VALUES (" +
      fixtureLiteral(approver) + "," + fixtureLiteral(operator.data.user!.id) + ",'synthetic-no-login')");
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
    seedSyntheticHospitalStaff(keys.API_URL, {
      id: anchor, hospital_id: siteA, role: 'receptionist', full_name: 'Scoped synthetic operator',
      pin_hash: await hashPin(pin), auth_user_id: subject,
    });
    const factor = randomUUID();
    seedSyntheticHospitalFactor(keys.API_URL, anchor, factor, encryptTotp(isolatedSecret, factor, 'test', key));
    await ok(database.from('staff_identities').insert({ staff_id: anchor, verified_audit_id: await audit('staff_identity_verified', anchor) }));
    const otherUser = await addUser('hospital', secondary);
    expect(otherUser.error).toBeNull();
    seedSyntheticHospitalStaff(keys.API_URL, { id: secondary, hospital_id: siteA, role: 'receptionist',
      full_name: 'Another synthetic shared operator', pin_hash: await hashPin(pin), auth_user_id: otherUser.data.user!.id });
    const otherFactor = randomUUID();
    seedSyntheticHospitalFactor(keys.API_URL, secondary, otherFactor, encryptTotp(secondarySecret, otherFactor, 'test', key));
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
    policyFixtureSql("INSERT INTO ocais_private.staff_professional_verifications(" +
      "doctor_id,hospital_id,staff_id,version,state,professional,evidence_hash,maker_text,checker_text,decided_at) VALUES (" +
      [doctor, siteA, anchor].map(fixtureLiteral).join(",") + ",1,'verified'," +
      fixtureLiteral(JSON.stringify({
        professionalTitle: "Dr", primarySpecialty: "Fixture", qualifications: "MBBS",
        registrationNumber: "SYN-AUTH", registrationAuthority: "Synthetic Council",
        experienceYears: 0, languages: ["English"],
      })) + "::jsonb," + fixtureLiteral("a".repeat(64)) +
      ",'fixture:maker','fixture:checker',clock_timestamp())");
    await ok(database.from('staff_role_grants').insert({ id: adminB, membership_id: membershipB, hospital_id: siteB, role: 'admin' }));
  }, 30_000);

  afterAll(async () => {
    // Canonical history intentionally cannot be removed by the service role.
    // Disable the synthetic credential and invalidate its native sessions.
    policyFixtureSql("UPDATE public.staff_identities SET revoked_at=clock_timestamp() WHERE staff_id IN (" +
      [anchor, secondary].map(fixtureLiteral).join(",") + ")");
    await database.rpc('invalidate_operator_sessions', { p_account_id: anchor, p_portal: 'hospital', p_reset_mfa: false });
    await database.rpc('invalidate_operator_sessions', { p_account_id: secondary, p_portal: 'hospital', p_reset_mfa: false });
    removeSyntheticHospitalFactor(keys.API_URL, anchor);
    removeSyntheticHospitalFactor(keys.API_URL, secondary);
    policyFixtureSql("UPDATE public.platform_operators SET disabled_at=clock_timestamp() WHERE id=" + fixtureLiteral(approver));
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
      policyFixtureSql("INSERT INTO ocais_private.staff_professional_verifications(" +
        "doctor_id,hospital_id,staff_id,version,state,professional,evidence_hash,maker_text,checker_text,decided_at) VALUES (" +
        [assignment, branch, anchor].map(fixtureLiteral).join(",") + ",1,'verified'," +
        fixtureLiteral(JSON.stringify({
          professionalTitle: "Dr", primarySpecialty: "Fixture", qualifications: "MBBS",
          registrationNumber: "SYN-ROLE", registrationAuthority: "Synthetic Council",
          experienceYears: 0, languages: ["English"],
        })) + "::jsonb," + fixtureLiteral("b".repeat(64)) +
        ",'fixture:maker','fixture:checker',clock_timestamp())");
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
    expect((await database.from('staff_memberships').update({ revoked_at: stamp }).eq('id', membershipB)).error?.code).toBe('42501');
    policyFixtureSql("UPDATE public.staff_memberships SET revoked_at=clock_timestamp() WHERE id=" + fixtureLiteral(membershipB));
    expect((await database.rpc('resolve_staff_login_grant', {
      p_staff_id: anchor, p_hospital_id: siteB, p_role: 'receptionist',
    })).data).toBeNull();
    expect(await scope(session!.accessToken)).toBe('admin');

    expect((await database.from('staff_role_grants').update({ revoked_at: stamp }).eq('id', adminB)).error).not.toBeNull();
    const revocation = await audit('staff_role_revoked', adminB, siteB);
    expect((await database.from('staff_role_grants').update({ revoked_at: stamp, revocation_audit_id: revocation }).eq('id', adminB)).error?.code).toBe('42501');
    policyFixtureSql("UPDATE public.staff_role_grants SET revoked_at=clock_timestamp(),revocation_audit_id=" +
      fixtureLiteral(revocation) + " WHERE id=" + fixtureLiteral(adminB));
    expect((await database.rpc('resolve_staff_login_grant', {
      p_staff_id: anchor, p_hospital_id: siteA, p_role: 'doctor',
    })).data).toBe(doctorA);
    expect(await scope(session!.accessToken)).toBe('admin');
    expect((await database.from('staff_identities').update({ revoked_at: stamp }).eq('staff_id', anchor)).error?.code).toBe('42501');
    policyFixtureSql("UPDATE public.staff_identities SET revoked_at=clock_timestamp() WHERE staff_id=" + fixtureLiteral(anchor));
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

function policyFixtureSql(sql: string) {
  return syntheticAuthSql(keys.API_URL, sql);
}

describe('Independent privileged actions with signed Supabase identities', () => {
  const credential = 'synthetic research gardens near a quiet harbor';
  const hospitalPin = '39716284';

  async function principal(portal: 'admin' | 'hospital', hospitalId = own, role: 'admin' | 'receptionist' = 'admin') {
    const id = randomUUID();
    const user = await database.auth.admin.createUser({
      email: portal + '-' + id + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'),
      email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
    });
    expect(user.error).toBeNull();
    const userId = user.data.user!.id;
    if (portal === 'hospital') {
      seedSyntheticHospitalStaff(keys.API_URL, {
        id, auth_user_id: userId, hospital_id: hospitalId, role, full_name: 'Synthetic privileged subject',
        pin_hash: await hashPin(hospitalPin),
      });
    }
    const factor = randomUUID();
    const { secret: factorSecret } = createTotp('Synthetic privileged factor');
    const encrypted = encryptTotp(factorSecret, factor, 'test', key);
    if (portal === 'admin') {
      const digest = await hashPassword(credential, async () => false);
      policyFixtureSql(`
        INSERT INTO public.platform_operators(id,auth_user_id,password_hash)
        VALUES ('${id}','${userId}',${fixtureLiteral(digest)});
        INSERT INTO public.auth_factors(id,portal,account_id,encrypted_secret)
        VALUES ('${factor}','admin','${id}',${fixtureLiteral(encrypted)});
      `);
    } else {
      seedSyntheticHospitalFactor(keys.API_URL, id, factor, encrypted);
    }
    return {
      id, factor, userId, portal,
      nextCode: () => totpCode(factorSecret, Date.now() + 30_000),
      async signIn(offset = 0) {
        const ip = portal === 'admin' ? '192.0.2.152' : '192.0.2.153';
        const start = await auth.beginOperatorChallenge(portal, id, portal === 'admin' ? credential : hospitalPin, ip);
        expect(start).not.toBeNull();
        const session = await auth.completeOperatorChallenge(portal, start!, totpCode(factorSecret, Date.now() + offset), ip);
        expect(session).not.toBeNull();
        return session!;
      },
      async close() {
        await database.rpc('invalidate_operator_sessions', { p_account_id: id, p_portal: portal, p_reset_mfa: false });
        if (portal === 'admin') removeSyntheticPlatformOperator(keys.API_URL, id);
        else {
          removeSyntheticHospitalFactor(keys.API_URL, id);
          policyFixtureSql('DELETE FROM public.staff_accounts WHERE id=' + fixtureLiteral(id));
        }
        await database.auth.admin.deleteUser(userId);
      },
    };
  }


  it('requires independent patient authority and replaces only the enrolled factor behind a durable recovery hold', async () => {
    const mobile = '+15550100124';
    const patientId = randomUUID();
    const requester = await principal('admin');
    const alternate = await principal('admin');
    const reviewer = await principal('admin');
    const actors = [requester, alternate, reviewer];
    const actorIds = actors.map(actor => fixtureLiteral(actor.id)).join(',');
    const proof = await requester.signIn();
    const alternateProof = await alternate.signIn();
    const decision = await reviewer.signIn();
    const requestHash = hashToken(proof.token);
    let reviewHash = hashToken(decision.token);
    const person = randomUUID();
    const config = { service: database, createAuthClient: publicClient, issuer: keys.API_URL + '/auth/v1',
      keyId: 'test', keys: { test: randomBytes(32) }, totpKeys: { test: key } };
    const rate = randomBytes(32);
    const store = createPortalSessionStore(config, auth);
    const patient = createPatientPortal(config, store, rate);
    const recovery = createPatientRecovery(config, rate);
    const receipts: string[] = [];
    let userId: string | undefined;
    let nextOtpAt = 0;
    const ip = '192.0.2.188';

    async function spacedOtp<T>(send: () => Promise<T>) {
      const delay = nextOtpAt - performance.now();
      if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
      const result = await send();
      // GoTrue starts its resend window at the server-side send, not the start of our request.
      nextOtpAt = performance.now() + 5_100;
      return result;
    }
    async function sendOtp() {
      const client = publicClient();
      expect((await spacedOtp(() => client.auth.signInWithOtp({ phone: mobile }))).error).toBeNull();
      return client;
    }
    async function intake(lane: number) {
      const reference = await recovery.intake('192.0.2.' + lane);
      const hash = hashToken(reference);
      if (!reference || !hash) throw new Error('Synthetic case could not be created');
      receipts.push(fixtureLiteral(hash));
      return { reference, hash };
    }
    const request = (digest: string, action = 'replace_factor') => database.rpc('request_patient_recovery', {
      p_actor_hash: requestHash, p_intake_hash: digest, p_patient: patientId, p_action: action,
      p_hospital: null, p_appointment: null, p_method: 'attended', p_evidence: randomUUID(), p_corroboration: randomUUID(),
    });
    const approve = (id: string, revision: number, actor = reviewHash, disposition = 'approve') =>
      database.rpc('review_patient_recovery', { p_actor_hash: actor, p_case: id, p_revision: revision, p_decision: disposition });
    const execute = (id: string, execution: string) => database.rpc('execute_patient_recovery', {
      p_actor_hash: requestHash, p_case: id, p_execution: execution,
    });
    async function invite(id: string) {
      let value = '';
      expect(await deliverPatientRecoveryInvitation(database, proof.token, id, async delivery => {
        expect(delivery.phone === mobile).toBe(true);
        value = delivery.invitation;
      })).toBe(true);
      if (!value) throw new Error('Synthetic delivery not confirmed');
      return value;
    }

    try {
      const signed = await (await sendOtp()).auth.verifyOtp({ phone: mobile, token: '968214', type: 'sms' });
      expect(signed.error).toBeNull();
      const native = signed.data.session!;
      userId = native.user.id;
      expect((await database.from('patients').insert({
        id: patientId, user_id: userId, phone: mobile, prn: randomUUID(), full_name: 'Synthetic held patient', age: 32,
      })).error).toBeNull();
      const oldSession = (await auth.openPatientSession(native.access_token, false))!;
      expect(await store.save(oldSession.token, 'patient', {
        accessToken: native.access_token, refreshToken: native.refresh_token,
      })).toBe(true);
      const initialFactor = await store.changePatientFactor(oldSession.token, 'enroll');
      if (initialFactor?.kind !== 'setup') throw new Error('Existing factor not staged');
      const oldEnvelope = await database.from('auth_challenges').select('encrypted_factor').eq('factor_id', initialFactor.factorId).single();
      const oldSecret = decryptTotp(oldEnvelope.data!.encrypted_factor, initialFactor.factorId, { test: key })!;
      expect((await store.changePatientFactor(oldSession.token, 'verify', initialFactor.factorId,
        totpCode(oldSecret, Date.now() - 30_000)))?.kind).toBe('verified');

      policyFixtureSql("INSERT INTO ocais_private.verified_operators(person_id,operator_id) VALUES " +
        ["'" + person + "','" + requester.id + "'", "'" + person + "','" + alternate.id + "'",
          "gen_random_uuid(),'" + reviewer.id + "'"].map(value => '(' + value + ')').join(',') + ';\n' +
        "INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability) SELECT id,'patient_recovery_review' " +
          "FROM ocais_private.verified_operators WHERE operator_id IN (" + actorIds + ");\n" +
        "INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability) SELECT id,'patient_recovery_request' " +
          "FROM ocais_private.verified_operators WHERE operator_id='" + requester.id + "';");
      const receipt = await intake(189);
      expect((await request(receipt.hash)).data).toBeNull();
      expect(await auth.getSession(oldSession.token, 'patient')).not.toBeNull();
      expect((await asBearer(native.access_token).from('patients').select('id').eq('id', patientId).maybeSingle()).data?.id).toBe(patientId);
      policyFixtureSql("INSERT INTO ocais_private.patient_recovery_people(patient_id,person_id,verification_ref) VALUES ('" +
        patientId + "',gen_random_uuid(),gen_random_uuid())");
      expect((await request(receipt.hash, 'change_contact')).data).toBeNull();
      const caseId = (await request(receipt.hash)).data as string;
      expect(caseId).toMatch(/^[0-9a-f-]{36}$/u);
      expect((await approve(caseId, 1, requestHash)).data).toBe(false);
      expect((await approve(caseId, 1, hashToken(alternateProof.token))).data).toBe(false);
      expect((await asBearer(native.access_token).rpc('review_patient_recovery', {
        p_actor_hash: requestHash, p_case: caseId, p_revision: 1, p_decision: 'approve',
      })).error).not.toBeNull();

      expect((await approve(caseId, 1)).data).toBe(true);
      policyFixtureSql("UPDATE ocais_private.patient_recovery_cases SET approved_until=clock_timestamp()-interval '1 second' WHERE id='" + caseId + "'");
      expect((await execute(caseId, randomUUID())).data).toBe(false);
      expect((await request(receipt.hash)).data).toBe(caseId);
      expect((await approve(caseId, 1)).data).toBe(false);
      expect((await approve(caseId, 2)).data).toBe(true);
      policyFixtureSql("UPDATE ocais_private.privileged_delegations SET revoked_at=clock_timestamp() WHERE operator_mapping=(SELECT id " +
        "FROM ocais_private.verified_operators WHERE operator_id='" + reviewer.id + "')");
      expect((await execute(caseId, randomUUID())).data).toBe(false);
      policyFixtureSql("UPDATE ocais_private.privileged_delegations SET revoked_at=NULL WHERE operator_mapping=(SELECT id " +
        "FROM ocais_private.verified_operators WHERE operator_id='" + reviewer.id + "')");
      expect((await execute(caseId, randomUUID())).data).toBe(false);
      expect((await request(receipt.hash)).data).toBe(caseId);
      expect((await approve(caseId, 3)).data).toBe(true);
      expect(await auth.revokeSession(decision.token, 'admin')).toBe(true);
      expect((await execute(caseId, randomUUID())).data).toBe(false);
      reviewHash = hashToken((await reviewer.signIn(30_000)).token);
      expect((await request(receipt.hash)).data).toBe(caseId);
      expect((await approve(caseId, 4)).data).toBe(true);

      await sendOtp();
      const pending = await patient.verifyOtp(mobile, '968214', true, ip);
      expect(pending?.result?.next).toBe('mfa');
      expect(() => policyFixtureSql(`
        BEGIN;
        CREATE FUNCTION ocais_private.synthetic_recovery_audit_failure() RETURNS trigger
        LANGUAGE plpgsql SET search_path = '' AS $$
        BEGIN RAISE EXCEPTION 'Synthetic audit refusal'; END;
        $$;
        CREATE TRIGGER synthetic_recovery_audit_failure BEFORE INSERT ON ocais_private.patient_recovery_audit
        FOR EACH ROW EXECUTE FUNCTION ocais_private.synthetic_recovery_audit_failure();
        SELECT public.execute_patient_recovery('${requestHash}','${caseId}',gen_random_uuid());
        ROLLBACK;
      `)).toThrow('(P0001)');
      expect(await auth.getSession(oldSession.token, 'patient')).not.toBeNull();
      expect(policyFixtureSql("SELECT state FROM ocais_private.patient_recovery_cases WHERE id='" + caseId + "'")).toBe('approved');
      const operations = [randomUUID(), randomUUID()];
      const executions = await Promise.all(operations.map(operation => execute(caseId, operation)));
      expect(executions.map(result => result.data).sort()).toEqual([false, true]);
      expect((await execute(caseId, operations[executions.findIndex(result => result.data)])).data).toBe(true);
      expect(await auth.getSession(oldSession.token, 'patient')).toBeNull();
      expect((await asBearer(native.access_token).from('patients').select('id').eq('id', patientId).maybeSingle()).data).toBeNull();
      expect((await publicClient().auth.refreshSession({ refresh_token: native.refresh_token })).data.session).toBeNull();
      expect(await patient.verifyMfa(pending!.token, totpCode(oldSecret), ip)).toBeNull();

      const heldNative = (await (await sendOtp()).auth.verifyOtp({ phone: mobile, token: '968214', type: 'sms' })).data.session!;
      expect(Boolean(heldNative)).toBe(true);
      expect(await auth.openPatientSession(heldNative.access_token, true)).toBeNull();
      expect((await asBearer(heldNative.access_token).from('patients').select('id').eq('id', patientId).maybeSingle()).data).toBeNull();
      const heldProof = (await publicClient().auth.getClaims(heldNative.access_token)).data!.claims;
      expect((await database.from('auth_patient_pending').insert({
        auth_session_id: heldProof.session_id, auth_user_id: userId, encrypted_state: 'synthetic-pending-probe',
        remember: true, token_hash: issueOpaqueToken().hash,
      })).error?.code).toBe('42501');
      const originalInvite = await invite(caseId);
      await invite(caseId);
      await invite(caseId);
      const activeInvite = await invite(caseId);
      expect(await deliverPatientRecoveryInvitation(database, proof.token, caseId, async () => {
        throw new Error('Exceeded permitted reissues');
      })).toBe(false);
      expect(await recovery.prepare(receipt.reference, originalInvite, '968214', ip)).toBeNull();
      expect(await recovery.prepare(issueOpaqueToken().value, activeInvite, '968214', ip)).toBeNull();
      await spacedOtp(() => recovery.requestOtp(receipt.reference, activeInvite, ip));
      expect(await recovery.prepare(receipt.reference, activeInvite, '709214', ip)).toBeNull();
      expect(policyFixtureSql("SELECT holds FROM ocais_private.patient_recovery_cases WHERE id='" + caseId + "'")).toBe('t');
      const staged = await recovery.prepare(receipt.reference, activeInvite, '968214', ip);
      if (!staged) throw new Error('Verified joined contact could not prepare');
      expect(await recovery.prepare(receipt.reference, activeInvite, '968214', ip)).toBeNull();
      const [factorId, envelope] = policyFixtureSql("SELECT factor_id,encrypted_factor FROM ocais_private.patient_recovery_cases WHERE id='" + caseId + "'").split('|');
      const newSecret = decryptTotp(envelope, factorId, { test: key })!;
      const confirmation = await Promise.all([1, 2].map(() => recovery.confirm(receipt.reference, staged.enrollment, totpCode(newSecret), ip)));
      expect(confirmation.sort()).toEqual([false, true]);
      expect(await recovery.confirm(receipt.reference, staged.enrollment, totpCode(newSecret), ip)).toBe(false);
      expect(await auth.openPatientSession(heldNative.access_token, true)).toBeNull();
      expect((await publicClient().auth.refreshSession({ refresh_token: heldNative.refresh_token })).data.session).toBeNull();
      expect((await database.from('patients').select('id,user_id,phone').eq('id', patientId).single()).data)
        .toEqual({ id: patientId, user_id: userId, phone: mobile });

      await sendOtp();
      const fresh = await patient.verifyOtp(mobile, '968214', false, ip);
      expect(fresh?.result?.next).toBe('mfa');
      const newCode = totpCode(newSecret, Date.now() + 30_000);
      const oldCode = totpCode(oldSecret);
      expect(await patient.verifyMfa(fresh!.token, oldCode === newCode ? '000000' : oldCode, ip)).toBeNull();
      expect((await patient.verifyMfa(fresh!.token, newCode, ip))?.next).toBe('dashboard');
      expect(policyFixtureSql("SELECT count(*) FROM ocais_private.patient_recovery_audit WHERE case_id='" + caseId +
        "' AND event IN ('hold_applied','contact_proved_enrollment_prepared','factor_replaced')")).toBe('3');

      const rejection = await intake(190);
      const rejected = (await request(rejection.hash, 'contain')).data as string;
      expect((await approve(rejected, 1, reviewHash, 'dispute')).data).toBe(true);
      policyFixtureSql("UPDATE ocais_private.patient_recovery_cases SET decided_at=clock_timestamp()-interval '8 days' WHERE id='" + rejected + "'");
      await recovery.appeal(rejection.reference, ip);
      expect(policyFixtureSql("SELECT appealed_at IS NULL FROM ocais_private.patient_recovery_cases WHERE id='" + rejected + "'")).toBe('t');
      policyFixtureSql("UPDATE ocais_private.patient_recovery_cases SET decided_at=clock_timestamp()-interval '1 day' WHERE id='" + rejected + "'");
      await recovery.appeal(rejection.reference, ip);
      expect(policyFixtureSql("SELECT appealed_at IS NOT NULL FROM ocais_private.patient_recovery_cases WHERE id='" + rejected + "'")).toBe('t');
      expect((await execute(rejected, randomUUID())).data).toBe(false);

      const containment = (await request((await intake(191)).hash, 'contain')).data as string;
      expect((await approve(containment, 1)).data).toBe(true);
      expect((await execute(containment, randomUUID())).data).toBe(true);
      expect((await database.from('auth_factors').select('id').eq('portal', 'patient').eq('patient_id', patientId).single()).data?.id)
        .toBe(factorId);

      const stalled = await intake(192);
      const stalledId = (await request(stalled.hash)).data as string;
      expect((await approve(stalledId, 1)).data).toBe(true);
      expect((await execute(stalledId, randomUUID())).data).toBe(true);
      const stalledInvite = await invite(stalledId);
      for (let attempt = 1; attempt <= 6; attempt++) {
        const claim = await database.rpc('take_patient_recovery_attempt', {
          p_intake_hash: stalled.hash, p_proof_hash: hashToken(stalledInvite), p_prepared: false,
        });
        expect(claim.data?.attempt ?? null).toBe(attempt <= 5 ? attempt : null);
      }
      expect(await deliverPatientRecoveryInvitation(database, proof.token, stalledId, async () => {
        throw new Error('Attempt limit must deny reissue');
      })).toBe(false);
      policyFixtureSql("UPDATE ocais_private.patient_recovery_cases SET approved_until=clock_timestamp()-interval '1 second'," +
        "invitation_until=clock_timestamp()-interval '2 seconds' WHERE id='" + stalledId + "'");
      expect(policyFixtureSql("SELECT holds FROM ocais_private.patient_recovery_cases WHERE id='" + stalledId + "'")).toBe('t');

      const renewed = await intake(193);
      const renewalId = (await request(renewed.hash)).data as string;
      expect((await approve(renewalId, 1)).data).toBe(true);
      expect((await execute(renewalId, randomUUID())).data).toBe(true);
      expect(policyFixtureSql("SELECT state||':'||holds::text FROM ocais_private.patient_recovery_cases WHERE id='" + stalledId + "'"))
        .toBe('revoked:false');
      const renewalInvite = await invite(renewalId);
      const mismatch = await database.auth.admin.updateUserById(userId!, { phone: '+15550100126', phone_confirm: true });
      expect(mismatch.error).toBeNull();
      expect((await database.rpc('patient_recovery_otp_destination', {
        p_intake_hash: renewed.hash, p_invitation_hash: hashToken(renewalInvite),
      })).data).toBeNull();
      expect(await recovery.prepare(renewed.reference, renewalInvite, '968214', ip)).toBeNull();
      expect(policyFixtureSql("SELECT holds FROM ocais_private.patient_recovery_cases WHERE id='" + renewalId + "'")).toBe('t');
    } finally {
      policyFixtureSql(
        (receipts.length ? "DELETE FROM ocais_private.patient_recovery_audit WHERE case_id IN (SELECT id FROM ocais_private.patient_recovery_cases WHERE intake_hash IN (" + receipts.join(',') + "));" +
          "DELETE FROM ocais_private.patient_recovery_cases WHERE intake_hash IN (" + receipts.join(',') + ");" : '') +
        "DELETE FROM ocais_private.patient_recovery_people WHERE patient_id='" + patientId + "';" +
        "DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN (" + actorIds + "));" +
        "DELETE FROM ocais_private.verified_operators WHERE operator_id IN (" + actorIds + ");");
      await database.from('patients').delete().eq('id', patientId);
      if (userId) await database.auth.admin.deleteUser(userId);
      for (const actor of actors) await actor.close();
    }
  }, 125_000);


  it('records only an exact historical disposition with independent same-hospital review', async () => {
    const sponsor = await principal('hospital');
    const reviewer = await principal('hospital');
    const outsider = await principal('hospital', other);
    const actors = [sponsor, reviewer, outsider];
    const ids = actors.map(actor => fixtureLiteral(actor.id)).join(',');
    const sponsorLogin = await sponsor.signIn();
    const reviewerLogin = await reviewer.signIn();
    const outsiderLogin = await outsider.signIn();
    const beneficiary = randomUUID();
    const claimant = randomUUID();
    const source = randomUUID();
    const record = randomUUID();
    const adult = randomUUID();
    const familyRecord = randomUUID();
    const mobile = '+15550100124';
    const otherMobile = '+15550100125';
    const ownedUsers: string[] = [];
    const intakeHashes: string[] = [];
    const start = async () => {
      const reference = issueOpaqueToken();
      expect((await database.rpc('intake_patient_recovery', { p_intake_hash: reference.hash })).data).toBe(true);
      intakeHashes.push(fixtureLiteral(reference.hash));
      return reference.hash;
    };
    const request = (digest: string, patientId: string, hospitalId = own, appointmentId = record) =>
      database.rpc('request_patient_recovery', {
        p_actor_hash: hashToken(sponsorLogin.token), p_intake_hash: digest, p_patient: patientId,
        p_action: 'historical_disposition', p_hospital: hospitalId, p_appointment: appointmentId,
        p_method: 'attended', p_evidence: randomUUID(), p_corroboration: randomUUID(),
      });
    const review = (caseId: string, token = reviewerLogin.token) => database.rpc('review_patient_recovery', {
      p_actor_hash: hashToken(token), p_case: caseId, p_revision: 1, p_decision: 'approve',
    });
    const execute = (caseId: string, execution = randomUUID()) => database.rpc('execute_patient_recovery', {
      p_actor_hash: hashToken(sponsorLogin.token), p_case: caseId, p_execution: execution,
    });

    try {
      const native = publicClient();
      expect((await native.auth.signInWithOtp({ phone: mobile })).error).toBeNull();
      const login = await native.auth.verifyOtp({ phone: mobile, token: '968214', type: 'sms' });
      expect(login.error).toBeNull();
      const owner = login.data.user!.id;
      ownedUsers.push(owner);
      const competitor = await database.auth.admin.createUser({ phone: otherMobile, phone_confirm: true });
      expect(competitor.error).toBeNull();
      const challenger = competitor.data.user!.id;
      ownedUsers.push(challenger);

      expect((await database.from('patients').insert([
        { id: beneficiary, user_id: owner, phone: mobile, prn: randomUUID(), full_name: 'Synthetic claimant', age: 29 },
        { id: claimant, user_id: challenger, phone: otherMobile, prn: randomUUID(), full_name: 'Synthetic second claimant', age: 31 },
        { id: source, phone: ' +1 555-010-0124 ', prn: randomUUID(), full_name: 'Synthetic historical record', age: 34 },
      ])).error).toBeNull();
      expect((await database.from('appointments').insert({ id: record, hospital_id: own, doctor_id: stationDoctor,
        patient_id: source, token_number: 87, slot_date: '2051-02-01', slot_start_time: '09:20', slot_end_time: '09:35',
      })).error).toBeNull();
      expect((await database.from('family_members').insert({ id: adult, primary_patient_id: source,
        full_name: 'Synthetic adult family member', relationship: 'SPOUSE', age: 38,
      })).error).toBeNull();
      expect((await database.from('appointments').insert({ id: familyRecord, hospital_id: own, doctor_id: stationDoctor,
        patient_id: source, family_member_id: adult, token_number: 88, slot_date: '2051-02-01',
        slot_start_time: '09:35', slot_end_time: '09:50',
      })).error).toBeNull();
      const access = login.data.session!.access_token;
      const binding = await auth.openPatientSession(access, false);
      expect(binding).not.toBeNull();

      policyFixtureSql(`
        INSERT INTO ocais_private.patient_recovery_people(patient_id,person_id,verification_ref)
         VALUES ('${beneficiary}',gen_random_uuid(),gen_random_uuid()),('${claimant}',gen_random_uuid(),gen_random_uuid());
        INSERT INTO ocais_private.verified_operators(person_id,staff_id)
         VALUES (gen_random_uuid(),'${sponsor.id}'),(gen_random_uuid(),'${reviewer.id}'),(gen_random_uuid(),'${outsider.id}');
        INSERT INTO ocais_private.privileged_delegations(operator_mapping,hospital_id,capability)
        SELECT id,CASE WHEN staff_id='${outsider.id}' THEN '${other}'::uuid ELSE '${own}'::uuid END,
            CASE WHEN staff_id='${sponsor.id}' THEN 'patient_history_request' ELSE 'patient_history_review' END
        FROM ocais_private.verified_operators WHERE staff_id IN (${ids});
      `);
      const intake = await start();
      expect((await request(intake, beneficiary, other)).data).toBeNull();
      expect((await request(intake, beneficiary, own, randomUUID())).data).toBeNull();
      expect((await request(intake, beneficiary, own, familyRecord)).data).toBeNull();
      const accepted = (await request(intake, beneficiary)).data as string;
      expect(accepted).toMatch(/^[0-9a-f-]{36}$/u);
      expect((await review(accepted, outsiderLogin.token)).data).toBe(false);
      expect((await review(accepted)).data).toBe(true);
      expect((await execute(accepted)).data).toBe(true);
      expect(await auth.getSession(binding!.token, 'patient')).not.toBeNull();
      expect((await asBearer(access).from('patients').select('id').eq('id', source).maybeSingle()).data).toBeNull();
      expect((await asBearer(access).from('appointments').select('id').eq('id', record).maybeSingle()).data).toBeNull();
      expect((await asBearer(access).from('family_members').select('id').eq('id', adult).maybeSingle()).data).toBeNull();
      expect((await asBearer(access).from('appointments').select('id').eq('id', familyRecord).maybeSingle()).data).toBeNull();
      expect((await database.from('appointments').select('patient_id,hospital_id').eq('id', record).single()).data)
        .toEqual({ patient_id: source, hospital_id: own });
      expect((await database.from('patients').select('user_id,phone').eq('id', source).single()).data)
        .toEqual({ user_id: null, phone: ' +1 555-010-0124 ' });

      const conflicting = (await request(await start(), claimant)).data as string;
      expect((await review(conflicting)).data).toBe(true);
      const operation = randomUUID();
      expect((await execute(conflicting, operation)).data).toBe(false);
      expect((await execute(conflicting, operation)).data).toBe(false);
      expect(policyFixtureSql("SELECT state FROM ocais_private.patient_recovery_cases WHERE id='" + conflicting + "'")).toBe('disputed');
      expect((await asBearer(access).schema('ocais_private').from('patient_recovery_cases').select('id')).error).not.toBeNull();
    } finally {
      const receipts = intakeHashes.join(',');
      if (receipts) policyFixtureSql("DELETE FROM ocais_private.patient_recovery_audit WHERE case_id IN (SELECT id FROM " +
        "ocais_private.patient_recovery_cases WHERE intake_hash IN (" + receipts + "));" +
        "DELETE FROM ocais_private.patient_recovery_cases WHERE intake_hash IN (" + receipts + ");");
      policyFixtureSql("DELETE FROM ocais_private.patient_recovery_people WHERE patient_id IN ('" + beneficiary + "','" + claimant + "');" +
        "DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN (SELECT id FROM ocais_private.verified_operators WHERE staff_id IN (" + ids + "));" +
        "DELETE FROM ocais_private.verified_operators WHERE staff_id IN (" + ids + ");");
      await database.from('appointments').delete().in('id', [record, familyRecord]);
      await database.from('family_members').delete().eq('id', adult);
      await database.from('patients').delete().in('id', [beneficiary, claimant, source]);
      for (const user of ownedUsers) await database.auth.admin.deleteUser(user);
      for (const actor of actors) await actor.close();
    }
  }, 50_000);

  it('denies both local resets and trusted MFA reset for a legacy administrator without changing their factor or access', async () => {
    const actor = await principal('hospital');
    const subject = await principal('hospital');
    try {
      const signed = await actor.signIn();
      const protectedSession = await subject.signIn();
      const args = { p_actor_session_hash: hashToken(signed.token), p_target_id: subject.id };
      const saved = async () => (await database.from('staff_accounts').select('credential_version,pin_hash').eq('id', subject.id).single()).data;
      const before = await saved();
      for (const factorReset of [false, true]) {
        const result = await database.rpc('reset_hospital_operator', {
          ...args, p_new_hash: factorReset ? null : await hashPin('49631582'),
          p_invitation_hash: factorReset ? randomBytes(32).toString('hex') : null, p_request_id: randomUUID(),
        });
        expect(result.error).toBeNull();
        expect(result.data).toBe(false);
      }
      const direct = await database.rpc('invalidate_operator_sessions', {
        p_account_id: subject.id, p_portal: 'hospital', p_reset_mfa: true,
      });
      expect(direct.error).toBeNull();
      expect(direct.data).toBe(false);
      expect(await saved()).toEqual(before);
      expect((await database.from('auth_factors').select('id').eq('id', subject.factor).single()).data?.id).toBe(subject.factor);
      expect(await auth.getSession(protectedSession.token, 'hospital')).not.toBeNull();
    } finally {
      await actor.close();
      await subject.close();
    }
  }, 30_000);

  it('denies legacy staff recovery while preserving ordinary revocation and unrelated signed access', async () => {
    const actor = await principal('hospital');
    const subject = await principal('hospital', own, 'receptionist');
    const unrelated = await principal('hospital', other, 'receptionist');
    try {
      const reviewer = await actor.signIn();
      const signed = await subject.signIn();
      const unaffected = await unrelated.signIn();
      const role = (accessToken: string) => asBearer(accessToken).rpc('current_user_role');
      expect((await role(signed.accessToken)).data).toBe('receptionist');
      expect((await role(unaffected.accessToken)).data).toBe('receptionist');

      const newHash = await hashPin('49631582');
      const invitation = issueOpaqueToken();
      const reset = await database.rpc('reset_hospital_operator', {
        p_actor_session_hash: hashToken(reviewer.token), p_target_id: subject.id,
        p_new_hash: newHash, p_invitation_hash: invitation.hash, p_request_id: randomUUID(),
      });
      expect(reset.error).toBeNull();
      expect(reset.data).toBe(false);
      const onboarding = {
        p_account_id: subject.id, p_hospital_id: own, p_portal: 'hospital', p_auth_user_id: subject.userId,
        p_credential_hash: newHash, p_invitation_hash: invitation.hash, p_operator_reference: randomUUID(),
      };
      for (const recovery of [false, true]) {
        const result = await database.rpc('issue_operator_onboarding', { ...onboarding, p_recovery: recovery });
        expect(result.error).toBeNull();
        expect(result.data).toBe(false);
      }
      expect((await database.from('staff_accounts').update({ pin_hash: newHash }).eq('id', subject.id)).error?.code)
        .toBe('42501');
      expect((await database.from('auth_factors').delete().eq('id', subject.factor)).error?.code).toBe('42501');
      const resetMfa = await database.rpc('invalidate_operator_sessions', {
        p_account_id: subject.id, p_portal: 'hospital', p_reset_mfa: true,
      });
      expect(resetMfa.error).toBeNull();
      expect(resetMfa.data).toBe(false);
      expect((await role(signed.accessToken)).data).toBe('receptionist');
      expect(await auth.getSession(signed.token, 'hospital')).not.toBeNull();

      const link = await database.auth.admin.generateLink({
        type: 'magiclink', email: 'hospital-' + subject.id + '@staff.ocais.invalid',
      });
      expect(link.error).toBeNull();
      const native = await publicClient().auth.verifyOtp({ token_hash: link.data.properties!.hashed_token, type: 'magiclink' });
      expect(native.error).toBeNull();
      expect(native.data.user?.id).toBe(subject.userId);
      const firstClaims = await publicClient().auth.getClaims(signed.accessToken);
      const secondClaims = await publicClient().auth.getClaims(native.data.session!.access_token);
      expect(firstClaims.data?.claims.session_id).toBeTruthy();
      expect(secondClaims.data?.claims.session_id).toBeTruthy();
      expect(secondClaims.data?.claims.session_id).not.toBe(firstClaims.data?.claims.session_id);

      const pending = await auth.beginOperatorChallenge('hospital', subject.id, hospitalPin, '192.0.2.153');
      expect(pending).toBeTruthy();
      expect(await auth.revokeOperatorSessions(subject.id, 'hospital')).toBe(true);
      expect(await auth.getSession(signed.token, 'hospital')).toBeNull();
      expect((await role(signed.accessToken)).data).toBeNull();
      expect((await role(unaffected.accessToken)).data).toBe('receptionist');
      expect(await auth.completeOperatorChallenge('hospital', pending!, subject.nextCode(), '192.0.2.153')).toBeNull();
      for (const credential of [signed.refreshToken, native.data.session!.refresh_token]) {
        expect((await publicClient().auth.refreshSession({ refresh_token: credential })).data.session).toBeNull();
      }
      const unchanged = await database.from('auth_factors').select('id').eq('id', subject.factor).single();
      expect(unchanged.data?.id).toBe(subject.factor);
      const fresh = await subject.signIn(30_000);
      const freshClaims = await publicClient().auth.getClaims(fresh.accessToken);
      expect(freshClaims.data?.claims.sub).toBe(subject.userId);
      expect((await role(fresh.accessToken)).data).toBe('receptionist');
      expect((await role(signed.accessToken)).data).toBeNull();
    } finally {
      await subject.close();
      await unrelated.close();
      await actor.close();
    }
  }, 45_000);

  it('binds an independent scoped decision and revocations, serializes suspension, and contains at zero', async () => {
    const requester = await principal('admin');
    const reviewer = await principal('admin');
    const alternate = await principal('admin');
    const outsider = await principal('admin');
    const target = await principal('hospital');
    const replacement = await principal('hospital');
    const entries = [requester, reviewer, alternate, outsider, target, replacement];
    const maps = entries.map(() => randomUUID());
    const people = entries.map(() => randomUUID());
    people[2] = people[0];
    const delegations: string[] = [];
    const add = (index: number, site: string, caps: string[]) => {
      for (const cap of caps) delegations.push("('" + maps[index] + "','" + site + "','" + cap + "')");
    };
    add(0, own, ['request','review','execute','contain']);
    add(1, own, ['review']);
    add(2, own, ['review']);
    add(3, other, ['review']);
    delegations.push("('" + maps[0] + "',NULL,'contain')");
    const reviewerGrant = randomUUID();
    const quotedMaps = maps.map(id => "'" + id + "'").join(',');
    try {
      const rows = entries.map((actor,index) =>
        "('" + maps[index] + "','" + people[index] + "'," +
        (actor.portal === 'admin' ? "NULL,'" + actor.id + "'" : "'" + actor.id + "',NULL") + ')');
      policyFixtureSql(`
        INSERT INTO ocais_private.verified_operators(id,person_id,staff_id,operator_id) VALUES ${rows.join(',')};
        INSERT INTO ocais_private.privileged_delegations(operator_mapping,hospital_id,capability) VALUES ${delegations.join(',')};
        UPDATE ocais_private.privileged_delegations SET id='${reviewerGrant}' WHERE operator_mapping='${maps[1]}';
      `);
      const sponsor = await requester.signIn();
      const decision = await reviewer.signIn();
      const samePerson = await alternate.signIn();
      const wrongTenant = await outsider.signIn();
      const oldTarget = await target.signIn();
      const oldReplacement = await replacement.signIn();
      const sponsorHash = hashToken(sponsor.token)!;
      const reviewerHash = hashToken(decision.token)!;
      const request = async (subject = maps[4]) => {
        const result = await database.rpc('request_operator_suspension', {
          p_actor_hash: sponsorHash, p_subject: subject, p_hospital: own, p_evidence: randomUUID(),
        });
        expect(result.error).toBeNull();
        expect(result.data).toMatch(/^[0-9a-f-]{36}$/u);
        return result.data as string;
      };
      const review = async (id: string, actorHash = reviewerHash, revision = 1) => {
        const result = await database.rpc('review_operator_suspension', {
          p_actor_hash: actorHash, p_case: id, p_revision: revision, p_approve: true,
        });
        expect(result.error).toBeNull();
        return result.data;
      };
      const execute = async (id: string, op = randomUUID()) => {
        const result = await database.rpc('execute_operator_suspension', { p_actor_hash: sponsorHash, p_case: id, p_execution: op });
        expect(result.error).toBeNull();
        return result.data;
      };
      const setReady = (mapping: string) => policyFixtureSql(
        "UPDATE ocais_private.verified_operators SET ready_at=clock_timestamp() WHERE id='" + mapping + "'",
      );

      const revised = await request();
      expect(await execute(revised)).toBeNull();
      const wrongAction = await database.rpc('execute_operator_suspension', {
        p_actor_hash: reviewerHash, p_case: revised, p_execution: randomUUID(),
      });
      expect(wrongAction.error).toBeNull();
      expect(wrongAction.data).toBeNull();
      expect(await review(revised, sponsorHash)).toBe(false);
      expect(await review(revised, hashToken(samePerson.token)!)).toBe(false);
      expect(await review(revised, hashToken(wrongTenant.token)!)).toBe(false);
      expect(await review(revised, hashToken(oldTarget.token)!)).toBe(false);
      expect((await asBearer(decision.accessToken).rpc('review_operator_suspension', {
        p_actor_hash: reviewerHash, p_case: revised, p_revision: 1, p_approve: true,
      })).error).not.toBeNull();
      expect(await review(revised)).toBe(true);
      expect((await database.rpc('revise_operator_suspension', {
        p_actor_hash: sponsorHash, p_case: revised, p_evidence: randomUUID(),
      })).data).toBe(true);
      expect(await execute(revised)).toBeNull();
      expect(await review(revised)).toBe(false);
      expect(await review(revised, reviewerHash, 2)).toBe(true);
      policyFixtureSql("UPDATE ocais_private.privileged_delegations SET revoked_at=now() WHERE id='" + reviewerGrant + "'");
      expect(await execute(revised)).toBeNull();
      policyFixtureSql("UPDATE ocais_private.privileged_delegations SET revoked_at=NULL WHERE id='" + reviewerGrant + "'");
      expect(await execute(revised)).toBeNull();

      const expired = await request();
      expect(await review(expired)).toBe(true);
      policyFixtureSql("UPDATE ocais_private.privileged_suspensions SET approved_until=now()-interval '1 second' WHERE id='" + expired + "'");
      expect(await execute(expired)).toBeNull();

      setReady(maps[4]);
      const last = await request();
      expect(await review(last)).toBe(true);
      expect(await execute(last)).toBeNull();
      expect(await auth.getSession(oldTarget.token, 'hospital')).not.toBeNull();

      setReady(maps[5]);
      const targetCase = await request();
      const replacementCase = await request(maps[5]);
      expect(await review(targetCase)).toBe(true);
      expect(await review(replacementCase)).toBe(true);
      const targetOp = randomUUID();
      const replacementOp = randomUUID();
      const outcomes = await Promise.all([
        execute(targetCase,targetOp), execute(replacementCase,replacementOp),
        execute(targetCase,targetOp), execute(replacementCase,replacementOp),
      ]);
      expect(outcomes.filter(x => x === 'consumed')).toHaveLength(1);
      expect(outcomes.filter(x => x === 'already_consumed')).toHaveLength(1);
      const targetWon = outcomes[0] === 'consumed' || outcomes[2] === 'consumed';
      const caseId = targetWon ? targetCase : replacementCase;
      const losingCase = targetWon ? replacementCase : targetCase;
      const gone = targetWon ? oldTarget : oldReplacement;
      const survivor = targetWon ? oldReplacement : oldTarget;
      const survivorMapping = maps[targetWon ? 5 : 4];
      expect(await execute(caseId,targetWon ? targetOp : replacementOp)).toBe('already_consumed');
      expect(await execute(caseId)).toBeNull();
      expect(await auth.getSession(gone.token, 'hospital')).toBeNull();
      expect((await asBearer(gone.accessToken).rpc('read_hospital_operations', { p_hospital_id: own })).data).toBeNull();
      expect((await publicClient().auth.refreshSession({refresh_token: gone.refreshToken})).data.session).toBeNull();
      expect(await auth.getSession(survivor.token, 'hospital')).not.toBeNull();
      expect(policyFixtureSql("SELECT state FROM ocais_private.privileged_suspensions WHERE id='" + losingCase + "'")).toBe('failed');

      const pending = await request(survivorMapping);
      expect(await review(pending)).toBe(true);
      expect(await auth.revokeSession(decision.token, 'admin')).toBe(true);
      expect(await execute(pending)).toBeNull();
      const survivorAccount = targetWon ? replacement : target;
      const priorChallenge = await auth.beginOperatorChallenge('hospital',survivorAccount.id,hospitalPin,'192.0.2.154');
      expect(priorChallenge).not.toBeNull();
      const unauthorized = await database.rpc('contain_compromised_operator', {
        p_actor_hash: hashToken(wrongTenant.token), p_subject: survivorMapping, p_hospital: own, p_evidence: randomUUID(),
      });
      expect(unauthorized.data).toBe(false);
      const contained = await database.rpc('contain_compromised_operator', {
        p_actor_hash: sponsorHash, p_subject: survivorMapping, p_hospital: own, p_evidence: randomUUID(),
      });
      expect(contained.error).toBeNull();
      expect(contained.data).toBe(true);
      expect(await auth.getSession(survivor.token, 'hospital')).toBeNull();
      expect((await asBearer(survivor.accessToken).rpc('read_hospital_operations', { p_hospital_id: own })).data).toBeNull();
      const containedId = survivorAccount.id;
      expect(await auth.completeOperatorChallenge('hospital',priorChallenge!,survivorAccount.nextCode(),'192.0.2.154')).toBeNull();
      expect(await auth.beginOperatorChallenge('hospital',containedId,hospitalPin,'192.0.2.154')).toBeNull();
      expect((await database.from('auth_operator_invitations').select('account_id').eq('account_id', containedId)).data).toEqual([]);

      setReady(maps[3]);
      expect(() => policyFixtureSql("UPDATE public.platform_operators SET disabled_at=clock_timestamp() WHERE id=" +
        fixtureLiteral(outsider.id))).toThrow('(P5001)');
      expect(await auth.getSession(wrongTenant.token,'admin')).not.toBeNull();
      const platformContainment = await database.rpc('contain_compromised_operator', {
        p_actor_hash: sponsorHash, p_subject: maps[3], p_hospital: null, p_evidence: randomUUID(),
      });
      expect(platformContainment.error).toBeNull();
      expect(platformContainment.data).toBe(true);
      expect(await auth.getSession(wrongTenant.token,'admin')).toBeNull();
    } finally {
      policyFixtureSql(`
        DELETE FROM ocais_private.privileged_suspensions WHERE subject_id IN (${quotedMaps});
        DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN (${quotedMaps});
        DELETE FROM ocais_private.verified_operators WHERE id IN (${quotedMaps});
      `);
      for (const actor of entries) await actor.close();
    }
  }, 60_000);
});

it('witnesses a first appointment and last-operator recovery with bound, one-use custodian quorum', async () => {
  const initialPassword = 'synthetic lanterns illuminate the orchard at twilight';
  const nomineePassword = 'synthetic wildflowers gather where the stream bends';
  const replacementPassword = 'synthetic winter constellations over the quiet mountains';
  const sponsor = randomUUID();
  const alternate = randomUUID();
  const responder = randomUUID();
  const nominee = randomUUID();
  const sponsorPerson = randomUUID();
  const nomineePerson = randomUUID();
  const environment = randomUUID();
  const ids = [sponsor, alternate, responder, nominee].map(fixtureLiteral).join(',');
  const people = [sponsorPerson, sponsorPerson, randomUUID()];
  const grants = ['appoint_request', 'appoint_review', 'contain'];
  const roster = [nomineePerson, randomUUID(), randomUUID()].map(person => ({
    id: randomUUID(), version: randomUUID(), person, key: randomBytes(32),
  }));
  const blocklist = join(tmpdir(), 'ocais-synthetic-blocklist-' + randomUUID());
  const owners: string[] = [];
  let incidentActorHash: string | undefined;

  async function fixture(account: string, i: number) {
    const factor = randomUUID();
    const { secret: fixtureSecret } = createTotp('Synthetic platform fixture');
    owners.push(await syntheticPlatformOperator(database, keys.API_URL, account, await hashPassword(initialPassword, async () => false), {
      id: factor, encrypted: encryptTotp(fixtureSecret, factor, 'test', key),
    }));
    policyFixtureSql(`
      WITH person AS (
        INSERT INTO ocais_private.verified_operators(person_id,operator_id,ready_at)
        VALUES ('${people[i]}','${account}',${i < 2 ? 'clock_timestamp()' : 'NULL'})
        RETURNING id
      ) INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability)
        SELECT id,'${grants[i]}' FROM person;
    `);
    return signIn(account, initialPassword, fixtureSecret, i);
  }

  async function signIn(account: string, credential: string, factor: string, lane: number, next = false) {
    const ip = '192.0.2.' + (170 + lane);
    const begin = await auth.beginOperatorChallenge('admin', account, credential, ip);
    expect(begin).not.toBeNull();
    const session = await auth.completeOperatorChallenge('admin', begin!, totpCode(factor, Date.now() + (next ? 30_000 : 0)), ip);
    expect(session).not.toBeNull();
    return session!;
  }

  function authorizeCase(appointment: string | null) {
    const incident = randomUUID();
    const witness = randomUUID();
    const evidence = appointment
      ? policyFixtureSql("SELECT evidence_ref FROM ocais_private.platform_appointments WHERE id='" + appointment + "'")
      : randomUUID();
    const registered = policyFixtureSql(`SELECT ocais_private.register_platform_incident(
      ${appointment ? fixtureLiteral(appointment) : 'NULL'},'${nominee}','${incident}','${environment}','${evidence}','${witness}')`);
    expect(registered).toMatch(/^[0-9a-f-]{36}$/u);
    return { appointment: registered, incident };
  }

  function signedQuorum(appointment: string, incident: string, signers: number[], deadline = Math.floor(Date.now() / 1000) + 800) {
    const invitation = issueOpaqueToken();
    const fields = policyFixtureSql(`
      SELECT concat_ws('|',action,operator_id,person_id,nominee_version,coalesce(target_epoch::text,'-'),
        evidence_ref,revision,witness_ref) FROM ocais_private.platform_appointments WHERE id='${appointment}'
    `);
    const sequence = Number(policyFixtureSql(
      "SELECT issue_count+1 FROM ocais_private.platform_appointments WHERE id='" + appointment + "'",
    ));
    const message = ['ocais-platform-continuity-v1', environment, 'isolated-synthetic', incident, appointment,
      fields, deadline, sequence, invitation.hash].join('|');
    return { invitation, args: {
      p_case: appointment, p_incident: incident, p_environment: environment, p_deadline: deadline,
      p_invitation_hash: invitation.hash, p_custodians: signers.map(i => roster[i].id),
      p_macs: signers.map(i => createHmac('sha256', roster[i].key)
        .update(message + '|' + roster[i].id + '|' + roster[i].version).digest('hex')),
    } };
  }

  async function proveQuorum(args: ReturnType<typeof signedQuorum>['args']) {
    const result = await database.rpc('approve_platform_quorum', args);
    if (result.error) throw new Error('Synthetic quorum RPC failed (' + result.error.code + ')');
    return result.data;
  }

  const contact = issueOpaqueToken();
  await writeFile(blocklist, createHash('sha1').update('Password1234567').digest('hex') + '\n', { flag: 'wx' });
  const enrollment = platformEnrollment(database, { test: key }, 'test', blocklist);
  try {
    const incidentActor = await fixture(responder, 2);
    incidentActorHash = hashToken(incidentActor.token)!;
    const owner = await fixture(sponsor, 0);
    const samePerson = await fixture(alternate, 1);
    const ownerHash = hashToken(owner.token)!;
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('1');
    const missing = await database.rpc('request_platform_appointment', {
      p_actor_hash: ownerHash, p_nominee: nominee, p_evidence: randomUUID(),
    });
    expect(missing.data).toBeNull();

    policyFixtureSql(`
      INSERT INTO ocais_private.platform_nominees(id,person_id,full_name,official_email,designation,joining_date,
        identity_evidence,contact_evidence,contact_hash,verified_at,contact_verified_at)
      VALUES ('${nominee}','${nomineePerson}','Synthetic prospective operator','nominee@example.test','Synthetic shift lead',
        current_date,gen_random_uuid(),gen_random_uuid(),'${contact.hash}',clock_timestamp(),clock_timestamp());
      INSERT INTO ocais_private.platform_environment(id,execution_target) VALUES ('${environment}','isolated-synthetic');
      INSERT INTO ocais_private.platform_custodians(slot,id,person_id,mac_key,verified_evidence,version) VALUES
        ${roster.map((r, i) => `(${i + 1},'${r.id}','${r.person}',decode('${r.key.toString('hex')}','hex'),gen_random_uuid(),'${r.version}')`).join(',')};
      INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability)
      SELECT id,'appoint_review' FROM ocais_private.verified_operators WHERE operator_id='${sponsor}';
    `);
    expect((await database.rpc('request_platform_appointment', {
      p_actor_hash: incidentActorHash, p_nominee: nominee, p_evidence: randomUUID(),
    })).data).toBeNull();
    const request = await database.rpc('request_platform_appointment', {
      p_actor_hash: ownerHash, p_nominee: nominee, p_evidence: randomUUID(),
    });
    expect(request.error).toBeNull();
    const first = request.data as string;
    for (const actor of [ownerHash, hashToken(samePerson.token)]) {
      expect((await database.rpc('review_platform_appointment', {
        p_actor_hash: actor, p_case: first, p_revision: 1, p_approve: true,
      })).data).toBe(false);
    }
    policyFixtureSql("UPDATE ocais_private.verified_operators SET ready_at=NULL WHERE operator_id='" + alternate + "'");
    expect(() => policyFixtureSql("UPDATE public.platform_operators SET disabled_at=now() WHERE id='" + sponsor + "'"))
      .toThrow('(P5001)');
    const bridge = authorizeCase(first);
    const quorum = signedQuorum(bridge.appointment, bridge.incident, [1, 2]);
    expect(await proveQuorum(signedQuorum(first, bridge.incident, [1]).args)).toBe(false);
    expect(await proveQuorum(signedQuorum(first, bridge.incident, [1, 1]).args)).toBe(false);
    expect(await proveQuorum(signedQuorum(first, bridge.incident, [0, 1]).args)).toBe(false);
    expect(await proveQuorum({ ...quorum.args, p_incident: randomUUID() })).toBe(false);
    expect(await proveQuorum({ ...quorum.args, p_environment: randomUUID() })).toBe(false);
    expect(await proveQuorum({ ...quorum.args, p_case: randomUUID() })).toBe(false);
    expect(await proveQuorum({ ...quorum.args, p_invitation_hash: issueOpaqueToken().hash })).toBe(false);
    expect(await proveQuorum(signedQuorum(first, bridge.incident, [1, 2], Math.floor(Date.now() / 1000) - 1).args)).toBe(false);
    expect((await asBearer(owner.accessToken).rpc('approve_platform_quorum', quorum.args)).error).not.toBeNull();
    expect((await Promise.all([proveQuorum(quorum.args), proveQuorum(quorum.args)])).filter(Boolean)).toHaveLength(1);
    const pending = await enrollment.prepare(first, nominee, quorum.invitation.value, contact.value, nomineePassword);
    expect(pending).not.toBeNull();
    expect(await enrollment.prepare(first, nominee, quorum.invitation.value, contact.value, nomineePassword)).toBeNull();
    expect(() => policyFixtureSql("UPDATE public.platform_operators SET disabled_at=now() WHERE id='" + sponsor + "'"))
      .toThrow('(P5001)');
    expect(await enrollment.confirm(first, pending!.enrollment, totpCode(pending!.secret))).toBe('activated');
    const appointed = await signIn(nominee, nomineePassword, pending!.secret, 3, true);
    const principal = await database.rpc('lookup_reserved_principal', { p_account_id: nominee, p_portal: 'admin' });
    owners.push(principal.data as string);
    expect(await enrollment.confirm(first, pending!.enrollment, totpCode(pending!.secret))).toBe('denied');
    expect((await asBearer(appointed.accessToken).rpc('read_hospital_operations', { p_hospital_id: own })).data?.hospitalId)
      .toBe(own);

    // The now-ready nominee permits planned removal; then test recovery of the sole ready operator.
    policyFixtureSql("UPDATE public.platform_operators SET disabled_at=clock_timestamp() WHERE id='" + sponsor + "'");
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('1');
    const oldChallenge = await auth.beginOperatorChallenge('admin', nominee, nomineePassword, '192.0.2.181');
    expect(oldChallenge).not.toBeNull();
    const recoveryContact = issueOpaqueToken();
    policyFixtureSql("UPDATE ocais_private.platform_nominees SET contact_hash='" + recoveryContact.hash +
      "',contact_evidence=gen_random_uuid(),contact_verified_at=clock_timestamp() WHERE id='" + nominee + "'");
    const firstIncident = authorizeCase(null);
    const uncertain = signedQuorum(firstIncident.appointment, firstIncident.incident, [1, 2]);
    expect(await proveQuorum(uncertain.args)).toBe(true);
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('0');
    expect(await auth.getSession(appointed.token, 'admin')).toBeNull();
    expect((await asBearer(appointed.accessToken).rpc('read_hospital_operations', { p_hospital_id: own })).data).toBeNull();
    expect((await publicClient().auth.refreshSession({ refresh_token: appointed.refreshToken })).data.session).toBeNull();
    expect(await auth.completeOperatorChallenge('admin', oldChallenge!, totpCode(pending!.secret, Date.now() + 30_000),
      '192.0.2.181')).toBeNull();

    policyFixtureSql("UPDATE ocais_private.platform_custodians SET revoked_at=clock_timestamp() WHERE id='" + roster[1].id + "'");
    expect(await enrollment.prepare(firstIncident.appointment, nominee, uncertain.invitation.value, recoveryContact.value, replacementPassword))
      .toBeNull();
    expect(await auth.beginOperatorChallenge('admin', nominee, nomineePassword, '192.0.2.181')).toBeNull();
    expect(policyFixtureSql(`SELECT ocais_private.revoke_platform_incident('${firstIncident.incident}','${environment}')`))
      .toBe('t');
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('0');
    const finalIncident = authorizeCase(null);
    expect(await proveQuorum(signedQuorum(finalIncident.appointment, finalIncident.incident, [1, 2]).args)).toBe(false);
    policyFixtureSql("UPDATE ocais_private.platform_custodians SET revoked_at=NULL WHERE id='" + roster[1].id + "'");
    roster[1].version = policyFixtureSql("SELECT version FROM ocais_private.platform_custodians WHERE id='" + roster[1].id + "'");
    const approved = signedQuorum(finalIncident.appointment, finalIncident.incident, [1, 2]);
    expect(await proveQuorum(approved.args)).toBe(true);
    expect(await proveQuorum(approved.args)).toBe(false);
    expect(await enrollment.prepare(firstIncident.appointment, nominee, uncertain.invitation.value, recoveryContact.value, replacementPassword))
      .toBeNull();
    const newFactor = await enrollment.prepare(finalIncident.appointment, nominee, approved.invitation.value,
      recoveryContact.value, replacementPassword);
    expect(newFactor).not.toBeNull();
    expect(await auth.getSession(appointed.token, 'admin')).toBeNull();
    expect(await enrollment.confirm(finalIncident.appointment, newFactor!.enrollment, totpCode(newFactor!.secret))).toBe('activated');
    expect(await auth.beginOperatorChallenge('admin', nominee, nomineePassword, '192.0.2.181')).toBeNull();
    expect(await signIn(nominee, replacementPassword, newFactor!.secret, 4, true)).not.toBeNull();
    expect(policyFixtureSql("SELECT state FROM ocais_private.platform_appointments WHERE id='" + finalIncident.appointment + "'"))
      .toBe('consumed');
    expect(policyFixtureSql("SELECT count(*) FROM public.audit_logs WHERE request_id='" + finalIncident.appointment +
      "' AND action IN ('platform_recover_quorum_approved','platform_recover_recovery_fenced','platform_recover_activated')")).toBe('3');
    expect(policyFixtureSql("SELECT count(*) FROM public.auth_operator_invitations WHERE portal='admin' AND account_id='" + nominee + "'"))
      .toBe('0');

    policyFixtureSql("UPDATE ocais_private.verified_operators SET ready_at=clock_timestamp() WHERE operator_id='" + alternate + "'");
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('2');
    const planned = await Promise.allSettled([
      syntheticAuthSqlAsync(keys.API_URL, "UPDATE public.platform_operators SET disabled_at=clock_timestamp() WHERE id='" + alternate + "'"),
      syntheticAuthSqlAsync(keys.API_URL, "DELETE FROM public.auth_factors WHERE portal='admin' AND account_id='" + nominee + "'"),
    ]);
    expect(planned.filter(result => result.status === 'fulfilled')).toHaveLength(1);
    expect(planned.find(result => result.status === 'rejected')).toMatchObject({ reason: { message: 'Synthetic SQL failed (P5001)' } });
    expect(policyFixtureSql('SELECT count(*) FROM ocais_private.ready_platform_people()')).toBe('1');
  } finally {
    if (incidentActorHash) {
      for (const account of [sponsor, alternate, nominee]) {
        const mapping = policyFixtureSql("SELECT id FROM ocais_private.verified_operators WHERE operator_id='" + account + "'");
        if (mapping) await database.rpc('contain_compromised_operator', {
          p_actor_hash: incidentActorHash, p_subject: mapping, p_hospital: null, p_evidence: randomUUID(),
        });
      }
    }
    policyFixtureSql(`
      DELETE FROM ocais_private.platform_appointments WHERE operator_id='${nominee}';
      DELETE FROM ocais_private.platform_nominees WHERE id='${nominee}';
      DELETE FROM ocais_private.platform_custodians WHERE id IN (${roster.map(r => fixtureLiteral(r.id)).join(',')});
      DELETE FROM ocais_private.platform_environment WHERE id='${environment}';
      DELETE FROM ocais_private.privileged_suspensions WHERE subject_id IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN (${ids}));
      DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN (${ids}));
      DELETE FROM ocais_private.verified_operators WHERE operator_id IN (${ids});
    `);
    for (const account of [sponsor, alternate, responder, nominee]) {
      await database.rpc('invalidate_operator_sessions', { p_account_id: account, p_portal: 'admin', p_reset_mfa: false });
      removeSyntheticPlatformOperator(keys.API_URL, account);
    }
    for (const id of owners.filter(Boolean)) await database.auth.admin.deleteUser(id);
    await unlink(blocklist);
  }
}, 110_000);

describe('Phase 5D.6 signed key transitions', () => {
  it('preserves signed session, factor identity and replay state while fencing refresh and logout', async () => {
    const owner = randomUUID();
    const factor = randomUUID();
    const secret = createTotp('Synthetic key transition').secret;
    const totpKeys = { previous: randomBytes(32), next: randomBytes(32) };
    const tokenKeys = { previous: randomBytes(32), next: randomBytes(32) };
    const email = 'hospital-' + owner + '@staff.ocais.invalid';
    const creation = await database.auth.admin.createUser({ email, email_confirm: true,
      password: randomBytes(32).toString('base64url'), app_metadata: { ocais_reserved: 'v1' } });
    expect(creation.error).toBeNull();
    const nativeOwner = creation.data.user!.id;
    let releaseRefresh: (() => void) | undefined;
    let pendingRefresh: Promise<unknown> | undefined;
    try {
      seedSyntheticHospitalStaff(keys.API_URL, {
        id: owner, hospital_id: own, role: 'admin', full_name: 'Synthetic key transition',
        pin_hash: await hashPin(pin), auth_user_id: nativeOwner,
      });
      const priorFactor = encryptTotp(secret, factor, 'previous', totpKeys.previous);
      seedSyntheticHospitalFactor(keys.API_URL, owner, factor, priorFactor);
      const base = { service: database, issuer: keys.API_URL + '/auth/v1', createAuthClient: publicClient };
      const authentication = createAuthService({ ...base, rateLimitKey: randomBytes(32), totpKeys, totpKeyId: 'next' });
      const oldStore = createPortalSessionStore({ ...base, keyId: 'previous', keys: tokenKeys }, authentication);
      const readyReader = createPortalSessionStore({ ...base, keyId: 'next', keys: tokenKeys }, authentication);
      const writer = createPortalSessionStore({ ...base, keyId: 'next', keys: tokenKeys, rewrapProviderState: true }, authentication);
      const missingReader = createPortalSessionStore({ ...base, keyId: 'next', keys: { next: tokenKeys.next } }, authentication);
      const ip = '192.0.2.64';
      const firstCode = totpCode(secret);
      const first = await authentication.beginOperatorChallenge('hospital', owner, pin, ip);
      const signed = await authentication.completeOperatorChallenge('hospital', first!, firstCode, ip);
      expect(Boolean(signed)).toBe(true);
      const token = signed!.token;
      const digest = hashToken(token)!;
      const nativeTokens = { accessToken: signed!.accessToken, refreshToken: signed!.refreshToken };
      expect(await oldStore.save(token, 'hospital', nativeTokens)).toBe(true);
      const sessionRow = async () => {
        const { data, error } = await database.from('app_sessions')
          .select('auth_session_id,expires_at,last_active_at').eq('token_hash', digest).maybeSingle();
        expect(error).toBeNull();
        return data;
      };
      const providerRow = async () => {
        const { data, error } = await database.from('auth_provider_state')
          .select('encrypted_state,access_expires_at,refresh_lease').eq('token_hash', digest).maybeSingle();
        expect(error).toBeNull();
        return data;
      };
      const before = await sessionRow();
      const previous = (await providerRow())!;
      const replacement = writer.pack(nativeTokens, 'hospital', digest);
      const change = (oldEnvelope: string) => database.rpc('rewrap_auth_provider_state', {
        p_token_hash: digest, p_portal: 'hospital', p_native_id: before!.auth_session_id,
        p_previous_sha256: createHash('sha256').update(oldEnvelope).digest('hex'), p_replacement: replacement,
      });
      expect(Boolean(await missingReader.get(token, 'hospital'))).toBe(false);
      expect(Boolean(await readyReader.get(token, 'hospital'))).toBe(true);
      expect((await providerRow())!.encrypted_state === previous.encrypted_state).toBe(true);
      const rewrapped = await writer.get(token, 'hospital');
      expect(Boolean(rewrapped && rewrapped !== 'refreshing')).toBe(true);
      expect((await providerRow())!.encrypted_state.startsWith('v1.next.')).toBe(true);
      expect((await providerRow())!.access_expires_at).toBe(previous.access_expires_at);
      expect(await sessionRow()).toEqual(before);
      expect((await change(previous.encrypted_state)).data).toBe(false);

      const { data: step, error: stepError } = await database.from('auth_factors').select('last_step').eq('id', factor).single();
      expect(stepError).toBeNull();
      const newFactor = rewrapTotp(priorFactor, factor, 'next', totpKeys)!;
      const beforeFactorDigest = createHash('sha256').update(priorFactor).digest('hex');
      const rotateFactor = (lastStep: number) => syntheticAuthSql(keys.API_URL,
        "SELECT ocais_private.rewrap_totp_factor('" + factor + "','hospital'," + lastStep + ",'" +
        beforeFactorDigest + "'," + fixtureLiteral(newFactor) + ");");
      expect(rotateFactor(step!.last_step - 1)).toBe('f');
      expect(rotateFactor(step!.last_step)).toBe('t');
      expect(rotateFactor(step!.last_step)).toBe('f');
      const { data: confirmed } = await database.from('auth_factors').select('id,last_step,encrypted_secret').eq('id', factor).single();
      expect(confirmed?.id).toBe(factor);
      expect(confirmed?.last_step).toBe(step!.last_step);
      expect(decryptTotp(confirmed!.encrypted_secret, factor, { next: totpKeys.next }) === secret).toBe(true);
      const replay = await authentication.beginOperatorChallenge('hospital', owner, pin, ip);
      expect(Boolean(replay)).toBe(true);
      expect(Boolean(await authentication.completeOperatorChallenge('hospital', replay!, firstCode, ip))).toBe(false);
      const expired = await authentication.beginOperatorChallenge('hospital', owner, pin, ip);
      expect(Boolean(expired)).toBe(true);
      syntheticAuthSql(keys.API_URL, "UPDATE public.auth_challenges SET expires_at=now()-interval '1 second' WHERE token_hash=" +
        fixtureLiteral(hashToken(expired!)!) + ';');
      const unusedCode = totpCode(secret, (Number(step!.last_step) + 1) * 30_000);
      expect(Boolean(await authentication.completeOperatorChallenge('hospital', expired!, unusedCode, ip))).toBe(false);

      // Put an authenticated old envelope back for the refresh/rewrap race.
      expect((await database.from('auth_provider_state').update({
        encrypted_state: previous.encrypted_state, access_expires_at: new Date(Date.now() + 5000).toISOString(),
      }).eq('token_hash', digest)).error).toBeNull();
      let reportLease!: () => void;
      const refreshEntered = new Promise<void>((resolve) => { reportLease = resolve; });
      const barrier = new Promise<void>((resolve) => { releaseRefresh = resolve; });
      const refreshStore = createPortalSessionStore({
        ...base, keyId: 'next', keys: tokenKeys, rewrapProviderState: true,
        createAuthClient: () => createClient(keys.API_URL, keys.ANON_KEY, { ...options, global: {
          fetch: async (input, init) => {
            const url = new URL(input instanceof Request ? input.url : input);
            if (url.pathname.endsWith('/token') && url.searchParams.get('grant_type') === 'refresh_token') {
              reportLease();
              await barrier;
            }
            return fetch(input, init);
          },
        } }),
      }, authentication);
      const refresh = refreshStore.get(token, 'hospital');
      pendingRefresh = refresh;
      await Promise.race([refreshEntered, refresh.then(() => { throw new Error('Refresh did not acquire the expected lease'); })]);
      const lost = await change(previous.encrypted_state);
      expect(lost.error).toBeNull();
      expect(lost.data).toBe(false);
      releaseRefresh!();
      const refreshed = await refresh;
      expect(Boolean(refreshed && refreshed !== 'refreshing')).toBe(true);
      expect((await providerRow())!.encrypted_state.startsWith('v1.next.')).toBe(true);
      expect((await change(previous.encrypted_state)).data).toBe(false);

      await Promise.all([authentication.revokeSession(token, 'hospital'), change(previous.encrypted_state)]);
      expect(await sessionRow()).toBeNull();
      expect(await providerRow()).toBeNull();
      expect((await change(previous.encrypted_state)).data).toBe(false);
      expect(Boolean(await writer.get(token, 'hospital'))).toBe(false);
    } finally {
      releaseRefresh?.();
      await pendingRefresh?.catch(() => {});
      await database.rpc('invalidate_operator_sessions', { p_account_id: owner, p_portal: 'hospital', p_reset_mfa: false });
      removeSyntheticHospitalFactor(keys.API_URL, owner);
      policyFixtureSql("UPDATE public.staff_accounts SET disabled_at=clock_timestamp() WHERE id=" + fixtureLiteral(owner));
    }
  }, 40_000);
});
