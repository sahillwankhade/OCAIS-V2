import { describe, expect, it } from 'vitest';
import { createHmac, randomBytes, randomUUID, scryptSync } from 'node:crypto';
import { hashPassword, hashPin, verifyPassword, verifyPin, validPin, validPassword, needsRehash } from '../src/credentials';
import { parseIdentity, requireHospitalAccess } from '../src';
import { cookieOptions, readSessionToken, issueOpaqueToken } from '../src/sessions';
import { createTotp, decryptTotp, encryptTotp, verifyTotp } from '../src/totp';

describe('credential policy and storage', () => {
  it('accepts only unpredictable 8–16 digit PINs and checks password blocklists', async () => {
    expect(['42715983', '4271598367041832'].every(validPin)).toBe(true);
    for (const pin of ['12345678', '12121212', '00000000', '1234567', '12345678901234567', '42715983\n', '4271598a']) {
      expect(validPin(pin)).toBe(false);
    }
    expect(await validPassword('quiet fields catch silver rain', async () => false)).toBe(true);
    expect(await validPassword('quiet fields catch silver rain', async () => true)).toBe(false);
    expect(await validPassword('too short', async () => false)).toBe(false);
  });

  it('verifies an allowed legacy hash and preserves a long Unicode password', async () => {
    const salt = randomBytes(16);
    const key = scryptSync('42715983', salt, 32, { N: 65536, r: 8, p: 2, maxmem: 80 * 1024 * 1024 });
    const legacy = ['scrypt', 'v1', 65536, 8, 2, salt.toString('hex'), key.toString('hex')].join('$');
    expect(await verifyPin('42715983', legacy)).toBe(true);
    expect(needsRehash(legacy)).toBe(true);

    const long = 'café ' + 'orchard '.repeat(18) + 'unique';
    const hash = await hashPassword(long, async () => false);
    expect(await verifyPassword(long.normalize('NFD'), hash)).toBe(true);
    expect(await verifyPassword(long + ' alternate', hash)).toBe(false);
  });

  it('uses different salts, rejects malformed hashes, and verifies credentials', async () => {
    const first = await hashPin('42715983');
    const second = await hashPin('42715983');
    expect(first).not.toBe(second);
    expect(needsRehash(first)).toBe(false);
    expect(needsRehash(first.replace('131072', '1073741824'))).toBe(true);
    expect(await verifyPin('42715983', first)).toBe(true);
    expect(await verifyPin('42715984', first)).toBe(false);
    expect(await verifyPin('42715983', 'malformed')).toBe(false);
    expect(await verifyPin('42715983', first.replace('131072', '1073741824'))).toBe(false);
  });
});

describe('identity and session cookies', () => {
  it('enforces the complete role shape and tenant scope', () => {
    const identity = { role: 'doctor', staffId: randomUUID(), hospitalId: randomUUID(), doctorId: randomUUID() };
    const parsed = parseIdentity(identity);
    expect(parsed).toEqual(identity);
    expect(() => requireHospitalAccess(parsed, identity.hospitalId)).not.toThrow();
    expect(() => requireHospitalAccess(parsed, randomUUID())).toThrow();
    expect(parseIdentity({ ...identity, doctorId: undefined })).toBeNull();
    expect(parseIdentity({ ...identity, role: 'superadmin' })).toBeNull();
    expect(parseIdentity({ role: 'patient', patientId: randomUUID(), authUserId: randomUUID() })).not.toBeNull();
    expect(parseIdentity({ role: 'station', hospitalId: randomUUID(), doctorId: randomUUID(), deviceId: randomUUID(), stationType: 'DISPLAY' })).not.toBeNull();
  });

  it('isolates portal cookies, rejects duplicates and keeps bearer and digest distinct', () => {
    const token = issueOpaqueToken();
    expect(token.hash).toMatch(/^[a-f0-9]{64}$/);
    expect(token.hash).not.toContain(token.value);
    const hospital = cookieOptions('hospital', new Date(2_000), 'production');
    expect(hospital.name).toBe('__Host-ocais-hospital');
    expect(hospital.options).toMatchObject({ secure: true, httpOnly: true, sameSite: 'strict', path: '/' });
    expect(hospital.options).not.toHaveProperty('domain');
    const header = hospital.name + '=' + token.value;
    expect(readSessionToken(header, 'hospital', 'production')).toBe(token.value);
    expect(readSessionToken(header, 'admin', 'production')).toBeNull();
    expect(readSessionToken(header + '; ' + header, 'hospital', 'production')).toBeNull();
    expect(readSessionToken(hospital.name + '=malformed', 'hospital', 'production')).toBeNull();
    expect(cookieOptions('hospital', new Date(0), 'local-http').options.secure).toBe(false);
  });
});

describe('TOTP replay and secret protection', () => {
  it('claims one counter even when the same code is verified concurrently', async () => {
    const secret = Buffer.from('12345678901234567890', 'ascii').toString('hex');
    const counters = new Map<string, number>();
    const claim = async (factor: string, step: number) => {
      if (step <= (counters.get(factor) ?? -1)) return false;
      counters.set(factor, step);
      return true;
    };
    const factor = randomUUID();
    const timestamp = 1234567890000;
    const counter = Buffer.alloc(8);
    counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30000)));
    const mac = createHmac('sha1', Buffer.from(secret, 'hex')).update(counter).digest();
    const code = String((mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
    const results = await Promise.all([
      verifyTotp(secret, factor, code, claim, timestamp),
      verifyTotp(secret, factor, code, claim, timestamp),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await verifyTotp(secret, randomUUID(), code, claim, timestamp + 60_000)).toBe(false);
    expect(await verifyTotp(secret, randomUUID(), 'abcdef', claim, timestamp)).toBe(false);
    expect(await verifyTotp(secret, randomUUID(), code, claim, timestamp + 30_000)).toBe(true);
  });

  it('authenticates encrypted secrets and binds them to a factor', () => {
    const { secret, uri } = createTotp('Synthetic');
    expect(uri.startsWith('otpauth://totp/')).toBe(true);
    const key = randomBytes(32);
    const id = randomUUID();
    const encrypted = encryptTotp(secret, id, 'v1', key);
    expect(decryptTotp(encrypted, id, { v1: key })).toBe(secret);
    const nextKey = randomBytes(32);
    expect(Boolean(decryptTotp(encrypted, id, { v1: key, v2: nextKey }) === secret)).toBe(true);
    expect(decryptTotp(encrypted, id, { v2: nextKey })).toBeNull();
    const rewrapped = encryptTotp(secret, id, 'v2', nextKey);
    expect(Boolean(decryptTotp(rewrapped, id, { v2: nextKey }) === secret)).toBe(true);
    expect(decryptTotp(encrypted, randomUUID(), { v1: key })).toBeNull();
    expect(decryptTotp(encrypted.replace(/.$/, 'z'), id, { v1: key })).toBeNull();
  });
});
