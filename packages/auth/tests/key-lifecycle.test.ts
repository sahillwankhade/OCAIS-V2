import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authAuditRecord, logAuthFailure } from '../src/audit';
import { authKeyConfiguration } from '../src/key-configuration';
import { allowAuthAttempt } from '../src/rate-limit';
import { openEnvelope, sealEnvelope, usesUnavailableTokenKey } from '../src/token-storage';
import { createTotp, decryptTotp, encryptTotp, rewrapTotp } from '../src/totp';

const key = () => randomBytes(32).toString('base64url');
const environment = () => ({
  OCAIS_AUTH_KEY_ID: 'old',
  OCAIS_AUTH_TOKEN_KEY: key(),
  OCAIS_AUTH_TOTP_KEY: key(),
  OCAIS_AUTH_RATE_KEY: key(),
  OCAIS_AUTH_FALLBACK_KEY_ID: 'new',
  OCAIS_AUTH_FALLBACK_TOKEN_KEY: key(),
  OCAIS_AUTH_FALLBACK_TOTP_KEY: key(),
  OCAIS_AUTH_FALLBACK_RATE_KEY: key(),
});

afterEach(() => vi.restoreAllMocks());

describe('Phase 5D.6 key lifecycle', () => {
  it('prepares two readers before flipping the writer, using separate key domains', () => {
    const env = environment();
    const old = authKeyConfiguration(env);
    expect(old.rewrapProviderState).toBe(false);
    expect(authKeyConfiguration({ ...env, OCAIS_AUTH_REWRAP_PROVIDER_STATE: 'true' }).rewrapProviderState).toBe(true);
    const next = authKeyConfiguration({
      ...env, OCAIS_AUTH_KEY_ID: 'new', OCAIS_AUTH_FALLBACK_KEY_ID: 'old',
      OCAIS_AUTH_TOKEN_KEY: env.OCAIS_AUTH_FALLBACK_TOKEN_KEY,
      OCAIS_AUTH_FALLBACK_TOKEN_KEY: env.OCAIS_AUTH_TOKEN_KEY,
      OCAIS_AUTH_TOTP_KEY: env.OCAIS_AUTH_FALLBACK_TOTP_KEY,
      OCAIS_AUTH_FALLBACK_TOTP_KEY: env.OCAIS_AUTH_TOTP_KEY,
      OCAIS_AUTH_RATE_KEY: env.OCAIS_AUTH_FALLBACK_RATE_KEY,
      OCAIS_AUTH_FALLBACK_RATE_KEY: env.OCAIS_AUTH_RATE_KEY,
    });
    const value = { accessToken: randomUUID(), refreshToken: randomUUID() };
    const oldEnvelope = sealEnvelope(value, 'hospital:opaque-context', old.keyId, old.storageKeys.old!);
    const nextEnvelope = sealEnvelope(value, 'hospital:opaque-context', next.keyId, next.storageKeys.new!);
    expect(nextEnvelope.startsWith('v1.new.')).toBe(true);
    expect(openEnvelope(nextEnvelope, 'hospital:opaque-context', old.storageKeys)).toEqual(value);
    expect(openEnvelope(oldEnvelope, 'hospital:opaque-context', next.storageKeys)).toEqual(value);
    expect(openEnvelope(nextEnvelope, 'hospital:opaque-context', { old: old.storageKeys.old! })).toBeNull();
    expect(usesUnavailableTokenKey(nextEnvelope, { old: old.storageKeys.old! })).toBe(true);
    expect(usesUnavailableTokenKey(nextEnvelope, { new: Buffer.from(key(), 'base64url') })).toBe(false);
    expect(usesUnavailableTokenKey('malformed', {})).toBe(false);
    expect(openEnvelope(nextEnvelope, 'patient:opaque-context', next.storageKeys)).toBeNull();
    expect(openEnvelope(nextEnvelope, 'hospital:another-context', next.storageKeys)).toBeNull();
    expect(openEnvelope(nextEnvelope.replace(/.$/u, (digit) => digit === '0' ? '1' : '0'),
      'hospital:opaque-context', next.storageKeys)).toBeNull();
    expect(openEnvelope(nextEnvelope, 'hospital:opaque-context', { new: Buffer.from(key(), 'base64url') })).toBeNull();
  });

  it.each([
    'OCAIS_AUTH_FALLBACK_KEY_ID', 'OCAIS_AUTH_FALLBACK_TOKEN_KEY', 'OCAIS_AUTH_FALLBACK_TOTP_KEY',
    'OCAIS_AUTH_FALLBACK_RATE_KEY', 'OCAIS_AUTH_KEY_ID',
  ] as const)('rejects a malformed %s without including its value in the diagnostic', (name) => {
    const sentinel = randomUUID() + '/private';
    expect(() => authKeyConfiguration({ ...environment(), [name]: sentinel }))
      .toThrow(/^Invalid auth key configuration$/u);
  });

  it('rejects incomplete configurations and material shared between purposes or generations', () => {
    const env = environment();
    for (const invalid of [
      { OCAIS_AUTH_FALLBACK_TOKEN_KEY: '' },
      { OCAIS_AUTH_FALLBACK_KEY_ID: 'old' },
      { OCAIS_AUTH_TOTP_KEY: env.OCAIS_AUTH_TOKEN_KEY },
      { OCAIS_AUTH_FALLBACK_RATE_KEY: env.OCAIS_AUTH_RATE_KEY },
      { OCAIS_AUTH_FALLBACK_TOTP_KEY: env.OCAIS_AUTH_RATE_KEY },
      { OCAIS_AUTH_TOKEN_KEY: 'A'.repeat(42) + 'B' },
      { HMAC_SECRET_KEY: Buffer.from(env.OCAIS_AUTH_RATE_KEY, 'base64url').toString('hex') },
      { OCAIS_AUTH_REWRAP_PROVIDER_STATE: 'yes' },
    ]) expect(() => authKeyConfiguration({ ...env, ...invalid })).toThrow();
  });

  it('authenticates the factor and prior envelope before re-encrypting the same seed', () => {
    const factor = randomUUID();
    const secret = createTotp('Synthetic').secret;
    const { totpKeys } = authKeyConfiguration(environment());
    const earlier = encryptTotp(secret, factor, 'old', totpKeys.old!);
    const next = rewrapTotp(earlier, factor, 'new', totpKeys);
    expect(next?.startsWith('v1.new.')).toBe(true);
    expect(decryptTotp(next!, factor, { new: totpKeys.new! })).toBe(secret);
    expect(decryptTotp(next!, factor, { old: totpKeys.old! })).toBeNull();
    expect(rewrapTotp(earlier, randomUUID(), 'new', totpKeys)).toBeNull();
    expect(rewrapTotp(earlier, factor, 'new', { ...totpKeys, old: randomBytes(32) })).toBeNull();
    expect(rewrapTotp(earlier, factor, 'missing', totpKeys)).toBeNull();
    expect(rewrapTotp(next!, factor, 'new', totpKeys)).toBeNull();
    expect(rewrapTotp(earlier.replace(/.$/u, (digit) => digit === '0' ? '1' : '0'), factor, 'new', totpKeys)).toBeNull();
  });

  it('takes both generations for each fixed scope without sending raw account or IP', async () => {
    const rpc = vi.fn(async (_name: string, _args: unknown) => ({ data: true, error: null }));
    const { rateKey } = authKeyConfiguration(environment());
    const account = randomUUID();
    const ip = '192.0.2.77';
    expect(await allowAuthAttempt({ rpc }, rateKey, 'otp', account, ip)).toBe(true);
    expect(rpc.mock.calls.map(([name]) => name)).toEqual(['allow_auth_attempt_pair', 'allow_auth_attempt_pair']);
    expect(rpc.mock.calls.map(([, args]) => args)).toEqual([15, 4].map((limit) => ({
      p_bucket: expect.stringMatching(/^auth:v1:[a-f0-9]{64}$/u),
      p_previous_bucket: expect.stringMatching(/^auth:v1:[a-f0-9]{64}$/u),
      p_max_attempts: limit, p_window_seconds: 600,
    })));
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(account);
    expect(JSON.stringify(rpc.mock.calls)).not.toContain(ip);
    expect(await allowAuthAttempt({ rpc }, [Buffer.alloc(32), Buffer.alloc(32)], 'otp', account, ip)).toBe(false);
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('refuses an invitation command in CI without echoing arguments or input', () => {
    const sentinel = randomUUID();
    const child = spawnSync(process.execPath, ['--import', 'tsx', 'tools/provision-operator.ts',
      '--portal', 'hospital', '--account', sentinel, '--hospital', randomUUID(), '--ticket', randomUUID()], {
      cwd: fileURLToPath(new URL('../../../', import.meta.url)),
      env: { ...process.env, CI: '1', NODE_ENV: 'development', NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:1' },
      input: sentinel, encoding: 'utf8', timeout: 10_000,
    });
    expect(child.status).toBe(1);
    expect(child.stdout).toBe('');
    expect(child.stderr.includes(sentinel)).toBe(false);
    expect(child.stderr).toBe('Provisioning was denied or could not finish. Use the ticket and server audit trail to reconcile.\n');
  });

  it('records safe diagnostic and audit metadata without echoing sensitive sentinels', () => {
    const sink = vi.spyOn(console, 'error').mockImplementation(() => {});
    const sentinel = randomUUID();
    const event = { action: 'auth_failure' as const, requestId: randomUUID(), role: 'patient' as const,
      passcode: sentinel, credentials: sentinel, invite: sentinel, evidence: sentinel,
      phone: sentinel, patientData: sentinel, providerError: new Error(sentinel) };
    logAuthFailure('patient', 'request_failed');
    // Reject runtime input outside the narrow diagnostic vocabulary as well.
    logAuthFailure(sentinel as 'patient', sentinel as 'request_failed');
    const safe = JSON.stringify({ audit: authAuditRecord(event), diagnostics: sink.mock.calls });
    expect(safe).not.toContain(sentinel);
    expect(safe).toContain('request_failed');
    expect(safe).toContain(event.requestId);
    expect(sink).toHaveBeenCalledTimes(1);
  });
});
