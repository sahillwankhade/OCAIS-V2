import { expect, it } from "vitest";
import { syntheticAuthSql } from "../../../tools/synthetic-platform";

const sql = (statement: string) =>
  syntheticAuthSql(process.env.OCAIS_TEST_SUPABASE_URL ?? "http://127.0.0.1:54321", statement);

it("isolates onboarding evidence and limits commands to the trusted backend", () => {
  expect(
    sql(`select count(*) from pg_class c join pg_namespace n on c.relnamespace=n.oid
    where n.nspname='ocais_private' and c.relname in
    ('branch_cases','branch_revisions','branch_reviews','branch_events','branch_commands','branch_invites')
    and c.relrowsecurity and not has_table_privilege('service_role',c.oid,'SELECT')
    and not has_table_privilege('authenticated',c.oid,'SELECT')
    and not has_table_privilege('anon',c.oid,'SELECT')`),
  ).toBe("6");
  for (const role of ["anon", "authenticated"]) {
    expect(
      sql(
        `select has_function_privilege('${role}', 'public.branch_command(text,jsonb)', 'execute')`,
      ),
    ).toBe("f");
  }
});

it("fences setup and suspended scopes from the operational resolver and station authority", () => {
  for (const signature of [
    "ocais_private.bound_identity()",
    "ocais_private.authorize_station(uuid,text,device_type)",
  ]) {
    expect(
      sql(
        `select position('branch_live' in pg_get_functiondef('${signature}'::regprocedure))>0`,
      ),
    ).toBe("t");
  }
});

it("rejects a missing session even on the trusted command surface", () => {
  expect(
    sql(`select public.branch_command(null,'{"action":"list"}') is null`),
  ).toBe("t");
});

it("rejects incomplete, malformed and unverifiable registration at submission", () => {
  for (const patch of [
    {},
    { name: "Clinic", email: "bad" },
    { license: "yes", proof: "unverified" },
  ]) {
    expect(
      sql(`select ocais_private.branch_complete('${JSON.stringify(patch)}')`),
    ).toBe("f");
  }
});
