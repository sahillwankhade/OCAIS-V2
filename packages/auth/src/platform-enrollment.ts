import { randomBytes, randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@ocaise/database';
import { hashPassword } from './credentials';
import { isId } from './index';
import { loadPasswordBlocklist } from './operator-provision';
import { hashToken, issueOpaqueToken } from './sessions';
import { createTotp, decryptTotp, encryptTotp, verifyTotp } from './totp';

export async function deliverPlatformInvitation(
  service: SupabaseClient, actor: string, appointment: string,
  deliver: (recipient: { email: string; invitation: string }) => Promise<void>,
) {
  const session = hashToken(actor);
  if (!session || !isId(appointment)) return false;
  const invite = issueOpaqueToken();
  const result = await service.rpc('issue_platform_invitation', {
    p_actor_hash: session, p_case: appointment, p_invitation_hash: invite.hash,
  });
  if (result.error || typeof result.data !== 'string') return false;
  // The verified delivery boundary gets the only copy; the issuer gets no token.
  try {
    await deliver({ email: result.data, invitation: invite.value });
  } catch {
    throw new Error('Platform invitation delivery could not be confirmed');
  }
  return true;
}

export function platformEnrollment(
  service: SupabaseClient, keys: Readonly<Record<string, Buffer>>, keyId: string, blocklist: string,
) {
  return {
    async prepare(appointment: string, account: string, invitation: unknown, contactProof: unknown, password: unknown) {
      const invite = hashToken(invitation);
      const contact = hashToken(contactProof);
      const key = keys[keyId];
      if (!isId(appointment) || !isId(account) || !invite || !contact || !key || typeof password !== 'string') return null;
      const credential = await hashPassword(password, await loadPasswordBlocklist(blocklist)).catch(() => null);
      if (!credential) return null;
      const factor = randomUUID();
      const { secret, uri } = createTotp('Platform administrator');
      const enrollment = issueOpaqueToken();
      const result = await service.rpc('prepare_platform_enrollment', {
        p_case: appointment, p_operator: account, p_invitation_hash: invite, p_contact_hash: contact,
        p_enrollment_hash: enrollment.hash, p_password: credential, p_factor: factor,
        p_encrypted_factor: encryptTotp(secret, factor, keyId, key),
      });
      return !result.error && result.data === true ? { enrollment: enrollment.value, secret, uri } : null;
    },

    async confirm(appointment: string, enrollment: unknown, code: unknown): Promise<'denied' | 'pending' | 'activated'> {
      const digest = hashToken(enrollment);
      if (!isId(appointment) || !digest || typeof code !== 'string' || !/^\d{6}$/u.test(code)) return 'denied';
      const { data, error } = await service.rpc('take_platform_confirmation', {
        p_case: appointment, p_enrollment_hash: digest,
      });
      if (error || !data || !isId(data.account) || !isId(data.factor) || typeof data.encrypted !== 'string' ||
          !Number.isInteger(data.attempt) || (data.action !== 'appoint' && data.action !== 'recover')) return 'denied';
      const factor = decryptTotp(data.encrypted, data.factor, keys);
      if (!factor) return 'denied';
      let confirmedStep: number | undefined;
      const verified = await verifyTotp(factor, data.factor, code, async (_factor, step) => {
        confirmedStep = step;
        return true;
      });
      if (!verified || confirmedStep === undefined) return 'denied';
      let principal: unknown = data.user;
      if (!isId(principal) && data.action === 'appoint') {
        // Only a principal reserved for this case can be reconciled by the next attempt.
        const created = await service.auth.admin.createUser({
          email: 'admin-' + data.account + '@staff.ocais.invalid',
          email_confirm: true, password: randomBytes(32).toString('base64url'),
          app_metadata: { ocais_reserved: 'v1', ocais_appointment: appointment.toLowerCase() },
        }).catch(() => null);
        principal = created && !created.error ? created.data.user?.id : null;
      }
      if (isId(principal)) {
        const activation = await Promise.resolve(service.rpc('finish_platform_enrollment', {
          p_case: appointment, p_enrollment_hash: digest, p_attempt: data.attempt, p_user: principal,
          p_factor: data.factor, p_step: confirmedStep,
        })).catch(() => null);
        if (activation && !activation.error) return activation.data === true ? 'activated' : 'denied';
      }
      await Promise.resolve(service.rpc('note_platform_reconciliation', {
        p_case: appointment, p_enrollment_hash: digest, p_attempt: data.attempt,
      })).catch(() => null);
      return 'pending';
    },
  };
}
