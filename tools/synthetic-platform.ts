import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import type { SupabaseClient } from '../packages/database/src';
import { isId } from '../packages/auth/src';

export function fixtureLiteral(value: string) {
  return "'" + value.replaceAll("'", "''") + "'";
}

function syntheticSqlCommand(api: string, sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  if (container ? container !== 'supabase_db_ocais-phase5c2-proof-17af2c3d' || api !== 'http://127.0.0.1:57321'
    : !process.env.CI || api !== 'http://127.0.0.1:54321') {
    throw new Error('Expected the authorized synthetic authentication fixture');
  }
  const psql = ['-XqAtw', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', sql];
  return {
    file: container ? 'docker' : 'psql',
    args: container ? ['exec', container, 'psql', ...psql] : ['-h', '127.0.0.1', '-p', '54322', ...psql],
    options: { encoding: 'utf8' as const, env: { ...process.env, PGPASSWORD: 'postgres' }, timeout: 8000 },
  };
}

function fixtureError(error: unknown) {
  const state = (error as { stderr?: string }).stderr?.match(/ERROR:\s+([0-9A-Z]{5}):/u)?.[1];
  return new Error(state ? 'Synthetic SQL failed (' + state + ')' : 'Synthetic SQL failed');
}

export function syntheticAuthSql(api: string, sql: string) {
  const command = syntheticSqlCommand(api, sql);
  try {
    return execFileSync(command.file, command.args, { ...command.options, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (error) {
    throw fixtureError(error);
  }
}

export async function syntheticAuthSqlAsync(api: string, sql: string) {
  const command = syntheticSqlCommand(api, sql);
  try {
    return (await promisify(execFile)(command.file, command.args, command.options)).stdout.trim();
  } catch (error) {
    throw fixtureError(error);
  }
}

// Known test identities are seeded by the isolated database owner, never by the service API.
export async function syntheticPlatformOperator(service: SupabaseClient, api: string, account: string, digest: string,
  factor?: { id: string; encrypted: string },
) {
  if (!isId(account) || (factor && !isId(factor.id))) throw new Error('Invalid fixture account');
  syntheticAuthSql(api, 'SELECT 1');
  const user = await service.auth.admin.createUser({
    email: 'admin-' + account + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'),
    email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
  });
  if (user.error || !isId(user.data.user?.id)) throw new Error('Synthetic principal not registered');
  syntheticAuthSql(api, `
    BEGIN;
    INSERT INTO public.platform_operators(id,auth_user_id,password_hash) VALUES
      (${fixtureLiteral(account)},${fixtureLiteral(user.data.user.id)},${fixtureLiteral(digest)});
    ${factor ? `INSERT INTO public.auth_factors(id,portal,account_id,encrypted_secret) VALUES
      (${fixtureLiteral(factor.id)},'admin',${fixtureLiteral(account)},${fixtureLiteral(factor.encrypted)});` : ''}
    COMMIT;
  `);
  return user.data.user.id;
}

export function removeSyntheticPlatformOperator(api: string, account: string) {
  if (!isId(account)) throw new Error('Invalid fixture account');
  syntheticAuthSql(api, `
    DELETE FROM public.auth_factors WHERE portal='admin' AND account_id=${fixtureLiteral(account)};
    DELETE FROM public.platform_operators WHERE id=${fixtureLiteral(account)};
  `);
}
