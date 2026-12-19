import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';

describe('Isolated station state', () => {
  it('denies expired leases and identifiers, and does not consume an identifier across a station assignment', async () => {
    const device = randomUUID();
    const foreignStation = randomUUID();
    const expiredDisplay = randomUUID();
    const booking = randomUUID();
    const nonce = randomBytes(32).toString('hex');
    const secret = randomBytes(32).toString('hex');
    const foreignSecret = randomBytes(32).toString('hex');
    const expiredSecret = randomBytes(32).toString('hex');
    const rows = await query(`
      BEGIN;
      INSERT INTO public.appointments(id, hospital_id, doctor_id, patient_id, token_number, slot_date, slot_start_time, slot_end_time)
      SELECT '${booking}', a.hospital_id, a.doctor_id, a.patient_id, 3999,
             (now() AT TIME ZONE h.timezone)::date, '23:50','23:59'
      FROM public.appointments a JOIN public.hospitals h ON h.id = a.hospital_id WHERE a.id = '${hospitalA.appointmentId}';
      INSERT INTO public.hospital_devices(device_id, hospital_id, doctor_id, device_type)
        SELECT '${device}'::uuid, hospital_id, doctor_id, 'SCAN'::public.device_type FROM public.appointments WHERE id = '${booking}'
        UNION ALL SELECT '${foreignStation}'::uuid, hospital_id, doctor_id, 'SCAN'::public.device_type
          FROM public.appointments WHERE id = '${hospitalB.appointmentId}'
        UNION ALL SELECT '${expiredDisplay}'::uuid, hospital_id, doctor_id, 'DISPLAY'::public.device_type FROM public.appointments WHERE id = '${booking}';
      INSERT INTO ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
        SELECT device_id,hospital_id,doctor_id,device_type,
          CASE WHEN hospital_id = '${hospitalA.id}' THEN '${hospitalA.adminId}'::uuid ELSE '${hospitalB.adminId}'::uuid END,
          now()-interval '8 hours',extensions.digest(CASE
            WHEN device_id = '${expiredDisplay}' THEN '${expiredSecret}'
            WHEN device_id = '${foreignStation}' THEN '${foreignSecret}' ELSE '${secret}' END, 'sha256'),
          now() + CASE WHEN device_id = '${expiredDisplay}' THEN interval '-1 second' ELSE interval '1 hour' END
        FROM public.hospital_devices WHERE device_id IN ('${device}', '${foreignStation}', '${expiredDisplay}');
      INSERT INTO public.qr_nonces(nonce_hash, appointment_id, expires_at, purpose)
        VALUES (encode(extensions.digest('${nonce}','sha256'),'hex'), '${booking}', now()-interval '1 second', 'station');
      SET LOCAL ROLE service_role;
      SELECT public.read_station_display('${expiredDisplay}', '${expiredSecret}') IS NULL;
      SELECT public.verify_station_identifier('${device}', '${secret}', '${nonce}') IS NULL;
      UPDATE public.qr_nonces SET expires_at=now()+interval '1 minute' WHERE appointment_id='${booking}';
      SELECT public.verify_station_identifier('${foreignStation}', '${foreignSecret}', '${nonce}') IS NULL;
      SELECT consumed FROM public.qr_nonces WHERE appointment_id='${booking}';
      SELECT public.verify_station_identifier('${device}', '${secret}', '${nonce}')->>'verified';
      SELECT public.verify_station_identifier('${device}', '${secret}', '${nonce}') IS NULL;
      SELECT state FROM public.appointments WHERE id='${booking}';
      ROLLBACK;
    `).catch((error: { stderr?: string }) => {
      // The child-process error can include the full command with synthetic credentials.
      const state = error.stderr?.match(/ERROR:\s+([0-9A-Z]{5}):/u)?.[1];
      throw new Error(state ? 'Station fixture SQL failed (' + state + ')' : 'Station fixture SQL failed');
    });
    expect(rows.split(/\r?\n/)).toEqual(['t','t','t','f','true','t','BOOKED']);
  });
});

const execFileAsync = promisify(execFile);
const hospitalA = {
  id: 'a1b2c3d4-e5f6-7890-1234-567890abcdef',
  adminId: 'b2c3d4e5-f6a7-8901-2345-678901bcdef0',
  appointmentId: '99999999-9999-9999-9999-999999999999',
  patientId: 'a1b2c3d4-e5f6-7890-1234-567890a1b234',
};
const hospitalB = {
  id: 'b2c3d4e5-f6a7-8901-2345-678901abcdef',
  adminId: 'b2c3d4e5-f6a7-8901-2345-678901bcdef2',
  appointmentId: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  patientId: 'b2c3d4e5-f6a7-8901-2345-678901b2c345',
};

