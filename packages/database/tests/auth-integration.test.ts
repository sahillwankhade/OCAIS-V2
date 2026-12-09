import { execFileSync } from 'node:child_process';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthService } from '../../auth/src/service';
import { createTotp, encryptTotp } from '../../auth/src/totp';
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

function totpCode() {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const hmac = createHmac('sha1', Buffer.from(secret, 'hex')).update(counter).digest();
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
    email: staffEmail, password: randomBytes(32).toString('base64url'), email_confirm: true,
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
      email: 'admin-' + id + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'), email_confirm: true,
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
});
