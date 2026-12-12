import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

const execFileAsync = promisify(execFile);

async function query(sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  const args = ['-XqAtw', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', sql];
  const { stdout } = await execFileAsync(
    container ? 'docker' : (process.env.OCAIS_TEST_PSQL ?? 'psql'),
    container ? ['exec', container, 'psql', ...args] : ['-h', '127.0.0.1', '-p', '54322', ...args],
    {
      env: { ...process.env, PGPASSWORD: 'postgres', PGCLIENTENCODING: 'UTF8' },
      timeout: 8000,
    },
  );
  return stdout.trim();
}

describe('restricted authentication data access RPCs', () => {
  it('owns and pins both action-specific functions behind service_role only', async () => {
    const rows = await query(`
      SELECT p.proname, pg_get_userbyid(p.proowner) = trusted.owner, p.prosecdef,
             coalesce(p.proconfig = ARRAY['search_path=""'], false),
             has_function_privilege('service_role', p.oid, 'EXECUTE'),
             has_function_privilege('anon', p.oid, 'EXECUTE'),
             has_function_privilege('authenticated', p.oid, 'EXECUTE'),
             has_function_privilege('authenticator', p.oid, 'EXECUTE'),
             EXISTS (
               SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner)))
               WHERE grantee = 0 AND privilege_type = 'EXECUTE'
             )
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      JOIN LATERAL (
        SELECT pg_get_userbyid(c.relowner) AS owner
        FROM pg_class c JOIN pg_namespace cn ON cn.oid = c.relnamespace
        WHERE cn.nspname = 'public'
          AND c.relname = CASE p.proname
            WHEN 'patient_profile_exists_for_subject' THEN 'patients'
            ELSE 'audit_logs'
          END
      ) trusted ON true
      WHERE n.nspname = 'public'
        AND p.proname IN ('patient_profile_exists_for_subject', 'record_authentication_audit_event')
      ORDER BY p.proname;
    `);
    expect(rows.split(/\r?\n/u)).toEqual([
      'patient_profile_exists_for_subject|t|t|t|t|f|f|f|f',
      'record_authentication_audit_event|t|t|t|t|f|f|f|f',
    ]);

    for (const role of ['anon', 'authenticated', 'authenticator']) {
      for (const call of [
        `SELECT public.patient_profile_exists_for_subject(gen_random_uuid());`,
        `SELECT public.record_authentication_audit_event(
           'auth_failure','unknown',gen_random_uuid(),NULL,NULL
         );`,
      ]) {
        await expect(query(`
          BEGIN;
          SET LOCAL ROLE ${role};
          ${call}
          ROLLBACK;
        `)).rejects.toMatchObject({
          stderr: expect.stringMatching(/42501: permission denied for function/),
        });
      }
    }
  }, 30_000);

  it('returns only non-deleted existence for the exact subject and fails closed on null', async () => {
    const subject = randomUUID();
    const other = randomUUID();
    const patient = randomUUID();
    const rows = await query(`
      BEGIN;
      INSERT INTO public.patients(id,user_id,phone,prn,full_name,age,deleted_at)
      VALUES ('${patient}','${subject}','+15550109991','${randomUUID()}','Synthetic restricted patient',30,NULL);
      SET LOCAL ROLE service_role;
      SELECT public.patient_profile_exists_for_subject('${subject}');
      SELECT public.patient_profile_exists_for_subject('${other}');
      RESET ROLE;
      UPDATE public.patients SET deleted_at=now() WHERE id='${patient}';
      SET LOCAL ROLE service_role;
      SELECT public.patient_profile_exists_for_subject('${subject}');
      SELECT public.patient_profile_exists_for_subject(NULL) IS NULL;
      ROLLBACK;
    `);
    expect(rows.split(/\r?\n/u)).toEqual(['t', 'f', 'f', 't']);
  });

  it('accepts the existing audit vocabulary and rejects null or unknown values before insertion', async () => {
    const requestId = randomUUID();
    const valid = await query(`
      BEGIN;
      SET LOCAL ROLE service_role;
      DO $$
      BEGIN
        PERFORM public.record_authentication_audit_event(
          'auth_failure','unknown','${requestId}',NULL,NULL
        );
      END
      $$;
      RESET ROLE;
      SELECT count(*), bool_and(entity_type='authentication'),
             bool_and(entity_id=('${requestId}'::uuid)),
             bool_and(user_id IS NULL), bool_and(hospital_id IS NULL)
      FROM public.audit_logs WHERE request_id='${requestId}';
      ROLLBACK;
    `);
    expect(valid).toBe('1|t|t|t|t');

    for (const args of [
      "NULL,'unknown',gen_random_uuid(),NULL,NULL",
      "'auth_failure',NULL,gen_random_uuid(),NULL,NULL",
      "'auth_failure','unknown',NULL,NULL,NULL",
      "'invented','unknown',gen_random_uuid(),NULL,NULL",
      "'auth_failure','invented',gen_random_uuid(),NULL,NULL",
    ]) {
      await expect(query(`
        BEGIN;
        SET LOCAL ROLE service_role;
        SELECT public.record_authentication_audit_event(${args});
        ROLLBACK;
      `)).rejects.toMatchObject({
        stderr: expect.stringMatching(/22023/),
      });
    }
  }, 30_000);

  it('keeps the original direct table operations denied even when hosted-like service rights are absent', async () => {
    for (const sql of [
      `SELECT id FROM public.patients LIMIT 1;`,
      `INSERT INTO public.audit_logs(role,action,entity_type,entity_id)
       VALUES ('unknown','auth_success','authentication',gen_random_uuid());`,
    ]) {
      await expect(query(`
        BEGIN;
        REVOKE ALL ON public.patients, public.audit_logs FROM service_role;
        SET LOCAL ROLE service_role;
        ${sql}
        ROLLBACK;
      `)).rejects.toMatchObject({
        stderr: expect.stringMatching(/42501: permission denied for table/),
      });
    }
  }, 20_000);
});
