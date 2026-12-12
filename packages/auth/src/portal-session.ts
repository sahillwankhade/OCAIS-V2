import { createHash, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@ocaise/database';
import type { Portal } from './index';
import { hashToken, issueOpaqueToken } from './sessions';
import { verifiedSession, type createAuthService } from './service';
import { openEnvelope, sealEnvelope, usesUnavailableTokenKey } from './token-storage';
import { createTotp, decryptTotp, encryptTotp, verifyTotp } from './totp';

interface NativeTokens {
  accessToken: string;
  refreshToken: string;
}

export interface PortalSessionOptions {
  service: SupabaseClient;
  createAuthClient: () => SupabaseClient;
  issuer: string;
  keyId: string;
  keys: Readonly<Record<string, Buffer>>;
  totpKeys?: Readonly<Record<string, Buffer>>;
  rewrapProviderState?: boolean;
}

export function nativeTokens(data: unknown): NativeTokens | null {
  if (!data || typeof data !== 'object') return null;
  const { accessToken, refreshToken } = data as Partial<NativeTokens>;
  return typeof accessToken === 'string' && typeof refreshToken === 'string' &&
    accessToken.length > 0 && accessToken.length <= 16_384 && refreshToken.length > 0 && refreshToken.length <= 2048
    ? { accessToken, refreshToken } : null;
}

export function createPortalSessionStore(options: PortalSessionOptions & { totpKeys?: Readonly<Record<string, Buffer>> }, auth: ReturnType<typeof createAuthService>) {
  const { service, createAuthClient, issuer, keyId, keys, totpKeys = {} } = options;
  const key = keys[keyId];
  if (!key) throw new Error('Missing active provider token key');

  const pack = (tokens: NativeTokens, portal: Portal, digest: string) =>
    sealEnvelope(tokens, portal + ':' + digest, keyId, key);

  return {
    pack,
    async switchStaff(token: string, scope: { hospitalId: string; role: 'admin' | 'doctor' | 'receptionist' }, ip: string) {
      const digest = hashToken(token);
      if (!digest) return null;
      // Do not use get(): it renews activity. SQL rechecks the old context and
      // stores the new encrypted tokens in the same transaction as the switch.
      const candidate = await auth.prepareStaffSwitch(digest, scope, ip);
      if (!candidate) return null;
      const { native, grantId } = candidate;
      const next = issueOpaqueToken();
      const tokens = { accessToken: native.accessToken, refreshToken: native.refreshToken };
      let committed = false;
      try {
        const { data: expires, error } = await service.rpc('switch_staff_context', {
          p_token_hash: digest, p_grant_id: grantId, p_new_token_hash: next.hash,
          p_new_native_id: native.proof.sessionId, p_access_expires_at: new Date(native.proof.expiresAt).toISOString(),
          p_encrypted_state: pack(tokens, 'hospital', next.hash),
        });
        if (error || typeof expires !== 'string' || !Number.isFinite(Date.parse(expires))) return null;
        committed = true;
        return { token: next.value, expires: new Date(expires), ...tokens };
      } finally {
        // A lost response is ambiguous: discard only the exact candidate.
        // An old cookie is never reused to retrieve the switched context.
        if (!committed) await native.discard();
      }
    },
    async save(token: string, portal: Portal, tokens: NativeTokens) {
      const digest = hashToken(token);
      if (!digest) return false;
      const proof = await verifiedSession(createAuthClient(), tokens.accessToken, issuer);
      const { data, error } = await service.from('app_sessions').select('auth_session_id')
        .eq('token_hash', digest).eq('portal', portal).maybeSingle();
      if (error || !proof || proof.sessionId !== data?.auth_session_id) return false;
      const result = await service.from('auth_provider_state').insert({
        token_hash: digest, auth_session_id: proof.sessionId, access_expires_at: new Date(proof.expiresAt).toISOString(),
        encrypted_state: pack(tokens, portal, digest),
      });
      return !result.error;
    },

    async get(token: string, portal: Portal) {
      const digest = hashToken(token);
      if (!digest) return null;
      const identity = await auth.getSession(token, portal);
      if (!identity) return null;
      const { data: stored, error } = await service.from('auth_provider_state')
        .select('auth_session_id, encrypted_state, access_expires_at, refresh_lease, refresh_started_at')
        .eq('token_hash', digest).maybeSingle();
      if (error || !stored) return null;
      const tokens = nativeTokens(openEnvelope(stored.encrypted_state, portal + ':' + digest, keys));
      if (!tokens) {
        // An unprepared reader must deny without revoking a newer session.
        // Preserve existing revocation for malformed/invalid known-key state.
        if (!usesUnavailableTokenKey(stored.encrypted_state, keys)) await auth.revokeSession(token, portal);
        return null;
      }
      if (Date.parse(stored.access_expires_at) > Date.now() + 30_000 && !stored.refresh_lease) {
        if (options.rewrapProviderState && !stored.encrypted_state.startsWith('v1.' + keyId + '.')) {
          const { data, error } = await service.rpc('rewrap_auth_provider_state', {
            p_token_hash: digest, p_portal: portal, p_native_id: stored.auth_session_id,
            p_previous_sha256: createHash('sha256').update(stored.encrypted_state).digest('hex'),
            p_replacement: pack(tokens, portal, digest),
          });
          if (error) return null;
          if (data !== true) return 'refreshing' as const;
        }
        return { session: identity, tokens, nativeId: stored.auth_session_id as string };
      }
      if (stored.refresh_lease) {
        if (Date.parse(stored.refresh_started_at) <= Date.now() - 60_000) {
          await auth.revokeSession(token, portal);
          return null;
        }
        return 'refreshing' as const;
      }

      const lease = randomUUID();
      const claim = await service.from('auth_provider_state').update({
        refresh_lease: lease, refresh_started_at: new Date().toISOString(),
      }).eq('token_hash', digest).is('refresh_lease', null).eq('access_expires_at', stored.access_expires_at)
        .select('token_hash').maybeSingle();
      if (claim.error || !claim.data) return 'refreshing' as const;

      let renewed = false;
      try {
        const client = createAuthClient();
        const result = await client.auth.refreshSession({ refresh_token: tokens.refreshToken });
        if (result.error || !result.data.session) return null;
        const next = { accessToken: result.data.session.access_token, refreshToken: result.data.session.refresh_token };
        const proof = await verifiedSession(client, next.accessToken, issuer);
        if (!proof || proof.sessionId !== stored.auth_session_id) return null;
        const saved = await service.from('auth_provider_state').update({
          encrypted_state: pack(next, portal, digest), access_expires_at: new Date(proof.expiresAt).toISOString(),
          refresh_lease: null, refresh_started_at: null,
        }).eq('token_hash', digest).eq('refresh_lease', lease).select('token_hash').maybeSingle();
        if (saved.error || !saved.data || !await auth.getSession(token, portal)) return null;
        renewed = true;
        return { session: identity, tokens: next, nativeId: proof.sessionId };
      } finally {
        // A lost response can mean the provider has rotated the refresh token.
        // Never retry an ambiguous rotation using the pre-rotation token.
        if (!renewed) await auth.revokeSession(token, portal);
      }
    },

    async changePatientFactor(token: string, action: 'enroll' | 'verify' | 'remove', factorId?: string, code?: string) {
      const digest = hashToken(token);
      const current = await this.get(token, 'patient');
      if (!digest || !current || current === 'refreshing' || current.session.identity.role !== 'patient' ||
          Date.now() - current.session.authenticatedAt >= 300_000) return null;
      const prior = await verifiedSession(createAuthClient(), current.tokens.accessToken, issuer);
      const patientId = current.session.identity.patientId;
      if (!prior || prior.userId !== current.session.identity.authUserId ||
          prior.sessionId !== current.nativeId || prior.expiresAt <= Date.now() + 30_000) return null;

      if (action === 'enroll') {
        const id = randomUUID();
        const setup = createTotp('Patient');
        const activeKey = totpKeys[keyId];
        if (!activeKey) return null;
        const { data, error } = await service.rpc('enroll_patient_auth_factor', {
          p_session_hash: digest, p_factor_id: id,
          p_encrypted_factor: encryptTotp(setup.secret, id, keyId, activeKey),
        });
        const manualKey = new URL(setup.uri).searchParams.get('secret');
        return !error && data && manualKey ? { kind: 'setup' as const, factorId: id, uri: setup.uri, secret: manualKey } : null;
      }

      if (!factorId || typeof code !== 'string' || !/^\d{6}$/u.test(code)) return null;
      let envelope: string | null;
      if (action === 'verify') {
        const { data, error } = await service.from('auth_challenges').select('encrypted_factor')
          .eq('portal', 'patient').eq('patient_id', patientId).eq('auth_session_id', prior.sessionId)
          .eq('purpose', 'enroll_patient_mfa').eq('factor_id', factorId)
          .gt('expires_at', new Date().toISOString()).maybeSingle();
        if (error || !data) return null;
        envelope = data.encrypted_factor;
      } else {
        const { data, error } = await service.from('auth_factors').select('encrypted_secret')
          .eq('portal', 'patient').eq('patient_id', patientId).eq('id', factorId).maybeSingle();
        if (error || !data) return null;
        envelope = data.encrypted_secret;
      }

      const secret = envelope && decryptTotp(envelope, factorId, totpKeys);
      if (!secret) return null;
      const accepted = await verifyTotp(secret, factorId, code, async (id, step) => {
        const rpc = action === 'verify' ? 'verify_patient_totp_and_consume' : 'revoke_patient_auth_factor';
        const { data, error } = await service.rpc(rpc, { p_session_hash: digest, p_factor_id: id, p_step: step });
        return !error && data === true;
      });
      return accepted ? { kind: action === 'verify' ? 'verified' as const : 'removed' as const } : null;
    },

    async listPatientFactors(token: string) {
      const current = await this.get(token, 'patient');
      if (!current || current === 'refreshing' || current.session.identity.role !== 'patient') return [];
      const { data, error } = await service.from('auth_factors').select('id')
        .eq('portal', 'patient').eq('patient_id', current.session.identity.patientId).maybeSingle();
      if (error) throw new Error('Patient authenticator lookup failed');
      return data ? [data.id] : [];
    },
  };
}
