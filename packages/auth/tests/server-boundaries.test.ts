import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { authAuditRecord } from '../src/audit';
import { allowAuthAttempt } from '../src/rate-limit';
import { clearCookieOptions } from '../src/sessions';

describe('server boundaries', () => {
  it('prevents resolution of the server export under browser conditions', () => {
    const cwd = fileURLToPath(new URL('..', import.meta.url));
    const entry = "import.meta.resolve('@ocaise/auth/server')";
    const server = spawnSync(process.execPath, ['--input-type=module', '-e', entry], { cwd, encoding: 'utf8' });
    const browser = spawnSync(process.execPath, ['--conditions=browser', '--input-type=module', '-e', entry], { cwd, encoding: 'utf8' });
    expect(server.status).toBe(0);
    expect(browser.status).not.toBe(0);
    expect(browser.stderr).toContain('ERR_PACKAGE_PATH_NOT_EXPORTED');
  });

  it('uses only fixed server limits and hides account and IP values', async () => {
    const key = randomBytes(32);
    const ip = '192.0.2.27';
    const account = randomUUID();
    const calls: unknown[] = [];
    const rpc = async (name: string, args: unknown) => {
      calls.push({ name, args });
      return { data: true, error: null };
    };
    expect(await allowAuthAttempt({ rpc }, key, 'pin', account, ip)).toBe(true);
    expect(calls).toEqual([30, 5].map((limit) => ({
      name: 'allow_auth_attempt',
      args: { p_bucket: expect.stringMatching(/^auth:v1:[a-f0-9]{64}$/), p_max_attempts: limit, p_window_seconds: 900 },
    })));
    expect(JSON.stringify(calls)).not.toContain(account);
    expect(JSON.stringify(calls)).not.toContain(ip);
    expect(await allowAuthAttempt({ rpc }, key, 'pin', account, 'untrusted')).toBe(false);
    expect(await allowAuthAttempt({ rpc: async () => { throw new Error('unavailable'); } }, key, 'pin', account, ip)).toBe(false);
  });

  it('allows only explicitly selected audit fields and preserves cookie deletion scope', () => {
    const requestId = randomUUID();
    const event = { action: 'auth_failure', requestId, role: 'unknown', pin: 'private', rawToken: 'private' } as const;
    expect(authAuditRecord(event)).toEqual({
      action: 'auth_failure', request_id: requestId, role: 'unknown', entity_id: requestId,
      entity_type: 'authentication', user_id: null, hospital_id: null,
    });
    expect(clearCookieOptions('patient')).toEqual({
      name: '__Host-ocais-patient',
      options: { secure: true, httpOnly: true, sameSite: 'strict', path: '/', expires: new Date(0), maxAge: 0 },
    });
  });
});
