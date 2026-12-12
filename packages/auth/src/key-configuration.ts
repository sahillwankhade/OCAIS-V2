import type { RateLimitKeys } from './rate-limit';

const keyIdPattern = /^[A-Za-z0-9_-]{1,32}$/u;

function parseSecret(value: string | undefined) {
  if (!value || !/^[A-Za-z0-9_-]{43}$/u.test(value)) throw new Error('Invalid auth key configuration');
  const key = Buffer.from(value, 'base64url');
  if (key.length !== 32 || key.toString('base64url') !== value) throw new Error('Invalid auth key configuration');
  return key;
}

export function authKeyConfiguration(env: Readonly<Record<string, string | undefined>>) {
  const keyId = env.OCAIS_AUTH_KEY_ID || 'v1';
  const fallbackId = env.OCAIS_AUTH_FALLBACK_KEY_ID;
  const fallbackToken = env.OCAIS_AUTH_FALLBACK_TOKEN_KEY;
  const fallbackTotp = env.OCAIS_AUTH_FALLBACK_TOTP_KEY;
  if (!keyIdPattern.test(keyId) || keyId.trim() !== keyId ||
      ((fallbackId || fallbackToken || fallbackTotp) && (!fallbackId || !keyIdPattern.test(fallbackId) ||
        fallbackId.trim() !== fallbackId || fallbackId === keyId || !fallbackToken || !fallbackTotp))) {
    throw new Error('Invalid auth key configuration');
  }

  const storageKeys: Record<string, Buffer> = Object.create(null);
  const totpKeys: Record<string, Buffer> = Object.create(null);
  storageKeys[keyId] = parseSecret(env.OCAIS_AUTH_TOKEN_KEY);
  totpKeys[keyId] = parseSecret(env.OCAIS_AUTH_TOTP_KEY);
  if (fallbackId) {
    storageKeys[fallbackId] = parseSecret(fallbackToken);
    totpKeys[fallbackId] = parseSecret(fallbackTotp);
  }
  const activeRateKey = parseSecret(env.OCAIS_AUTH_RATE_KEY);
  const previousRateKey = env.OCAIS_AUTH_FALLBACK_RATE_KEY ? parseSecret(env.OCAIS_AUTH_FALLBACK_RATE_KEY) : null;
  const rewrapSetting = env.OCAIS_AUTH_REWRAP_PROVIDER_STATE || 'false';
  if ((rewrapSetting !== 'true' && rewrapSetting !== 'false') || (rewrapSetting === 'true' && !fallbackId)) {
    throw new Error('Invalid auth key configuration');
  }
  const all = [activeRateKey, ...Object.values(storageKeys), ...Object.values(totpKeys)];
  if (previousRateKey) all.push(previousRateKey);
  for (const legacyKey of [env.HMAC_SECRET_KEY, env.QR_SIGNING_KEY]) {
    if (legacyKey && /^[a-fA-F0-9]{64}$/u.test(legacyKey)) all.push(Buffer.from(legacyKey, 'hex'));
  }
  if (new Set(all.map((key) => key.toString('hex'))).size !== all.length) throw new Error('Auth secrets must be independent');

  const rateKey: RateLimitKeys = previousRateKey ? [activeRateKey, previousRateKey] : activeRateKey;
  return { keyId, storageKeys, totpKeys, rateKey, rewrapProviderState: rewrapSetting === 'true' };
}
