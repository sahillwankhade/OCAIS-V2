import { isIP } from 'node:net';

const maxBytes = 4096;

export async function readAuthRequest(request: Request, origin: string): Promise<Record<string, unknown> | null> {
  if (request.method !== 'POST' || request.headers.get('origin') !== origin ||
      request.headers.get('x-ocais-request') !== '1' ||
      request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json' ||
      Number(request.headers.get('content-length')) > maxBytes || !request.body) return null;
  const reader = request.body.getReader();
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let size = 0;
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(value, { stream: true });
    }
    const value: unknown = JSON.parse(text + decoder.decode());
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export function requestIp(request: Request, local: boolean, trustedHeader?: string) {
  if (local) return '127.0.0.1';
  // The ingress must replace this dedicated header and prevent direct access to the application.
  const value = trustedHeader === 'x-ocais-client-ip' ? request.headers.get(trustedHeader) : null;
  return value && isIP(value) && !value.includes('%') ? value : null;
}

export function normalizePhone(input: unknown) {
  if (typeof input !== 'string' || input.length > 32 || !/^[+0-9 -]+$/u.test(input)) return null;
  const compact = input.trim().replace(/[ -]/gu, '');
  const phone = /^[6-9][0-9]{9}$/u.test(compact) ? '+91' + compact : compact;
  if (phone.startsWith('+91')) return /^\+91[6-9][0-9]{9}$/u.test(phone) ? phone : null;
  return /^\+[1-9][0-9]{7,14}$/u.test(phone) ? phone : null;
}
