import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

const current = { version: 'v2', N: 131072, r: 8, p: 1 };
const supported = [current, { version: 'v1', N: 65536, r: 8, p: 2 }];
const passwordLengthLimit = 256;
let activeDerivations = 0;

export function validPin(pin: unknown): pin is string {
  if (typeof pin !== 'string' || !/^[0-9]{8,16}$/.test(pin) || /\s/.test(pin)) return false;
  for (let length = 1; length <= 4; length++) {
    const pattern = pin.slice(0, length);
    if (pattern.repeat(Math.ceil(pin.length / length)).startsWith(pin)) return false;
  }
  return !['01234567890123456789012345', '98765432109876543210987654',
    '14725836901472583690', '15935708521593570852'].some((sequence) => sequence.includes(pin));
}

export type PasswordBlocklist = (normalizedPassword: string) => Promise<boolean>;

function normalizePassword(password: unknown): string | null {
  if (typeof password !== 'string' || password.length > passwordLengthLimit * 2 || /[\p{Cc}\p{Cs}]/u.test(password)) return null;
  const normalized = password.normalize('NFC');
  const length = [...normalized].length;
  return length >= 15 && length <= passwordLengthLimit ? normalized : null;
}

export async function validPassword(password: unknown, isBlocked: PasswordBlocklist) {
  const normalized = normalizePassword(password);
  return normalized !== null && !(await isBlocked(normalized));
}

function derive(value: string, salt: Buffer, { N, r, p }: typeof current): Promise<Buffer> {
  if (activeDerivations >= 2) return Promise.reject(new Error('Credential verifier busy'));
  activeDerivations++;
  return new Promise((resolve, reject) => {
    scrypt(value, salt, 32, { N, r, p, maxmem: 160 * 1024 * 1024 }, (error, key) => {
      activeDerivations--;
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function hash(value: string) {
  const salt = randomBytes(16);
  const key = await derive(value, salt, current);
  return ['scrypt', current.version, current.N, current.r, current.p, salt.toString('hex'), key.toString('hex')].join('$');
}

function parseHash(encoded: unknown) {
  if (typeof encoded !== 'string' || encoded.length > 135) return null;
  const parsed = /^scrypt\$(v[12])\$([0-9]+)\$([0-9]+)\$([0-9]+)\$([a-f0-9]{32})\$([a-f0-9]{64})$/u.exec(encoded);
  if (!parsed || parsed[0] !== encoded) return null;
  const [, version, N, r, p, salt, key] = parsed;
  const parameters = supported.find((option) =>
    option.version === version && String(option.N) === N && String(option.r) === r && String(option.p) === p);
  return parameters && salt && key ? { parameters, salt: Buffer.from(salt, 'hex'), key: Buffer.from(key, 'hex') } : null;
}

export function needsRehash(encoded: unknown) {
  return parseHash(encoded)?.parameters !== current;
}

async function verify(value: string, encoded: unknown) {
  const parsed = parseHash(encoded);
  if (!parsed) return false;
  try {
    const key = await derive(value, parsed.salt, parsed.parameters);
    return timingSafeEqual(key, parsed.key);
  } catch {
    return false;
  }
}

export async function hashPin(pin: unknown) {
  if (!validPin(pin)) throw new Error('Invalid PIN');
  return hash(pin);
}

export async function verifyPin(pin: unknown, encoded: unknown) {
  return typeof pin === 'string' && /^[0-9]{8,16}$/u.test(pin) && !/\s/u.test(pin) && verify(pin, encoded);
}

export async function hashPassword(password: unknown, isBlocked: PasswordBlocklist) {
  const normalized = normalizePassword(password);
  if (normalized === null || await isBlocked(normalized)) throw new Error('Invalid password');
  return hash(normalized);
}

export async function verifyPassword(password: unknown, encoded: unknown) {
  const normalized = normalizePassword(password);
  return normalized !== null && verify(normalized, encoded);
}
