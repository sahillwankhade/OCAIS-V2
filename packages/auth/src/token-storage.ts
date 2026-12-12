import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const keyName = /^[a-zA-Z0-9_-]{1,32}$/u;

export function sealEnvelope(value: object, context: string, keyId: string, key: Buffer) {
  if (key.length !== 32 || keyId.trim() !== keyId || !keyName.test(keyId)) throw new Error('Invalid token key');
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(JSON.stringify(['ocais-auth', 1, keyId, context])));
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return ['v1', keyId, nonce.toString('hex'), cipher.getAuthTag().toString('hex'), data.toString('hex')].join('.');
}

function envelopeParts(value: string) {
  if (value.length > 65_536) return null;
  const parts = /^v1\.([a-zA-Z0-9_-]{1,32})\.([a-f0-9]{24})\.([a-f0-9]{32})\.((?:[a-f0-9]{2})+)$/u.exec(value);
  return parts?.[0] === value ? parts : null;
}

export function usesUnavailableTokenKey(value: string, keys: Readonly<Record<string, Buffer>>) {
  const id = envelopeParts(value)?.[1];
  return !!id && !Object.hasOwn(keys, id);
}

export function openEnvelope(value: string, context: string, keys: Readonly<Record<string, Buffer>>): unknown {
  const match = envelopeParts(value);
  if (!match) return null;
  const [, keyId, nonce, tag, data] = match;
  if (!keyId || !nonce || !tag || !data || !Object.hasOwn(keys, keyId)) return null;
  const key = keys[keyId];
  if (key?.length !== 32) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(nonce, 'hex'));
    decipher.setAAD(Buffer.from(JSON.stringify(['ocais-auth', 1, keyId, context])));
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    return JSON.parse(Buffer.concat([decipher.update(data, 'hex'), decipher.final()]).toString('utf8'));
  } catch {
    return null;
  }
}
