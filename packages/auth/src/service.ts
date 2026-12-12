import { randomBytes, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@ocaise/database';
import { isId, parseIdentity, portalFor, type AuthSession, type Portal } from './index';
import { authAuditRecord, type AuthAuditEvent } from './audit';
import { verifyPassword, verifyPin } from './credentials';
import { allowAuthAttempt, type RateLimitKeys } from './rate-limit';
import { hashToken, issueOpaqueToken } from './sessions';
import { createTotp, decryptTotp, encryptTotp, verifyTotp } from './totp';

type OperatorPortal = 'hospital' | 'admin';
type OperatorSession = { token: string; expires: Date; accessToken: string; refreshToken: string };
type StaffScope = { hospitalId: string; role: 'doctor' | 'receptionist' | 'admin' };
const dummyHash = ['scrypt', 'v2', 131072, 8, 1, randomBytes(16).toString('hex'), randomBytes(32).toString('hex')].join('$');

interface AuthOptions {
  service: SupabaseClient;
  /** Each call must create an isolated client with session persistence and auto refresh disabled. */
  createAuthClient: () => SupabaseClient;
  issuer: string;
  rateLimitKey: RateLimitKeys;
  totpKeys: Readonly<Record<string, Buffer>>;
  totpKeyId?: string;
}

export async function verifiedSession(client: SupabaseClient, accessToken: string, issuer: string) {
  if (typeof accessToken !== 'string' || accessToken.length > 16_384) return null;
  const result = await client.auth.getUser(accessToken);
  if (result.error || !result.data.user) return null;
  try {
    // getUser verified this exact bearer with the configured Auth instance.
    const payload = accessToken.split('.')[1];
    if (!payload) return null;
    const claims: Record<string, unknown> = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (claims.iss !== issuer || claims.aud !== 'authenticated' || claims.role !== 'authenticated' ||
        claims.sub !== result.data.user.id || !isId(claims.sub) || !isId(claims.session_id) ||
        typeof claims.exp !== 'number' || !Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) return null;
    return { userId: claims.sub, sessionId: claims.session_id, expiresAt: claims.exp * 1000, aal: claims.aal, phone: result.data.user.phone };
  } catch {
    return null;
  }
}

export function createAuthService(options: AuthOptions) {
  const { service, createAuthClient, issuer, rateLimitKey, totpKeys, totpKeyId = 'v1' } = options;

  async function issuerSession(portal: OperatorPortal, accountId: string, userId: string) {
    const { data: owner, error: ownerError } = await service.auth.admin.getUserById(userId);
    const email = owner.user?.email;
    if (ownerError || owner.user?.id !== userId || email !== portal + '-' + accountId + '@staff.ocais.invalid') return null;
    // Never send the link. Consume the proof only on an isolated server client.
    const { data: link, error: linkError } = await service.auth.admin.generateLink({ type: 'magiclink', email });
    if (linkError || link.user.id !== userId || !link.properties.hashed_token) return null;
    const client = createAuthClient();
    const { data, error } = await client.auth.verifyOtp({
      token_hash: link.properties.hashed_token, type: 'magiclink',
    });
    if (error || !data.session) return null;
    const proof = await verifiedSession(client, data.session.access_token, issuer);
    if (proof?.userId !== userId) {
      await client.auth.signOut({ scope: 'local' });
      return null;
    }
    return { proof, accessToken: data.session.access_token, refreshToken: data.session.refresh_token,
      discard: () => client.auth.signOut({ scope: 'local' }) };
  }

  return {
    async beginOperatorChallenge(portal: OperatorPortal, accountId: string, credential: string, trustedIp: string, scope?: StaffScope) {
      if (!isId(accountId) || (portal !== 'hospital' && portal !== 'admin')) return null;
      const id = accountId.toLowerCase();
      const isStaff = portal === 'hospital';
      if (!await allowAuthAttempt(service, rateLimitKey, isStaff ? 'pin' : 'password', id, trustedIp)) return null;

      const accountQuery = isStaff
        ? service.from('staff_accounts').select('pin_hash, credential_version, auth_user_id')
            .eq('id', id).is('disabled_at', null).is('deleted_at', null)
        : service.from('platform_operators').select('password_hash, epoch, auth_user_id')
            .eq('id', id).is('disabled_at', null);
      let grantId: string | undefined;
      if (isStaff) {
        const canonical = await service.from('staff_identities').select('staff_id').eq('staff_id', id).maybeSingle();
        if (canonical.error) return null;
        if (canonical.data) {
          if (!scope) return null;
          const { data: grant, error: grantError } = await service.rpc('resolve_staff_login_grant', {
            p_staff_id: id, p_hospital_id: scope.hospitalId, p_role: scope.role,
          });
          if (grantError || !isId(grant)) return null;
          grantId = grant;
        } else if (scope) {
          accountQuery.eq('hospital_id', scope.hospitalId).eq('role', scope.role);
        }
      }
      const { data: account, error } = await accountQuery.maybeSingle();
      const stored = account && ('pin_hash' in account ? account.pin_hash : account.password_hash);
      const candidate = typeof stored === 'string' && stored.startsWith('scrypt$') ? stored : dummyHash;
      const valid = isStaff ? await verifyPin(credential, candidate) : await verifyPassword(credential, candidate);
      if (error || !account || !isId(account.auth_user_id) || !valid || candidate === dummyHash) return null;
      const version = 'credential_version' in account ? account.credential_version : account.epoch;
      if (!isId(version)) return null;

      const token = issueOpaqueToken();
      if (grantId) {
        const { data, error: scopeError } = await service.rpc('begin_scoped_staff_challenge', {
          p_hash: token.hash, p_staff_id: id, p_credential_version: version, p_grant_id: grantId,
        });
        return !scopeError && data === true ? token.value : null;
      }
      const { error: insertError } = await service.from('auth_challenges').insert({
        token_hash: token.hash, portal, account_id: id, account_version: version, purpose: 'verify_mfa',
      });
      return insertError ? null : token.value;
    },

    async prepareOperatorEnrollment(portal: OperatorPortal, challenge: string, invitation: unknown) {
      const challengeHash = hashToken(challenge);
      const invitationHash = hashToken(invitation);
      const key = totpKeys[totpKeyId];
      if (!challengeHash || !invitationHash || !key) return null;
      const factorId = randomUUID();
      const { secret, uri } = createTotp(portal === 'hospital' ? 'Hospital staff' : 'Platform administrator');
      const { data, error } = await service.rpc('prepare_operator_enrollment', {
        p_challenge_hash: challengeHash, p_portal: portal, p_invitation_hash: invitationHash,
        p_factor_id: factorId, p_encrypted_factor: encryptTotp(secret, factorId, totpKeyId, key),
      });
      return !error && data === true ? { secret, uri } : null;
    },

    async completeOperatorChallenge(portal: OperatorPortal, challenge: string, code: string, trustedIp: string): Promise<OperatorSession | null> {
      const challengeHash = hashToken(challenge);
      if (!challengeHash || (portal !== 'hospital' && portal !== 'admin')) return null;
      const { data: pending, error } = await service.from('auth_challenges').select('account_id, purpose, factor_id, encrypted_factor, staff_grant_id')
        .eq('token_hash', challengeHash).eq('portal', portal).in('purpose', ['verify_mfa', 'enroll_mfa'])
        .gt('expires_at', new Date().toISOString()).maybeSingle();
      if (error || !isId(pending?.account_id) ||
          !await allowAuthAttempt(service, rateLimitKey, 'mfa', pending.account_id, trustedIp)) return null;

      const enrolling = pending.purpose === 'enroll_mfa';
      const { data: factor, error: factorError } = enrolling
        ? { data: { id: pending.factor_id, encrypted_secret: pending.encrypted_factor }, error: null }
        : await service.from('auth_factors').select('id, encrypted_secret')
          .eq('account_id', pending.account_id).eq('portal', portal).maybeSingle();
      if (factorError || !isId(factor?.id) || typeof factor.encrypted_secret !== 'string') return null;
      const secret = decryptTotp(factor.encrypted_secret, factor.id, totpKeys);
      if (!secret) return null;

      const token = issueOpaqueToken();
      let completed: OperatorSession | null = null;
      await verifyTotp(secret, factor.id, code, async (factorId, step) => {
        const { data: account, error: accountError } = await service
          .from(portal === 'hospital' ? 'staff_accounts' : 'platform_operators')
          .select('auth_user_id').eq('id', pending.account_id).maybeSingle();
        if (accountError || !isId(account?.auth_user_id)) return false;
        const native = await issuerSession(portal, pending.account_id, account.auth_user_id);
        if (!native) return false;
        let bound = false;
        try {
          const params = { p_challenge_hash: challengeHash, p_factor_id: factorId, p_step: step,
            p_auth_session_id: native.proof.sessionId, p_token_hash: token.hash };
          const { data: expires, error: bindError } = pending.staff_grant_id
            ? await service.rpc('finish_scoped_staff_login', { ...params, p_enrolling: enrolling })
            : await service.rpc(enrolling ? 'finish_enrolled_operator_login' : 'finish_operator_login', { ...params, p_portal: portal });
          if (bindError || typeof expires !== 'string' || !Number.isFinite(Date.parse(expires))) return false;
          completed = { token: token.value, expires: new Date(expires),
            accessToken: native.accessToken, refreshToken: native.refreshToken };
          bound = true;
          return true;
        } finally {
          if (!bound) await native.discard();
        }
      });
      return completed;
    },

    async prepareStaffSwitch(digest: string, scope: StaffScope, trustedIp: string) {
      const { data, error } = await service.rpc('prepare_staff_context_switch', {
        p_token_hash: digest, p_hospital_id: scope.hospitalId, p_role: scope.role,
      });
      if (error || !isId(data?.staffId) || !isId(data?.userId) || !isId(data?.grantId) ||
          !await allowAuthAttempt(service, rateLimitKey, 'staffSwitch', data.staffId, trustedIp)) return null;
      const native = await issuerSession('hospital', data.staffId, data.userId);
      return native ? { native, grantId: data.grantId } : null;
    },

    async openPatientSession(accessToken: string, remember: boolean) {
      const proof = await verifiedSession(createAuthClient(), accessToken, issuer);
      if (!proof || typeof remember !== 'boolean') return null;
      const token = issueOpaqueToken();
      const { data, error } = await service.rpc('open_patient_session', {
        p_auth_session_id: proof.sessionId, p_auth_user_id: proof.userId,
        p_token_hash: token.hash, p_remember: remember,
      });
      return !error && typeof data === 'string' && Number.isFinite(Date.parse(data))
        ? { token: token.value, expires: new Date(data) }
        : null;
    },

    async getSession(token: string, portal: Portal): Promise<AuthSession | null> {
      const digest = hashToken(token);
      if (!digest) return null;
      try {
        const { data, error } = await service.rpc('touch_auth_session', { p_token_hash: digest, p_portal: portal });
        if (error || !data) return null;
        const identity = parseIdentity(data.identity);
        if (!identity || portalFor(identity) !== portal || data.portal !== portal ||
            !Number.isFinite(data.expiresAt) || data.expiresAt <= Date.now() ||
            !Number.isFinite(data.authenticatedAt) || data.authenticatedAt > Date.now()) return null;
        return { identity, portal, authenticatedAt: data.authenticatedAt, expiresAt: data.expiresAt };
      } catch {
        return null;
      }
    },

    async revokeSession(token: string, portal: Portal) {
      const digest = hashToken(token);
      if (!digest) return false;
      const { data, error } = await service.rpc('revoke_auth_session', { p_token_hash: digest, p_portal: portal });
      if (error) throw new Error('Session revocation failed');
      return !error && data === true;
    },

    async revokeOperatorSessions(accountId: string, portal: OperatorPortal, resetMfa = false) {
      if (!isId(accountId) || (portal !== 'hospital' && portal !== 'admin') || resetMfa !== false) return false;
      const { data, error } = await service.rpc('invalidate_operator_sessions', {
        p_account_id: accountId, p_portal: portal, p_reset_mfa: false,
      });
      return !error && data === true;
    },

    async cleanupExpiredSessions() {
      const { data, error } = await service.rpc('cleanup_expired_auth_sessions');
      if (error || typeof data !== 'number') throw new Error('Authentication session cleanup failed');
      return data;
    },

    async recordAudit(event: AuthAuditEvent) {
      const record = authAuditRecord(event);
      const { error } = await service.rpc('record_authentication_audit_event', {
        p_action: record.action,
        p_role: record.role,
        p_request_id: record.request_id,
        p_actor_id: record.user_id ?? undefined,
        p_hospital_id: record.hospital_id ?? undefined,
      });
      if (error) throw new Error('Authentication audit write failed');
    },
  };
}
