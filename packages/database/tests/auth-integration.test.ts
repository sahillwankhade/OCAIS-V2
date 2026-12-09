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
const staffEmail = 'hospital-' + staffId + '@staff.ocais.invalid';
const factorId = randomUUID();
const own = randomUUID();
const other = randomUUID();
const pin = '58293741';
const secret = createTotp('Synthetic hospital operator').secret;
let staffUser: string;
let patientUser: string | undefined;

function totpCode(factorSecret = secret, timestamp = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(factorSecret, 'hex')).update(counter).digest();
  const offset = hmac.at(-1)! & 15;
  return String((hmac.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function updateHospital(bearer: string, hospitalId: string) {
  return fetch(keys.API_URL + '/rest/v1/hospitals?id=eq.' + hospitalId, {
    method: 'PATCH',
    headers: { apikey: keys.ANON_KEY, Authorization: 'Bearer ' + bearer,
      'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ name: 'Phase 5 synthetic marker' }),
  });
}

beforeAll(async () => {
  const user = await database.auth.admin.createUser({
    email: staffEmail, password: randomBytes(32).toString('base64url'), email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
  });
  expect(user.error).toBeNull();
  staffUser = user.data.user!.id;
  const hospital = { name: 'Synthetic', address: 'Fixture', city: 'Fixture', state: 'Fixture',
    pincode: '000000', phone: '0000000000', email: 'fixture@example.test' };
  const { error: hospitalsError } = await database.from('hospitals').insert([{ id: own, ...hospital }, { id: other, ...hospital }]);
  expect(hospitalsError).toBeNull();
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
  await database.rpc('invalidate_operator_sessions', { p_account_id: staffId, p_portal: 'hospital', p_reset_mfa: true });
  await database.from('staff_accounts').delete().eq('id', staffId);
  await database.from('hospitals').delete().in('id', [own, other]);
  if (staffUser) await database.auth.admin.deleteUser(staffUser);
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

    const link = await database.auth.admin.generateLink({ email: staffEmail, type: 'magiclink' });
    expect(link.error).toBeNull();
    const unbound = await publicClient().auth.verifyOtp({ token_hash: link.data.properties!.hashed_token, type: 'magiclink' });
    expect(unbound.error).toBeNull();
    const unboundWrite = await updateHospital(unbound.data.session!.access_token, own);
    expect(await unboundWrite.json()).toEqual([]);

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
