import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const execFileAsync = promisify(execFile);

async function query(sql: string) {
  const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
  const args = [
    "-XqAtw",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-v",
    "VERBOSITY=verbose",
    "-c",
    sql,
  ];
  const { stdout } = await execFileAsync(
    container ? "docker" : (process.env.OCAIS_TEST_PSQL ?? "psql"),
    container
      ? ["exec", container, "psql", ...args]
      : ["-h", "127.0.0.1", "-p", "54322", ...args],
    {
      env: { ...process.env, PGPASSWORD: "postgres", PGCLIENTENCODING: "UTF8" },
      timeout: 10_000,
    },
  );
  return stdout.trim();
}

const hostedTableMasks = [
  ["app_sessions", "DELETE,INSERT,SELECT"],
  ["appointments", ""],
  ["audit_logs", ""],
  ["auth_attempts", "DELETE,INSERT,SELECT,UPDATE"],
  ["auth_challenges", "DELETE,SELECT"],
  ["auth_factors", "DELETE,INSERT,SELECT,UPDATE"],
  ["auth_operator_invitations", "DELETE,SELECT"],
  ["auth_patient_pending", "DELETE,INSERT,SELECT,UPDATE"],
  ["auth_provider_state", "INSERT,SELECT,UPDATE"],
  ["clinic_holidays", ""],
  ["digital_forms", ""],
  ["doctor_schedules", ""],
  ["doctors", ""],
  ["family_members", ""],
  ["hospital_devices", ""],
  ["hospitals", ""],
  ["notification_deliveries", ""],
  ["notifications", ""],
  ["patients", ""],
  ["payments", ""],
  ["platform_operators", "SELECT"],
  ["prescriptions", ""],
  ["qr_nonces", "DELETE,INSERT,SELECT,UPDATE"],
  ["queue_positions", ""],
  ["staff_accounts", "DELETE,INSERT,SELECT,UPDATE"],
  ["webhook_events", ""],
] as const;