async function query(sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  const args = ['-XqAtw', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', sql];
  const { stdout } = await execFileAsync(
    container ? 'docker' : (process.env.OCAIS_TEST_PSQL ?? 'psql'),
    container ? ['exec', container, 'psql', ...args] : ['-h', '127.0.0.1', '-p', '54322', ...args],
    {
      env: { ...process.env, PGPASSWORD: 'postgres', PGCLIENTENCODING: 'UTF8' },
      timeout: 4000,
    },
  );
  return stdout.trim();
}

function literal(value: string) {
  return "'" + value.replaceAll("'", "''") + "'";
}

it('limits platform succession to fixed backend routines and private operator state', async () => {
  const result = await query(`
    SELECT NOT has_table_privilege('service_role','public.platform_operators','INSERT,UPDATE,DELETE');
    SELECT coalesce((
      SELECT relrowsecurity AND NOT has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE')
      FROM pg_class WHERE oid=to_regclass('ocais_private.platform_appointments')
    ),false);
    SELECT coalesce((
      SELECT has_function_privilege('service_role',oid,'EXECUTE')
        AND NOT has_function_privilege('authenticated',oid,'EXECUTE')
        AND NOT has_function_privilege('anon',oid,'EXECUTE')
      FROM pg_proc WHERE oid=to_regprocedure('public.approve_platform_quorum(uuid,uuid,uuid,bigint,text,uuid[],text[])')
    ),false);
  `);
  expect(result.split(/\r?\n/u)).toEqual(['t','t','t']);
});

it('keeps patient recovery decisions and evidence private and requires recovery fences for patient authority', async () => {
  const result = await query(`
    SELECT count(*) FROM pg_class WHERE oid IN (
        to_regclass('ocais_private.patient_recovery_cases'),to_regclass('ocais_private.patient_recovery_people'),
        to_regclass('ocais_private.patient_recovery_audit'))
      AND relrowsecurity AND NOT has_table_privilege('service_role',oid,'SELECT,INSERT,UPDATE,DELETE')
      AND NOT has_table_privilege('authenticated',oid,'SELECT,INSERT,UPDATE,DELETE');
    SELECT count(*) FROM pg_proc WHERE oid IN (
        to_regprocedure('public.review_patient_recovery(text,uuid,integer,text)'),
        to_regprocedure('public.execute_patient_recovery(text,uuid,uuid)'),
        to_regprocedure('public.finish_patient_recovery_enrollment(text,text,integer,uuid,bigint)'))
      AND has_function_privilege('service_role',oid,'EXECUTE')
      AND NOT has_function_privilege('authenticated',oid,'EXECUTE')
      AND NOT has_function_privilege('anon',oid,'EXECUTE');
    SELECT position('patient_recovery_cases' IN pg_get_functiondef(
        'ocais_private.patient_assurance(uuid,uuid,boolean)'::regprocedure)) > 0;
  `);
  expect(result.split(/\r?\n/u)).toEqual(['3','3','t']);
});

it('retires both legacy credential reset RPCs without exposing private routines', async () => {
  const result = await query(`
    BEGIN;
    SELECT NOT has_schema_privilege('service_role','ocais_private','USAGE')
      AND NOT has_function_privilege('service_role','ocais_private.invalidate_operator_sessions(uuid,text,boolean)','EXECUTE')
      AND NOT has_function_privilege('service_role','ocais_private.issue_operator_onboarding(uuid,text,uuid,uuid,text,text,uuid,boolean)','EXECUTE');
    SET LOCAL ROLE service_role;
    SELECT public.reset_hospital_operator(NULL,'${hospitalA.adminId}',NULL,NULL,NULL) = false;
    SELECT public.invalidate_operator_sessions('${hospitalA.adminId}','hospital',true) = false;
    ROLLBACK;
  `);
  expect(result.split(/\r?\n/u)).toEqual(['t','t','t']);
});

it('requires governed writes for staff credential recovery artifacts', async () => {
  const result = await query(`
    SELECT NOT has_table_privilege('service_role', 'public.auth_operator_invitations', 'INSERT,UPDATE,TRUNCATE');
    SELECT NOT has_column_privilege('service_role', 'public.auth_challenges', 'encrypted_factor', 'INSERT,UPDATE')
      AND has_column_privilege('service_role', 'public.auth_challenges', 'token_hash', 'INSERT');
    SELECT EXISTS (
      SELECT 1 FROM pg_trigger WHERE tgname='protect_staff_credentials'
        AND tgrelid='public.staff_accounts'::regclass AND tgenabled='O'
    );
  `);
  expect(result.split(/\r?\n/u)).toEqual(['t','t','t']);
});

it('keeps privileged approvals private and limits suspension operations to the backend', async () => {
  const result = await query(`
    SELECT coalesce((
      SELECT relrowsecurity AND NOT has_table_privilege('authenticated', oid, 'SELECT,INSERT,UPDATE')
             AND NOT has_table_privilege('service_role', oid, 'SELECT,INSERT,UPDATE')
      FROM pg_class WHERE oid = to_regclass('ocais_private.privileged_suspensions')
    ), false);
    SELECT coalesce((
      SELECT has_function_privilege('service_role', oid, 'EXECUTE')
             AND NOT has_function_privilege('authenticated', oid, 'EXECUTE')
             AND NOT has_function_privilege('anon', oid, 'EXECUTE')
      FROM pg_proc WHERE oid = to_regprocedure('public.execute_operator_suspension(text,uuid,uuid)')
    ), false);
  `);
  expect(result.split(/\r?\n/u)).toEqual(['t', 't']);
});

it('retains legacy staff cutoffs and applies the exact version-two windows', async () => {
  const result = await query(`
    WITH example AS (
      SELECT jsonb_populate_record(NULL::public.app_sessions, jsonb_build_object(
        'portal', 'hospital', 'created_at', '2026-01-01T00:00:00Z', 'last_active_at', '2026-01-01T00:00:00Z',
        'expires_at', '2026-01-01T08:00:00Z', 'staff_policy_version', 1)) AS old,
        jsonb_populate_record(NULL::public.app_sessions, jsonb_build_object(
        'portal', 'hospital', 'created_at', '2026-01-01T00:00:00Z', 'last_active_at', '2026-01-01T00:00:00Z',
        'expires_at', '2026-01-01T16:00:00Z', 'staff_policy_version', 2)) AS revised
    )
    SELECT ocais_private.staff_clock_valid(old, '2026-01-01T00:14:59Z'),
           ocais_private.staff_clock_valid(old, '2026-01-01T00:15:00Z'),
           ocais_private.staff_clock_valid(revised, '2026-01-01T01:59:59Z'),
           ocais_private.staff_clock_valid(revised, '2026-01-01T02:00:00Z'),
           ocais_private.staff_clock_valid(jsonb_populate_record(old,
             '{"last_active_at":"2026-01-01T07:59:59Z","expires_at":"2026-01-01T16:00:00Z"}'), '2026-01-01T08:00:00Z'),
           ocais_private.staff_clock_valid(jsonb_populate_record(revised,
             '{"last_active_at":"2026-01-01T15:59:59Z"}'), '2026-01-01T16:00:00Z')
    FROM example;
  `);
  expect(result).toBe('t|f|t|f|f|f');
});

describe('Privileged function execution', () => {
  const serverFunctions = [
    'allow_auth_attempt', 'cleanup_expired_auth_attempts', 'validate_staff_session',
    'get_session_identity', 'get_current_session_hospital_id', 'get_current_session_staff_id',
    'get_current_session_role', 'generate_qr_payload', 'verify_qr_payload', 'validate_qr_signing_key',
    'claim_walk_in', 'register_hospital', 'transition_appointment_state', 'deactivate_staff',
    'begin_scoped_staff_challenge', 'finish_scoped_staff_login', 'list_staff_contexts',
    'prepare_staff_context_switch', 'resolve_staff_login_grant', 'switch_staff_context',
    'read_station_display', 'verify_station_identifier',
  ];

  it('grants server RPCs to service_role and excludes PUBLIC and client roles', async () => {
    const rows = await query(`
      SELECT p.proname,
             has_function_privilege('anon', p.oid, 'EXECUTE'),
             has_function_privilege('authenticated', p.oid, 'EXECUTE'),
             has_function_privilege('service_role', p.oid, 'EXECUTE'),
             EXISTS (
               SELECT 1 FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner)))
               WHERE grantee = 0 AND privilege_type = 'EXECUTE'
             )
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname IN (${serverFunctions.map(literal).join(', ')})
      ORDER BY p.proname;
    `);
    expect(rows.split(/\r?\n/)).toEqual(
      [...serverFunctions].sort().map(name => `${name}|f|f|t|f`),
    );
  });

  it.each(['anon', 'authenticated'])('denies calls to the rate-limit functions as %s', async role => {
    for (const call of ["allow_auth_attempt('denied', 5, 60)", 'cleanup_expired_auth_attempts()']) {
      await expect(query(`
        BEGIN;
        SET LOCAL ROLE ${role};
        SELECT public.${call};
        ROLLBACK;
      `)).rejects.toMatchObject({
        stderr: expect.stringMatching(/42501: permission denied for function/),
      });
    }
  });

  it('allows service_role to enforce the limit and clean up expired attempts', async () => {
    const bucket = randomUUID();
    const expired = randomUUID();
    const rows = await query(`
      BEGIN;
      INSERT INTO public.auth_attempts (bucket, attempts, expires_at)
      VALUES ('${expired}', 1, now() - interval '1 minute');
      SET LOCAL ROLE service_role;
      SET LOCAL search_path = '';
      SELECT public.cleanup_expired_auth_attempts() >= 1;
      SELECT public.allow_auth_attempt('${bucket}', 1, 60);
      SELECT public.allow_auth_attempt('${bucket}', 1, 60);
      RESET ROLE;
      SELECT count(*) FROM public.auth_attempts WHERE bucket = '${expired}';
      SELECT attempts FROM public.auth_attempts WHERE bucket = '${bucket}';
      ROLLBACK;
    `);
    expect(rows.split(/\r?\n/)).toEqual(['t', 't', 'f', '0', '2']);
  });
});

describe('Function search path and rate-limit table protection', () => {
  it('pins the search path for every application function', async () => {
    const result = await query(`
      SELECT count(*), count(*) FILTER (WHERE 'search_path=""' = ANY(p.proconfig))
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname IN ('public', 'ocais_private') AND p.prokind = 'f';
    `);
    const [total, pinned] = result.split('|').map(Number);
    expect(total).toBeGreaterThanOrEqual(20);
    expect(pinned).toBe(total);
  });

  it.each(['anon', 'authenticated'])('denies direct rate-limit table access as %s', async role => {
    await expect(query(`
      BEGIN;
      SET LOCAL ROLE ${role};
      SELECT count(*) FROM public.auth_attempts;
      ROLLBACK;
    `)).rejects.toMatchObject({
      stderr: expect.stringMatching(/42501: permission denied for table auth_attempts/),
    });
  });

  it('resolves a valid server session with an empty caller search path', async () => {
    const tokenHash = randomBytes(32).toString('hex');
    const result = await query(`
      BEGIN;
      INSERT INTO public.app_sessions (token_hash, identity, expires_at, staff_id, staff_version)
      SELECT '${tokenHash}', jsonb_build_object('hospital_id', hospital_id, 'staff_id', id, 'role', role),
             now() + interval '1 minute', id, credential_version
      FROM public.staff_accounts WHERE id = '${hospitalA.adminId}';
      SET LOCAL ROLE service_role;
      SET LOCAL search_path = '';
      SET LOCAL request.jwt.claim.token_hash = '${tokenHash}';
      SELECT public.get_current_session_hospital_id(), public.get_current_session_staff_id(),
             public.get_current_session_role(), public.validate_staff_session('${hospitalA.adminId}');
      ROLLBACK;
    `);
    expect(result).toBe(`${hospitalA.id}|${hospitalA.adminId}|admin|t`);
  });
});

describe('Authenticated hospital isolation', () => {
  it.each([
    { label: 'Hospital A', own: hospitalA, other: hospitalB },
    { label: 'Hospital B', own: hospitalB, other: hospitalA },
  ])('limits $label staff access to their own hospital records', async ({ own, other }) => {
    // Both appointments belong to the same patient and must exist before applying RLS.
    const ids = `'${own.appointmentId}', '${other.appointmentId}'`;
    expect(await query(`
      SELECT count(DISTINCT hospital_id) FROM public.appointments
      WHERE id IN (${ids}) AND patient_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    `)).toBe('2');
    expect(await query(`
      SELECT count(*) FROM public.staff_accounts
      WHERE id = '${own.adminId}' AND hospital_id = '${own.id}' AND role = 'admin'
        AND deleted_at IS NULL AND disabled_at IS NULL;
    `)).toBe('1');

    // Reserve a fixture-only slot. The seed time can already fall on the hospital's current date.
    // This policy-level regression complements the signed native bearer integration test.
    const authUser = randomUUID();
    const authSession = randomUUID();
    const tokenHash = randomBytes(32).toString('hex');
    const ownToday = randomUUID();
    const otherToday = randomUUID();
    const visible = await query(`
      BEGIN;
      INSERT INTO auth.users(id, email, raw_app_meta_data) VALUES ('${authUser}', 'hospital-${own.adminId}@staff.ocais.invalid', '{"ocais_reserved":"v1"}');
      INSERT INTO auth.sessions(id, user_id) VALUES ('${authSession}', '${authUser}');
      UPDATE public.staff_accounts SET auth_user_id = '${authUser}' WHERE id = '${own.adminId}';
      INSERT INTO public.appointments(id, hospital_id, doctor_id, patient_id, token_number, slot_date, slot_start_time, slot_end_time, state)
      SELECT CASE WHEN a.id = '${own.appointmentId}' THEN '${ownToday}'::uuid ELSE '${otherToday}'::uuid END,
             a.hospital_id, a.doctor_id, a.patient_id, 3998, (now() AT TIME ZONE h.timezone)::date,
             '13:07', '13:22', a.state
      FROM public.appointments a JOIN public.hospitals h ON h.id = a.hospital_id WHERE a.id IN (${ids});
      INSERT INTO public.app_sessions (token_hash, identity, expires_at, staff_id, staff_version, auth_session_id, assurance, portal)
      SELECT '${tokenHash}', '{}', now() + interval '5 minutes', id, credential_version, '${authSession}', 'mfa', 'hospital'
      FROM public.staff_accounts WHERE id = '${own.adminId}';
      SET LOCAL ROLE authenticated;
      SET LOCAL request.jwt.claims = '{"sub":"${authUser}","session_id":"${authSession}","role":"authenticated","aud":"authenticated"}';
      SELECT current_user, row_security_active('public.appointments'::regclass);
      SELECT count(*) FROM public.appointments WHERE id IN ('${ownToday}', '${otherToday}');
      SELECT count(*) FROM public.patients WHERE id IN ('${own.patientId}', '${other.patientId}');
      SELECT public.read_appointment_operations('${ownToday}')->>'id',
             public.read_appointment_operations('${otherToday}') IS NULL;
      ROLLBACK;
    `);
    expect(visible.split(/\r?\n/)).toEqual([
      'authenticated|t', '0', '0', `${ownToday}|t`,
    ]);
  });
});

describe('Financial constraints', () => {
  it.each([
    ['payments', 'amount', 'chk_payments_amount_nonnegative'],
    ['appointments', 'amount_paid', 'chk_appointments_amount_paid_nonnegative'],
    ['doctors', 'consultation_fee', 'chk_doctors_consultation_fee_positive'],
  ])('rejects a negative %s.%s', async (table, column, constraint) => {
    await expect(query(`
      BEGIN;
      UPDATE public.${table} SET ${column} = -1
      WHERE id = (SELECT id FROM public.${table} ORDER BY id LIMIT 1);
      ROLLBACK;
    `)).rejects.toMatchObject({
      stderr: expect.stringMatching(new RegExp(`23514:.*"${constraint}"`)),
    });
  });
});

describe('Signed QR payloads', () => {
  it.each(['tampered', 'expired', 'concurrent replay'] as const)(
    'handles %s payloads',
    async (scenario) => {
      const key = randomBytes(32).toString('hex');
      const nonce = randomUUID();
      const nonceHash = createHash('sha256').update(nonce).digest('hex');
      const nonceFilter = `nonce_hash = '${nonceHash}' AND appointment_id = '${hospitalA.appointmentId}'`;
      // Each psql invocation opens an independent connection with a transaction-local key.
      const signedQuery = (sql: string) => query(`
        BEGIN;
        SET LOCAL search_path TO public, extensions;
        SET LOCAL app.qr_signing_key = '${key}';
        ${sql}
        COMMIT;
      `);
      const verify = (payload: string) =>
        signedQuery(`SELECT public.verify_qr_payload(${literal(payload)});`);
      const replayError = expect.stringMatching(/P0001: QR payload already used, expired, or invalid/);
      const nonceState = () => query(`
        SELECT consumed, consumed_at IS NOT NULL FROM public.qr_nonces WHERE ${nonceFilter};
      `);

      try {
        const payload = await signedQuery(`
          SELECT public.generate_qr_payload('${hospitalA.appointmentId}', '${nonce}');
        `);
        expect(payload.split(':')).toEqual([
          hospitalA.appointmentId, expect.stringMatching(/^\d+(\.\d+)?$/), nonce,
          expect.stringMatching(/^[a-f0-9]{64}$/),
        ]);
        expect(await nonceState()).toBe('f|f');

        if (scenario === 'tampered') {
          const tampered = payload.slice(0, -1) + (payload.endsWith('0') ? '1' : '0');
          await expect(verify(tampered)).rejects.toMatchObject({
            stderr: expect.stringMatching(/P0001: Invalid QR signature/),
          });
          expect(await nonceState()).toBe('f|f');
          await expect(verify(payload)).resolves.toBe(hospitalA.appointmentId);
        } else if (scenario === 'expired') {
          expect(await query(`
            UPDATE public.qr_nonces SET expires_at = now() - interval '1 minute'
            WHERE ${nonceFilter} RETURNING expires_at < now();
          `)).toBe('t');
          await expect(verify(payload)).rejects.toMatchObject({ stderr: replayError });
          expect(await nonceState()).toBe('f|f');
        } else {
          const results = await Promise.allSettled([verify(payload), verify(payload)]);
          expect(results).toEqual(expect.arrayContaining([
            { status: 'fulfilled', value: hospitalA.appointmentId },
            { status: 'rejected', reason: expect.objectContaining({ stderr: replayError }) },
          ]));
          expect(await nonceState()).toBe('t|t');
          await expect(verify(payload)).rejects.toMatchObject({ stderr: replayError });
        }
      } finally {
        await query(`DELETE FROM public.qr_nonces WHERE ${nonceFilter};`);
      }
    },
  );
});

describe('Staff session validation', () => {
  it.each([
    ['valid', '1 hour', false, 't'],
    ['expired', '-1 hour', false, 'f'],
    ['revoked by credential rotation', '1 hour', true, 'f'],
  ] as const)('checks a %s session', async (_scenario, lifetime, rotateCredentials, expected) => {
    const staffId = randomUUID();
    const tokenHash = randomBytes(32).toString('hex');
    const result = await query(`
      BEGIN;
      INSERT INTO public.staff_accounts (id, hospital_id, full_name, role, pin_hash)
      VALUES ('${staffId}', '${hospitalA.id}', 'Session integration fixture', 'admin', 'fixture');
      INSERT INTO public.app_sessions (token_hash, identity, expires_at, staff_id, staff_version)
      SELECT '${tokenHash}', jsonb_build_object('staff_id', id, 'hospital_id', hospital_id, 'role', role),
             now() + interval '${lifetime}', id, credential_version
      FROM public.staff_accounts WHERE id = '${staffId}';
      SELECT count(*) FROM public.app_sessions WHERE token_hash = '${tokenHash}';
      SELECT public.validate_staff_session('${staffId}');
      UPDATE public.staff_accounts SET credential_version = gen_random_uuid()
      WHERE id = '${staffId}' AND ${rotateCredentials};
      SELECT public.validate_staff_session('${staffId}');
      ROLLBACK;
    `);
    expect(result.split(/\r?\n/)).toEqual([
      '1', lifetime === '1 hour' ? 't' : 'f', expected,
    ]);
  });
});
describe('Application session state', () => {
  it.each(['expired', 'idle', 'disabled', 'rotated'] as const)('rejects %s staff state', async (state) => {
    const user = randomUUID();
    const nativeSession = randomUUID();
    const digest = randomBytes(32).toString('hex');
    const created = state === 'idle' ? "now() - interval '16 minutes'" : 'now()';
    const expiry = state === 'expired' ? "now() - interval '1 minute'" : "now() + interval '1 minute'";
    const mutate = {
      expired: '',
      idle: '',
      disabled: `UPDATE public.staff_accounts SET disabled_at = now() WHERE id = '${hospitalA.adminId}';`,
      rotated: `UPDATE public.staff_accounts SET credential_version = gen_random_uuid() WHERE id = '${hospitalA.adminId}';`,
    }[state];
    const result = await query(`
      BEGIN;
      INSERT INTO auth.users(id, email, raw_app_meta_data) VALUES ('${user}', 'hospital-${hospitalA.adminId}@staff.ocais.invalid', '{"ocais_reserved":"v1"}');
      INSERT INTO auth.sessions(id, user_id) VALUES ('${nativeSession}', '${user}');
      UPDATE public.staff_accounts SET auth_user_id = '${user}' WHERE id = '${hospitalA.adminId}';
      INSERT INTO public.app_sessions
        (token_hash, identity, expires_at, staff_id, staff_version, auth_session_id, assurance, portal, last_active_at)
      SELECT '${digest}', '{}', ${expiry}, id, credential_version, '${nativeSession}', 'mfa', 'hospital', ${created}
      FROM public.staff_accounts WHERE id = '${hospitalA.adminId}';
      ${mutate}
      SET LOCAL ROLE service_role;
      SELECT public.touch_auth_session('${digest}', 'hospital') IS NULL;
      ROLLBACK;
    `);
    expect(result).toBe('t');
  });

  it('excludes authenticated clients from writing authentication audit records', async () => {
    await expect(query(`
      BEGIN;
      SET LOCAL ROLE authenticated;
      INSERT INTO public.audit_logs(role, action, entity_type, entity_id)
      VALUES ('unknown', 'auth_success', 'authentication', gen_random_uuid());
      ROLLBACK;
    `)).rejects.toMatchObject({ stderr: expect.stringContaining('42501') });
  });
});

describe('Phase 5D.6 rotation boundaries', () => {
  it('keeps rate overlap and provider rewrap server-only and confirmed factor rewrap private', async () => {
    const result = await query(`
      SELECT has_function_privilege('service_role','public.allow_auth_attempt_pair(text,text,integer,integer)','EXECUTE'),
             has_function_privilege('service_role','public.rewrap_auth_provider_state(text,text,uuid,text,text)','EXECUTE'),
             NOT has_function_privilege('anon','public.allow_auth_attempt_pair(text,text,integer,integer)','EXECUTE'),
             NOT has_function_privilege('authenticated','public.rewrap_auth_provider_state(text,text,uuid,text,text)','EXECUTE'),
             NOT has_function_privilege('service_role','ocais_private.rewrap_totp_factor(uuid,text,bigint,text,text)','EXECUTE');
    `);
    expect(result).toBe('t|t|t|t|t');
  });

  it('charges both generations under contention without resetting an old-only budget', async () => {
    const digest = () => 'auth:v1:' + randomBytes(32).toString('hex');
    const [old, next, otherOld, otherNext, concurrentOld, concurrentNext] = Array.from({ length: 6 }, digest);
    try {
      const single = (bucket: string) => query("SELECT public.allow_auth_attempt('" + bucket + "',4,600);");
      const pair = (a: string, b: string) => query("SELECT public.allow_auth_attempt_pair('" + a + "','" + b + "',4,600);");
      for (let i = 0; i < 4; i++) expect(await single(old!)).toBe('t');
      expect(await pair(next!, old!)).toBe('f');
      expect(await pair(otherOld!, otherNext!)).toBe('t');
      const results = await Promise.all(Array.from({ length: 8 }, (_, i) => i % 2
        ? pair(concurrentOld!, concurrentNext!) : pair(concurrentNext!, concurrentOld!)));
      expect(results.filter((value) => value === 't')).toHaveLength(4);
      expect(await single(concurrentNext!)).toBe('f');
      expect(await single(concurrentOld!)).toBe('f');
      expect(await pair(otherOld!, otherOld!)).toBe('f');
      // Age only the synthetic buckets instead of waiting ten minutes.
      await query("UPDATE public.auth_attempts SET expires_at=now()-interval '1 second' WHERE bucket='" + concurrentOld + "';");
      expect(await single(concurrentNext!)).toBe('f');
      await query("UPDATE public.auth_attempts SET expires_at=now()-interval '1 second' WHERE bucket='" + concurrentNext + "';");
      expect(await single(concurrentNext!)).toBe('t');
      expect(await pair(otherOld!, otherNext!)).toBe('t');
    } finally {
      await query('DELETE FROM public.auth_attempts WHERE bucket IN (' +
        [old, next, otherOld, otherNext, concurrentOld, concurrentNext].map((bucket) => "'" + bucket + "'").join(',') + ');');
    }
  });
});
