import { randomUUID } from 'node:crypto';
import { isId } from './index';
import { normalizePhone } from './portal-security';
import { nativeTokens, type createPortalSessionStore, type PortalSessionOptions } from './portal-session';
import { allowAuthAttempt, type RateLimitKeys } from './rate-limit';
import { verifiedSession } from './service';
import { hashToken, issueOpaqueToken } from './sessions';
import { openEnvelope, sealEnvelope } from './token-storage';
import { decryptTotp, verifyTotp } from './totp';

interface ProfileInput { name: string; age: number; gender: 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY'; acknowledged: boolean; }

export function createPatientPortal(options: PortalSessionOptions, store: ReturnType<typeof createPortalSessionStore>, rateKey: RateLimitKeys) {
  const { service, createAuthClient, issuer, keyId, keys, totpKeys = {} } = options;
  const key = keys[keyId];
  if (!key) throw new Error('Missing active provider token key');

  async function pending(token: string) {
    const hash = hashToken(token);
    if (!hash) return null;
    const { data, error } = await service.from('auth_patient_pending')
      .select('auth_user_id, auth_session_id, encrypted_state, expires_at')
      .eq('token_hash', hash).gt('expires_at', new Date().toISOString()).maybeSingle();
    const tokens = data && nativeTokens(openEnvelope(data.encrypted_state, 'patient-pending:' + hash, keys));
    if (error || !tokens || !isId(data?.auth_user_id) || !isId(data.auth_session_id)) return null;
    return { ...tokens, hash, userId: data.auth_user_id, nativeId: data.auth_session_id, expires: new Date(data.expires_at) };
  }

  async function complete(token: string, profile?: ProfileInput) {
    const state = await pending(token);
    if (!state) return null;
    const proof = await verifiedSession(createAuthClient(), state.accessToken, issuer);
    if (!proof || proof.userId !== state.userId || proof.sessionId !== state.nativeId) return null;

    const { data: factors, error: factorError } = await service.auth.admin.mfa.listFactors({ userId: proof.userId });
    if (factorError) return null;
    if (factors.factors.some((factor) => factor.status === 'verified') && proof.aal !== 'aal2') {
      return { next: 'mfa' as const };
    }

    const challenge = await service.rpc('create_patient_mfa_challenge', { p_pending_hash: state.hash });
    if (challenge.error || challenge.data === null) return null;
    if (challenge.data) return { next: 'mfa' as const };

    if (!profile) {
      const { data, error } = await service.rpc('patient_profile_exists_for_subject', {
        p_subject: state.userId,
      });
      if (error) return null;
      if (data === false) return { next: 'profile' as const };
      if (data !== true) return null;
    }
    const session = issueOpaqueToken();
    const binding = {
      p_pending_hash: state.hash,
      p_session_hash: session.hash,
      p_encrypted_state: store.pack(state, 'patient', session.hash),
      p_access_expires: new Date(proof.expiresAt).toISOString(),
    };
    const result = profile
      ? await service.rpc('phase7d_complete_registration', {
          ...binding, p_full_name: profile.name, p_age: profile.age,
          p_gender_response: profile.gender, p_acknowledged: profile.acknowledged,
        })
      : await service.rpc('complete_patient_onboarding', binding);
    if (result.error || typeof result.data !== 'string' || !Number.isFinite(Date.parse(result.data))) return null;
    return { next: 'dashboard' as const, token: session.value, expires: new Date(result.data) };
  }

  return {
    async requestOtp(input: unknown, ip: string, channel: unknown = "whatsapp") {
      const phone = normalizePhone(input);
      if (!phone || (channel !== "whatsapp" && channel !== "sms")) return false;
      const allowed = await allowAuthAttempt(service, rateKey, 'otp', phone, ip);
      if (allowed && await allowAuthAttempt(service, rateKey, 'otpCooldown', phone, ip)) {
        // Native Supabase remains the issuer. MSG91 routing is gated pending verified Send SMS Hook configuration.
        // Both requested delivery channels use the same isolated native SMS fixture for local verification.
        await createAuthClient().auth.signInWithOtp({ phone });
      }
      return true;
    },

    async verifyOtp(input: unknown, code: unknown, remember: boolean, ip: string) {
      const phone = normalizePhone(input);
      if (!phone || typeof code !== 'string' || code.length !== 6 || !/^\d{6}$/u.test(code) ||
          !await allowAuthAttempt(service, rateKey, 'otpVerify', phone, ip)) return null;
      const client = createAuthClient();
      const { data, error } = await client.auth.verifyOtp({ phone, token: code, type: 'sms' });
      if (error || !data.session) return null;
      const proof = await verifiedSession(client, data.session.access_token, issuer);
      if (!proof || '+' + proof.phone?.replace(/^\+/u, '') !== phone) return null;

      const opaque = issueOpaqueToken();
      const secrets = { accessToken: data.session.access_token, refreshToken: data.session.refresh_token };
      const { error: saveError } = await service.from('auth_patient_pending').insert({
        token_hash: opaque.hash, auth_user_id: proof.userId, auth_session_id: proof.sessionId, remember,
        encrypted_state: sealEnvelope(secrets, 'patient-pending:' + opaque.hash, keyId, key),
      });
      if (saveError) {
        await client.auth.signOut({ scope: 'local' });
        return null;
      }
      return { token: opaque.value, result: await complete(opaque.value) };
    },

    complete,

    async verifyMfa(token: string, code: unknown, ip: string) {
      const state = await pending(token);
      if (!state || typeof code !== 'string' || code.length !== 6 || !/^\d{6}$/u.test(code) ||
          !await allowAuthAttempt(service, rateKey, 'mfa', state.userId, ip)) return null;
      const challenge = await service.from('auth_challenges').select('factor_id, patient_id')
        .eq('token_hash', state.hash).eq('auth_session_id', state.nativeId).eq('portal', 'patient')
        .eq('purpose', 'verify_patient_mfa').gt('expires_at', new Date().toISOString()).maybeSingle();
      if (challenge.error) return null;
      if (challenge.data) {
        const factorId = challenge.data.factor_id;
        const proof = await verifiedSession(createAuthClient(), state.accessToken, issuer);
        if (!factorId || !proof || proof.sessionId !== state.nativeId || proof.userId !== state.userId ||
            proof.expiresAt <= Date.now() + 30_000) return null;
        const factor = await service.from('auth_factors').select('encrypted_secret').eq('id', factorId)
          .eq('portal', 'patient').eq('patient_id', challenge.data.patient_id).maybeSingle();
        const secret = factor.data && decryptTotp(factor.data.encrypted_secret, factorId, totpKeys);
        if (factor.error || !secret) return null;
        const session = issueOpaqueToken();
        let expiresAt = 0;
        const accepted = await verifyTotp(secret, factorId, code, async (id, step) => {
          const consumed = await service.rpc('consume_patient_mfa_challenge', {
            p_pending_hash: state.hash, p_factor_id: id, p_step: step, p_session_hash: session.hash,
            p_encrypted_state: store.pack(state, 'patient', session.hash),
            p_access_expires: new Date(proof.expiresAt).toISOString(),
          });
          expiresAt = typeof consumed.data === 'string' ? Date.parse(consumed.data) : 0;
          return !consumed.error && Number.isFinite(expiresAt) && expiresAt > Date.now();
        });
        return accepted ? { next: 'dashboard' as const, token: session.value, expires: new Date(expiresAt) } : null;
      }
      const operation = randomUUID();
      const claim = await service.from('auth_patient_pending').update({ operation })
        .eq('token_hash', state.hash).is('operation', null).gt('expires_at', new Date().toISOString())
        .select('token_hash').maybeSingle();
      if (claim.error || !claim.data) return null;
      const client = createAuthClient();
      let changed = false;
      let stored = false;
      try {
        const current = await verifiedSession(client, state.accessToken, issuer);
        if (!current || current.sessionId !== state.nativeId || current.expiresAt <= Date.now() + 30_000) return null;
        const restored = await client.auth.setSession({ access_token: state.accessToken, refresh_token: state.refreshToken });
        if (restored.error) return null;
        const listed = await client.auth.mfa.listFactors();
        const factor = listed.data?.totp.find((entry) => entry.status === 'verified');
        if (listed.error || !factor) return null;
        const next = await client.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
        if (next.error || !next.data) return null;
        changed = true;
        const after = await verifiedSession(client, next.data.access_token, issuer);
        if (!after || after.aal !== 'aal2' || after.sessionId !== state.nativeId || after.userId !== state.userId) return null;
        const secrets = { accessToken: next.data.access_token, refreshToken: next.data.refresh_token };
        const result = await service.from('auth_patient_pending').update({
          encrypted_state: sealEnvelope(secrets, 'patient-pending:' + state.hash, keyId, key), operation: null,
        }).eq('token_hash', state.hash).eq('operation', operation).gt('expires_at', new Date().toISOString())
          .select('token_hash').maybeSingle();
        stored = !result.error && !!result.data;
      } finally {
        if (changed && !stored) await client.auth.signOut({ scope: 'local' });
        if (!changed) await service.from('auth_patient_pending').update({ operation: null })
          .eq('token_hash', state.hash).eq('operation', operation);
      }
      return stored ? complete(token) : null;
    },
  };
}