describe("residual ACL correction", () => {
  it("removes non-DML grants and preserves exact service DML masks on all 26 tables", async () => {
    const ordinaryProfile =
      (await query(`
      SELECT has_table_privilege('service_role', 'public.appointments', 'INSERT');
    `)) === "t";
    const ordinaryMasks = hostedTableMasks.map(([name]) => {
      const dml = ["auth_challenges", "auth_operator_invitations"].includes(
        name,
      )
        ? "DELETE,SELECT"
        : name === "platform_operators"
          ? "SELECT"
          : "DELETE,INSERT,SELECT,UPDATE";
      return [name, dml] as const;
    });
    const tableMasks = ordinaryProfile ? ordinaryMasks : hostedTableMasks;
    const values = tableMasks.map(([name]) => `('${name}')`).join(",\n");
    const rows = await query(`
      WITH targets(name) AS (VALUES ${values}),
      masks AS (
        SELECT t.name, c.oid,
               coalesce((
                 SELECT string_agg(a.privilege_type, ',' ORDER BY a.privilege_type)
                 FROM aclexplode(c.relacl) a
                 JOIN pg_roles r ON r.oid = a.grantee
                 WHERE r.rolname = 'service_role'
                   AND a.privilege_type IN ('DELETE','INSERT','SELECT','UPDATE')
               ), '') AS actual_dml,
               coalesce((
                 SELECT string_agg(a.privilege_type, ',' ORDER BY a.privilege_type)
                 FROM aclexplode(c.relacl) a
                 WHERE a.grantee IN (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
                   AND a.privilege_type IN ('MAINTAIN','REFERENCES','TRIGGER','TRUNCATE')
               ), '') AS residual
        FROM targets t JOIN pg_class c ON c.oid = to_regclass('public.' || quote_ident(t.name))
      )
      SELECT masks.name, actual_dml, residual,
             pg_get_userbyid(c.relowner) = 'postgres', c.relrowsecurity,
             NOT has_table_privilege('anon', c.oid, 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE'),
             NOT has_table_privilege('authenticated', c.oid, 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE'),
             NOT has_table_privilege('service_role', c.oid, 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE')
      FROM masks JOIN pg_class c ON c.oid = masks.oid
      ORDER BY masks.name;
    `);

    expect(rows.split(/\r?\n/u)).toEqual(
      tableMasks.map(([name, dml]) => `${name}|${dml}||t|t|t|t|t`),
    );
  }, 15_000);

  it("applies postgres/public table defaults without non-DML grants", async () => {
    const rows = await query(`
      BEGIN;
      CREATE TABLE public.phase5e3c_default_probe (id integer);
      SELECT
        NOT has_table_privilege('anon', 'public.phase5e3c_default_probe', 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE'),
        NOT has_table_privilege('authenticated', 'public.phase5e3c_default_probe', 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE'),
        NOT has_table_privilege('service_role', 'public.phase5e3c_default_probe', 'MAINTAIN,REFERENCES,TRIGGER,TRUNCATE');
      ROLLBACK;
      SELECT count(*)
      FROM pg_default_acl d
      CROSS JOIN LATERAL aclexplode(d.defaclacl) a
      WHERE d.defaclrole = 'postgres'::regrole
        AND d.defaclnamespace = 'public'::regnamespace
        AND d.defaclobjtype = 'r'
        AND a.grantee IN ('anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
        AND a.privilege_type IN ('MAINTAIN','REFERENCES','TRIGGER','TRUNCATE');
    `);

    expect(rows.split(/\r?\n/u)).toEqual(["t|t|t", "0"]);
  }, 15_000);

  it("limits the five legacy routines to proven callers", async () => {
    const rows = await query(`
      WITH routines(name, expected_roles, anon_ok, authenticated_ok, service_ok) AS (
        VALUES
          ('current_user_role()', 'authenticated,postgres', false, true, false),
          ('current_user_hospital_id()', 'authenticated,postgres,service_role', false, true, true),
          ('current_user_staff_id()', 'authenticated,postgres', false, true, false),
          ('current_user_subject_id()', 'postgres', false, false, false),
          ('update_updated_at_column()', 'postgres', false, false, false)
      )
      SELECT r.name,
             string_agg(
               CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END,
               ',' ORDER BY CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee) END
             ) = r.expected_roles,
             has_function_privilege('anon', p.oid, 'EXECUTE') = r.anon_ok,
             has_function_privilege('authenticated', p.oid, 'EXECUTE') = r.authenticated_ok,
             has_function_privilege('authenticator', p.oid, 'EXECUTE') = false,
             has_function_privilege('service_role', p.oid, 'EXECUTE') = r.service_ok,
             has_function_privilege('postgres', p.oid, 'EXECUTE')
      FROM routines r
      JOIN pg_proc p ON p.oid = to_regprocedure('public.' || r.name)
      CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
      WHERE a.privilege_type = 'EXECUTE'
      GROUP BY r.name, r.expected_roles, r.anon_ok, r.authenticated_ok, r.service_ok, p.oid
      ORDER BY r.name;
    `);

    expect(rows.split(/\r?\n/u)).toEqual([
      "current_user_hospital_id()|t|t|t|t|t|t",
      "current_user_role()|t|t|t|t|t|t",
      "current_user_staff_id()|t|t|t|t|t|t",
      "current_user_subject_id()|t|t|t|t|t|t",
      "update_updated_at_column()|t|t|t|t|t|t",
    ]);
  }, 15_000);

  it("runs updated-at triggers while direct execution remains denied", async () => {
    const rows = await query(`
      BEGIN;
      CREATE TEMP TABLE phase5e3c_hospital_probe ON COMMIT DROP AS
        SELECT id FROM public.hospitals ORDER BY id LIMIT 1;
      SET LOCAL session_replication_role = replica;
      UPDATE public.hospitals
      SET updated_at = '2000-01-01T00:00:00Z'
      WHERE id = (SELECT id FROM phase5e3c_hospital_probe);
      SET LOCAL session_replication_role = origin;
      UPDATE public.hospitals SET name = name
      WHERE id = (SELECT id FROM phase5e3c_hospital_probe);
      SELECT updated_at > '2001-01-01T00:00:00Z'
      FROM public.hospitals
      WHERE id = (SELECT id FROM phase5e3c_hospital_probe);
      ROLLBACK;
    `);

    expect(rows).toBe("t");
    await expect(
      query(`
      BEGIN;
      SET LOCAL ROLE anon;
      SELECT public.update_updated_at_column();
      ROLLBACK;
    `),
    ).rejects.toMatchObject({
      stderr: expect.stringMatching(/42501: permission denied for function/),
    });
  }, 15_000);
});
