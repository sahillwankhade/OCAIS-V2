import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizePhone, readAuthRequest, requestIp } from '../src/portal-security';
import { openEnvelope, sealEnvelope } from '../src/token-storage';

const origin = 'https://patient.example.test';
function post(payload: string, source = origin) {
  return new Request(origin + '/api/auth', {
    method: 'POST',
    headers: { Origin: source, 'Content-Type': 'application/json', 'X-OCAIS-Request': '1' },
    body: payload,
  });
}

describe('portal request boundary', () => {
  it('requires an exact origin, a non-simple request header and a bounded body', async () => {
    expect(await readAuthRequest(post('{"action":"logout"}'), origin)).toEqual({ action: 'logout' });
    expect(await readAuthRequest(post('{}', 'https://sibling.example.test'), origin)).toBeNull();
    expect(await readAuthRequest(post('{"input":"' + 'x'.repeat(4096) + '"}'), origin)).toBeNull();
    expect(await readAuthRequest(new Request(origin + '/api/auth', {
      method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{}',
    }), origin)).toBeNull();
  });

  it('does not trust forwarded addresses and normalizes Indian mobiles', () => {
    const request = new Request(origin, { headers: { 'X-Forwarded-For': '192.0.2.44', 'X-Real-IP': '192.0.2.45' } });
    expect(requestIp(request, false)).toBeNull();
    expect(requestIp(request, true)).toBe('127.0.0.1');
    expect(normalizePhone('98765 43210')).toBe('+919876543210');
    expect(normalizePhone('+91 98765-43210')).toBe('+919876543210');
    expect(normalizePhone('+91-10000-00000')).toBeNull();
    expect(normalizePhone('(+91) 98765 43210 ext 13')).toBeNull();
  });
});

describe('provider token state', () => {
  it('encrypts and authenticates provider state to its exact portal and opaque session', () => {
    const key = randomBytes(32);
    const state = { accessToken: 'synthetic-access', refreshToken: 'synthetic-refresh' };
    const envelope = sealEnvelope(state, 'patient:synthetic', 'active', key);
    expect(envelope).not.toContain(state.refreshToken);
    expect(openEnvelope(envelope, 'patient:synthetic', { active: key })).toEqual(state);
    expect(openEnvelope(envelope, 'admin:synthetic', { active: key })).toBeNull();
    expect(openEnvelope(envelope.slice(0, -3) + 'zzz', 'patient:synthetic', { active: key })).toBeNull();
  });
});
