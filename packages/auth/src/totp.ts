import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { Secret, TOTP } from 'otpauth';
import { isId } from './index';

const period = 30;
const secretPattern = /^[a-f0-9]{40}$/u;
const keyIdPattern = /^[a-zA-Z0-9_-]{1,32}$/u;

export function createTotp(accountLabel: string) {
  const secret = Secret.fromHex(randomBytes(20).toString('hex'));
  return {
    secret: secret.hex.toLowerCase(),
    uri: new TOTP({ issuer: 'OCAIS', label: accountLabel, period, secret }).toString(),
  };
}

export async function verifyTotp(
  secret: string,
  factorId: string,
  code: string,
  claimStep: (factor: string, step: number) => Promise<boolean>,
  timestamp = Date.now(),
) {
  if (!isId(factorId) || secret.length !== 40 || !secretPattern.test(secret) || code.length !== 6 ||
      !/^\d{6}$/u.test(code) || !Number.isSafeInteger(timestamp) || timestamp < period * 1000) return false;
  const totp = new TOTP({ period, secret: Secret.fromHex(secret) });
  const delta = totp.validate({ token: code, timestamp, window: 1 });
  return delta !== null && await claimStep(factorId, Math.floor(timestamp / (period * 1000)) + delta);
}

export function encryptTotp(secret: string, factorId: string, keyId: string, key: Buffer) {
  if (!isId(factorId) || keyId.trim() !== keyId || !keyIdPattern.test(keyId) ||
      secret.length !== 40 || !secretPattern.test(secret) || key.length !== 32) throw new Error('Invalid TOTP storage input');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from('ocais:totp:v1:' + factorId + ':' + keyId));
  const encrypted = Buffer.concat([cipher.update(secret, 'hex'), cipher.final()]);
  return ['v1', keyId, iv.toString('hex'), encrypted.toString('hex'), cipher.getAuthTag().toString('hex')].join('.');
}

export function decryptTotp(payload: string, factorId: string, keys: Readonly<Record<string, Buffer>>) {
  if (!isId(factorId) || payload.length > 140) return null;
  const match = /^v1\.([a-zA-Z0-9_-]{1,32})\.([a-f0-9]{24})\.([a-f0-9]{40})\.([a-f0-9]{32})$/u.exec(payload);
  if (!match || match[0] !== payload) return null;
  const [, keyId, iv, encrypted, tag] = match;
  if (!keyId || !iv || !encrypted || !tag || !Object.hasOwn(keys, keyId)) return null;
  const key = keys[keyId];
  if (key?.length !== 32) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'hex'));
    decipher.setAAD(Buffer.from('ocais:totp:v1:' + factorId + ':' + keyId));
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([decipher.update(encrypted, 'hex'), decipher.final()]).toString('hex');
  } catch {
    return null;
  }
}

// Used with the private, exact-state maintenance operation, not enrollment.
export function rewrapTotp(payload: string, factorId: string, keyId: string, keys: Readonly<Record<string, Buffer>>) {
  if (!Object.hasOwn(keys, keyId) || payload.startsWith('v1.' + keyId + '.')) return null;
  const key = keys[keyId];
  if (key?.length !== 32 || !keyIdPattern.test(keyId) || keyId.trim() !== keyId) return null;
  const seed = decryptTotp(payload, factorId, keys);
  return seed ? encryptTotp(seed, factorId, keyId, key) : null;
}
