import type { AuthSession, Identity } from './index';

export function requireSession(session: AuthSession | null, now = Date.now()) {
  if (!session || !Number.isFinite(session.expiresAt) || session.expiresAt <= now) throw new Error('Access denied');
  return session;
}

export function requireRole<R extends Identity['role']>(session: AuthSession | null, role: R) {
  const { identity } = requireSession(session);
  if (identity.role !== role) throw new Error('Access denied');
  return identity as Identity & { role: R };
}

export function requireStaffIdentity(session: AuthSession | null) {
  const { identity } = requireSession(session);
  if (!('staffId' in identity)) throw new Error('Access denied');
  return identity;
}

export function requireRecentAuthentication(session: AuthSession | null, now = Date.now()) {
  const current = requireSession(session, now);
  const maxAge = current.identity.role === 'superadmin' ? 120_000 : 300_000;
  const age = now - current.authenticatedAt;
  if (!Number.isFinite(age) || age < 0 || age >= maxAge) throw new Error('Access denied');
  return current;
}
