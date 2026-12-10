import { createHash, randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import type { SupabaseClient } from '@ocaise/database';
import { isId } from './index';
import { hashPin } from './credentials';
import { issueOpaqueToken } from './sessions';

export async function loadPasswordBlocklist(path: string) {
  if (!isAbsolute(path)) throw new Error('Use an absolute path to a managed SHA-1 password blocklist');
  const source = await stat(path);
  if (!source.isFile() || source.size < 40 || source.size > 64 * 1024 * 1024) throw new Error('Password blocklist is unavailable or invalid');
  const digests = new Set<string>();
  for (const line of (await readFile(path, 'utf8')).trim().split(/\r?\n/u)) {
    const digest = line.split(':')[0]?.toUpperCase();
    if (!digest || !/^[A-F0-9]{40}$/u.test(digest)) throw new Error('Invalid managed password blocklist');
    digests.add(digest);
  }
  return async (password: string) => digests.has(createHash('sha1').update(password, 'utf8').digest('hex').toUpperCase());
}

type Provisioning = {
  accountId: string; operatorReference: string; credential: string; portal: 'hospital'; hospitalId: string;
};

export async function provisionOperator(database: SupabaseClient, input: Provisioning) {
  if (input.portal !== 'hospital' || !isId(input.accountId) || !isId(input.operatorReference) ||
      !isId(input.hospitalId)) throw new Error('Invalid Hospital provisioning request');
  const id = input.accountId.toLowerCase();
  const [account, canonical] = await Promise.all([
    database.from('staff_accounts').select('id').eq('id', id).eq('hospital_id', input.hospitalId)
      .is('auth_user_id', null).eq('pin_hash', 'pending_phase_5')
      .is('disabled_at', null).is('deleted_at', null).maybeSingle(),
    database.from('staff_identities').select('staff_id').eq('staff_id', id).maybeSingle(),
  ]);
  if (account.error || canonical.error || !account.data || canonical.data) {
    throw new Error('Initial Hospital enrollment is unavailable');
  }
  const credential = await hashPin(input.credential);
  const lookup = { p_account_id: id, p_portal: input.portal };
  let principal = await database.rpc('lookup_reserved_principal', lookup);
  if (principal.error) throw new Error('Reserved principal lookup failed');
  if (!principal.data) {
    await database.auth.admin.createUser({
      email: input.portal + '-' + id + '@staff.ocais.invalid',
      email_confirm: true, password: randomBytes(32).toString('base64url'), app_metadata: { ocais_reserved: 'v1' },
    });
    // A retry can recover a previously created, server-marked principal.
    // An unmarked native account is never adopted.
    principal = await database.rpc('lookup_reserved_principal', lookup);
  }
  if (principal.error || !isId(principal.data)) throw new Error('Reserved principal unavailable');
  const invite = issueOpaqueToken();
  const { data, error } = await database.rpc('issue_operator_onboarding', {
    ...lookup, p_hospital_id: input.hospitalId,
    p_auth_user_id: principal.data, p_credential_hash: credential, p_invitation_hash: invite.hash,
    p_operator_reference: input.operatorReference, p_recovery: false,
  });
  if (error || data !== true) throw new Error('Provisioning was denied');
  return { accountId: id, invitation: invite.value };
}
