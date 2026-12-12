import { createHash, randomBytes } from 'node:crypto';
import type { Portal } from './index';

export type CookieTransport = 'production' | 'local-http';

function cookieName(portal: Portal, transport: CookieTransport) {
  if ((transport !== 'production' && transport !== 'local-http') ||
      (transport === 'local-http' && process.env.NODE_ENV === 'production')) {
    throw new Error('Insecure cookies cannot be used in production');
  }
  return (transport === 'production' ? '__Host-ocais-' : 'ocais-local-') + portal;
}

export function cookieOptions(portal: Portal, expires: Date, transport: CookieTransport = 'production') {
  return {
    name: cookieName(portal, transport),
    options: { httpOnly: true, secure: transport === 'production', sameSite: 'strict' as const, path: '/', expires },
  };
}

export function clearCookieOptions(portal: Portal, transport: CookieTransport = 'production') {
  const { name, options } = cookieOptions(portal, new Date(0), transport);
  return { name, options: { ...options, maxAge: 0 } };
}

export function hashToken(token: unknown) {
  return typeof token === 'string' && token.length === 43 && /^[A-Za-z0-9_-]{43}$/u.test(token)
    ? createHash('sha256').update(token).digest('hex')
    : null;
}

export function issueOpaqueToken() {
  const value = randomBytes(32).toString('base64url');
  return { value, hash: createHash('sha256').update(value).digest('hex') };
}

export function readSessionToken(header: string, portal: Portal, transport: CookieTransport = 'production') {
  const prefix = cookieName(portal, transport) + '=';
  const matches = header.split(';').map((pair) => pair.trimStart()).filter((pair) => pair.startsWith(prefix));
  const value = matches.length === 1 ? matches[0]?.slice(prefix.length) : undefined;
  return value && hashToken(value) ? value : null;
}
