import { execFile, execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import type { SupabaseClient } from '../packages/database/src';
import { isId } from '../packages/auth/src';

export function localAuthorityFixture() {
  const api = process.env.OCAIS_TEST_SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.OCAIS_TEST_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.OCAIS_TEST_SERVICE_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  const keys: { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string } =
    api && anon && service ? { API_URL: api, ANON_KEY: anon, SERVICE_ROLE_KEY: service } :
      JSON.parse(execFileSync("supabase", ["status", "-o", "json"], {
        encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      }));
  if (keys.API_URL !== "http://127.0.0.1:54321" &&
      !(keys.API_URL === "http://127.0.0.1:55321" && process.env.OCAIS_TEST_PSQL_CONTAINER === "supabase_db_ocais7lrehearsal")) {
    throw new Error("Expected isolated local authority stack");
  }
  return keys;
}

export function fixtureLiteral(value: string) {
  return "'" + value.replaceAll("'", "''") + "'";
}

function syntheticSqlCommand(api: string, sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  const localFixture = (api === 'http://127.0.0.1:54321' && container === 'supabase_db_OCAIS-V2')
    || (api === 'http://127.0.0.1:54321' && container === 'supabase_db_ocais7baf2b404')
    || (api === 'http://127.0.0.1:55321' && container === 'supabase_db_ocais7lrehearsal')
    || (api === 'http://127.0.0.1:57321' && container === 'supabase_db_ocais-phase5c2-proof-17af2c3d')
    || (api === 'http://127.0.0.1:59321' && container === 'supabase_db_ocais-phase5d5-proof-7e48b0c')
    || (api === 'http://127.0.0.1:59421' && container === 'supabase_db_ocais-phase5d5-final-7e48b0c')
    || (api === 'http://127.0.0.1:59521' && container === 'supabase_db_ocais-phase5d6-5be311c');
  if (container ? !localFixture : !process.env.CI || api !== 'http://127.0.0.1:54321') {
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

type SyntheticStaffAccount = {
  id: string;
  hospital_id: string;
  auth_user_id: string;
  full_name: string;
  role: 'doctor' | 'receptionist' | 'admin';
  pin_hash: string;
  doctor_id?: string | null;
};

export function seedSyntheticHospitalStaff(api: string, account: SyntheticStaffAccount) {
  const doctor = account.doctor_id ? fixtureLiteral(account.doctor_id) : 'NULL';
  syntheticAuthSql(api, `
    INSERT INTO public.staff_accounts(id,hospital_id,auth_user_id,full_name,role,pin_hash,doctor_id)
    VALUES (${fixtureLiteral(account.id)},${fixtureLiteral(account.hospital_id)},${fixtureLiteral(account.auth_user_id)},
      ${fixtureLiteral(account.full_name)},${fixtureLiteral(account.role)},${fixtureLiteral(account.pin_hash)},${doctor});
  `);
}

export function seedSyntheticHospitalFactor(api: string, account: string, id: string, encrypted: string) {
  syntheticAuthSql(api, `
    INSERT INTO public.auth_factors(id,portal,account_id,encrypted_secret)
    VALUES (${fixtureLiteral(id)},'hospital',${fixtureLiteral(account)},${fixtureLiteral(encrypted)});
  `);
}

export function removeSyntheticHospitalFactor(api: string, account: string) {
  syntheticAuthSql(api, `
    DELETE FROM public.auth_factors WHERE portal='hospital' AND account_id=${fixtureLiteral(account)};
  `);
}
