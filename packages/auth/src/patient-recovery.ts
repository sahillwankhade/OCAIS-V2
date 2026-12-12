import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@ocaise/database';
import { isId } from './index';
import { normalizePhone } from './portal-security';
import type { PortalSessionOptions } from './portal-session';
import { allowAuthAttempt, type RateLimitKeys } from './rate-limit';
import { verifiedSession } from './service';
import { hashToken, issueOpaqueToken } from './sessions';
import { createTotp, decryptTotp, encryptTotp, verifyTotp } from './totp';

export async function deliverPatientRecoveryInvitation(
  service: SupabaseClient, actor: string, caseId: string,
  deliver: (recipient: { phone: string; invitation: string }) => Promise<void>,
) {
  const actorHash = hashToken(actor);
  if (!actorHash || !isId(caseId)) return false;
  const invitation = issueOpaqueToken();
  const { data, error } = await service.rpc('issue_patient_recovery_invitation', {
    p_actor_hash: actorHash, p_case: caseId, p_invitation_hash: invitation.hash,
  });
  const phone = typeof data === 'string' && normalizePhone(data);
  if (error || !phone) return false;
  try {
    await deliver({ phone, invitation: invitation.value });
  } catch {
    throw new Error('Recovery invitation delivery could not be confirmed');
  }
  return true;
}

export function createPatientRecovery(options: PortalSessionOptions, rateKey: RateLimitKeys) {
  const { service, createAuthClient, issuer, keyId, totpKeys = {} } = options;

  async function claim(reference: unknown, proof: unknown, code: unknown, ip: string, prepared: boolean) {
    const referenceHash = hashToken(reference);
    const proofHash = hashToken(proof);
    if (!referenceHash || !proofHash || typeof code !== 'string' || !/^\d{6}$/u.test(code) ||
        !await allowAuthAttempt(service, rateKey, 'patientRecoveryExchange', proofHash, ip)) return null;
    const { data, error } = await service.rpc('take_patient_recovery_attempt', {
      p_intake_hash: referenceHash, p_proof_hash: proofHash, p_prepared: prepared,
    });
    return !error && data && Number.isInteger(data.attempt) ? { data, referenceHash, proofHash, code } : null;
  }

  return {
    async intake(ip: string) {
      if (!await allowAuthAttempt(service, rateKey, 'patientRecoveryIntake', ip, ip)) return null;
      const reference = issueOpaqueToken();
      const { data, error } = await service.rpc('intake_patient_recovery', { p_intake_hash: reference.hash });
      return !error && data === true ? reference.value : null;
    },

    async appeal(reference: unknown, ip: string) {
      const digest = hashToken(reference);
      if (digest && await allowAuthAttempt(service, rateKey, 'patientRecoveryAppeal', digest, ip)) {
        await service.rpc('appeal_patient_recovery', { p_intake_hash: digest });
      }
    },

    async requestOtp(reference: unknown, invitation: unknown, ip: string) {
      const digest = hashToken(reference);
      const invite = hashToken(invitation);
      if (!digest || !invite || !await allowAuthAttempt(service, rateKey, 'patientRecoveryDelivery', invite, ip)) return;
      const { data, error } = await service.rpc('patient_recovery_otp_destination', {
        p_intake_hash: digest, p_invitation_hash: invite,
      });
      const phone = typeof data === 'string' && normalizePhone(data);
      if (!error && phone && await allowAuthAttempt(service, rateKey, 'patientRecoveryDestination', phone, ip)) {
        await createAuthClient().auth.signInWithOtp({ phone, options: { shouldCreateUser: false } }).catch(() => null);
      }
    },

    async prepare(reference: unknown, invitation: unknown, code: unknown, ip: string) {
      const key = totpKeys[keyId];
      if (!key) return null;
      const attempt = await claim(reference, invitation, code, ip, false);
      if (!attempt || !isId(attempt.data.subject) || typeof attempt.data.phone !== 'string') return null;
      const phone = normalizePhone(attempt.data.phone);
      if (!phone) return null;
      const client = createAuthClient();
      const { data, error } = await client.auth.verifyOtp({ phone, token: attempt.code, type: 'sms' });
      if (error || !data.session) return null;
      try {
        const proof = await verifiedSession(client, data.session.access_token, issuer);
        if (!proof || proof.userId !== attempt.data.subject || '+' + proof.phone?.replace(/^\+/u, '') !== phone) return null;
        const receipt = issueOpaqueToken();
        const factor = randomUUID();
        const setup = createTotp('Patient');
        const prepared = await service.rpc('prepare_patient_recovery_enrollment', {
          p_intake_hash: attempt.referenceHash, p_invitation_hash: attempt.proofHash, p_attempt: attempt.data.attempt,
          p_native: proof.sessionId, p_enrollment_hash: receipt.hash, p_factor: factor,
          p_encrypted_factor: encryptTotp(setup.secret, factor, keyId, key),
        });
        return !prepared.error && prepared.data === true ? { enrollment: receipt.value, uri: setup.uri } : null;
      } finally {
        // This OTP session is for contact proof only, including on a losing or ambiguous attempt.
        await client.auth.signOut({ scope: 'local' }).catch(() => null);
      }
    },

    async confirm(reference: unknown, receipt: unknown, code: unknown, ip: string) {
      const attempt = await claim(reference, receipt, code, ip, true);
      if (!attempt || !isId(attempt.data.factor) || typeof attempt.data.encrypted !== 'string') return false;
      const factor = decryptTotp(attempt.data.encrypted, attempt.data.factor, totpKeys);
      return !!factor && await verifyTotp(factor, attempt.data.factor, attempt.code, async (id, step) => {
        const { data, error } = await service.rpc('finish_patient_recovery_enrollment', {
          p_intake_hash: attempt.referenceHash, p_enrollment_hash: attempt.proofHash,
          p_attempt: attempt.data.attempt, p_factor: id, p_step: step,
        });
        return !error && data === true;
      });
    },
  };
}
