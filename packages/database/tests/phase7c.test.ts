import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getServerClient } from "../src";

const api = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const db = getServerClient();
const container = process.env.OCAIS_TEST_PSQL_CONTAINER;
const sql = (statement: string) => {
  if (
    (container && (api !== "http://127.0.0.1:54321" || container !== "supabase_db_OCAIS-V2")) ||
    (!container && !process.env.CI && api !== "http://127.0.0.1:54321")
  )
    throw new Error("Phase 7C SQL tests require the isolated local stack");
  const args = [
    "-XqAtw",
    "-U",
    "postgres",
    "-d",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-c",
    statement,
  ];
  return execFileSync(
    container ? "docker" : "psql",
    container ? ["exec", container, "psql", ...args] : ["-h", "127.0.0.1", "-p", "54322", ...args],
    {
      encoding: "utf8",
      env: { ...process.env, PGPASSWORD: "postgres" },
      timeout: 8000,
    },
  ).trim();
};
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";

type Fixture = {
  id: string;
  hospital: string;
  token: string;
  email: string;
  membership: string;
  grant: string;
  doctor: string | null;
};

const fixtures: Fixture[] = [];
const platformOperators: string[] = [];

async function nativeSession(email: string, password: string) {
  const client = createClient(api, anon, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.signInWithPassword({
    email,
    password,
  });
  expect(error).toBeNull();
  const payload = JSON.parse(
    Buffer.from(data.session!.access_token.split(".")[1], "base64url").toString(
      "utf8",
    ),
  ) as { session_id: string };
  return payload.session_id;
}

async function staffFixture(
  hospital: string,
  role: "admin" | "doctor" | "receptionist",
  slot: string,
): Promise<Fixture> {
  const id = randomUUID();
  const email = `hospital-${id}@staff.ocais.invalid`;
  const password = randomBytes(32).toString("base64url");
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { ocais_reserved: "v1" },
  });
  expect(error).toBeNull();
  const native = await nativeSession(email, password);
  const token = randomBytes(32).toString("hex");
  const platformId = randomUUID();
  const operatorEmail = `admin-${platformId}@staff.ocais.invalid`;
  const operator = await db.auth.admin.createUser({
    email: operatorEmail,
    password: randomBytes(32).toString("base64url"),
    email_confirm: true,
    app_metadata: { ocais_reserved: "v1" },
  });
  expect(operator.error).toBeNull();
  const doctor = role === "doctor" ? randomUUID() : null;
  if (doctor)
    expect(
      (
        await db.from("doctors").insert({
          id: doctor,
          hospital_id: hospital,
          full_name: `Synthetic ${slot}`,
          specialization: "General",
          qualifications: "MBBS",
          cabin_number: "SYN",
        })
      ).error,
    ).toBeNull();
  sql(
    `insert into public.staff_accounts(id,hospital_id,doctor_id,role,auth_user_id,full_name,email,pin_hash)
     values(${quote(id)},${quote(hospital)},${doctor ? quote(doctor) : "null"},${quote(role)},${quote(data.user!.id)},'Synthetic ${slot}',${quote(email)},'synthetic-no-login');`,
  );
  const identityAudit = randomUUID();
  sql(
    `insert into public.audit_logs(id,role,action,entity_type,entity_id)
     values(${quote(identityAudit)},'admin','staff_identity_verified','authentication',${quote(id)});
     insert into public.staff_identities(staff_id,verified_audit_id)
     values(${quote(id)},${quote(identityAudit)});
     insert into public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
     values(gen_random_uuid(),'hospital',${quote(id)},'synthetic',0);`,
  );
  const membership = randomUUID();
  sql(
    `insert into public.platform_operators(id,auth_user_id,password_hash)
     values(${quote(platformId)},${quote(operator.data.user!.id)},'synthetic-no-login')
     on conflict do nothing;
     insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id)
     values(gen_random_uuid(),${quote(hospital)},${quote(platformId)},'superadmin',
       'staff_membership_approved','authentication',${quote(membership)});`,
  );
  const membershipAudit = sql(
    `select id from public.audit_logs where entity_id=${quote(membership)}
      and action='staff_membership_approved' order by created_at desc limit 1;`,
  ).trim();
  sql(
    `insert into public.staff_memberships(id,staff_id,hospital_id,employee_id,approval_audit_id)
     values(${quote(membership)},${quote(id)},${quote(hospital)},${quote(`E-${slot}-${id.slice(0, 6)}`)},${quote(membershipAudit)});`,
  );
  const grant = randomUUID();
  sql(
    `insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id)
     values(${quote(grant)},${quote(hospital)},${quote(platformId)},'superadmin',
       'staff_role_approved','authentication',${quote(grant)});
     insert into public.staff_role_grants(id,membership_id,hospital_id,role,doctor_id,approval_audit_id)
     values(${quote(grant)},${quote(membership)},${quote(hospital)},${quote(role)},${doctor ? quote(doctor) : "null"},${quote(grant)});`,
  );
  const versions = sql(
    `select array_to_string(array[
       (select scope_version from public.staff_identities where staff_id=${quote(id)}),
       (select scope_version from public.staff_memberships where id=${quote(membership)}),
       (select scope_version from public.staff_role_grants where id=${quote(grant)})],',');
     `,
  ).trim();
  sql(
    `insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,
       last_active_at,assurance,portal,created_at)
     select ${quote(token)},'{}'::jsonb,now()+interval '7 hours',${quote(id)},credential_version,
       ${quote(native)},now(),'mfa','hospital',now()-interval '2 minutes'
     from public.staff_accounts where id=${quote(id)};
     insert into ocais_private.staff_context_families(id,token_hash)
       values(${quote(native)},${quote(token)});
     insert into ocais_private.staff_session_contexts(native_id,family_id,grant_id,scope_versions)
       values(${quote(native)},${quote(native)},${quote(grant)},
         string_to_array(${quote(versions)},',')::uuid[]);`,
  );
  const fixture = { id, hospital, token, email, membership, grant, doctor };
  fixtures.push(fixture);
  return fixture;
}

async function platformFixture(person = randomUUID(), delegated = true) {
  const id = randomUUID();
  const email = `admin-${id}@staff.ocais.invalid`;
  const password = randomBytes(32).toString("base64url");
  const created = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { ocais_reserved: "v1" },
  });
  expect(created.error).toBeNull();
  const native = await nativeSession(email, password);
  const token = randomBytes(32).toString("hex");
  const epoch = randomUUID();
  const mapping = randomUUID();
  sql(
    `insert into public.platform_operators(id,auth_user_id,password_hash,epoch)
     values(${quote(id)},${quote(created.data.user!.id)},'synthetic-no-login',${quote(epoch)});
     insert into public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
     values(gen_random_uuid(),'admin',${quote(id)},'synthetic',0);
     insert into ocais_private.verified_operators(id,person_id,operator_id,ready_at)
     values(${quote(mapping)},${quote(person)},${quote(id)},now());
     insert into ocais_private.privileged_delegations(operator_mapping,capability)
     select ${quote(mapping)},'staff_review' where ${delegated};
     insert into public.app_sessions(token_hash,identity,expires_at,operator_epoch,auth_session_id,
       last_active_at,assurance,portal,created_at)
     values(${quote(token)},'{}'::jsonb,now()+interval '7 hours',${quote(epoch)},${quote(native)},
       now(),'mfa','admin',now());`,
  );
  platformOperators.push(id);
  return { id, person, token, mapping };
}

async function command(
  actor: Pick<Fixture, "token">,
  action: string,
  input: Record<string, unknown> = {},
) {
  const { data, error } = await db.rpc("phase7c_command", {
    p_actor: actor.token,
    p_input: {
      action,
      request: randomUUID(),
      ...input,
    },
  });
  expect(error).toBeNull();
  return data as Record<string, unknown> | null;
}

const branchA = randomUUID();
const branchB = randomUUID();
let adminA: Fixture;
let reviewerA: Fixture;
let adminB: Fixture;
let doctorA: Fixture;
let receptionA: Fixture;
let doctorPerson: string;
let doctorEmail: string;

const scheduleCommand = async (
  actor: Fixture,
  action: string,
  input: Record<string, unknown> = {},
) => {
  const { data, error } = await db.rpc("phase7c_schedule_command", {
    p_actor: actor.token,
    p_input: { action, request: randomUUID(), ...input },
  });
  expect(error).toBeNull();
  return data as Record<string, unknown> | null;
};

const attendanceCommand = async (
  actor: Fixture,
  action: string,
  input: Record<string, unknown> = {},
) => {
  const { data, error } = await db.rpc("phase7c_attendance_command", {
    p_actor: actor.token,
    p_input: { action, request: randomUUID(), ...input },
  });
  expect(error).toBeNull();
  return data as Record<string, unknown> | null;
};

const localDate = (offset = 0) =>
  sql(
    `select ((clock_timestamp() at time zone 'Asia/Kolkata')::date + ${offset})::text`,
  );

beforeAll(async () => {
  for (const id of [branchA, branchB])
    expect(
      (
        await db.from("hospitals").insert({
          id,
          name: `Synthetic Phase 7C ${id.slice(0, 6)}`,
          address: "Synthetic",
          city: "Pune",
          state: "MH",
          pincode: "411001",
          phone: "9000000000",
          email: `${id}@example.test`,
          opening_time: "00:00",
          closing_time: "23:59",
          timezone: "Asia/Kolkata",
        })
      ).error,
    ).toBeNull();
  adminA = await staffFixture(branchA, "admin", "admin-a");
  reviewerA = await staffFixture(branchA, "admin", "reviewer-a");
  adminB = await staffFixture(branchB, "admin", "admin-b");
  doctorA = await staffFixture(branchA, "doctor", "doctor-a");
  receptionA = await staffFixture(branchA, "receptionist", "reception-a");
  doctorPerson = randomUUID();
  doctorEmail = `phase7c-doctor-${doctorPerson}@example.test`;
  sql(
    `insert into ocais_private.branch_people(person,email,full_name,verification_ref)
     values(${quote(doctorPerson)},${quote(doctorEmail)},'Synthetic Doctor',
       gen_random_uuid());`,
  );
}, 60_000);

afterAll(async () => {
  for (const fixture of fixtures)
    sql(
      `update public.staff_accounts set disabled_at=now() where id=${quote(fixture.id)};
       delete from public.app_sessions where token_hash=${quote(fixture.token)};`,
    );
  for (const operator of platformOperators)
    sql(
      `update ocais_private.privileged_delegations set revoked_at=now()
       where revoked_at is null and operator_mapping in
         (select id from ocais_private.verified_operators where operator_id=${quote(operator)});
       delete from public.app_sessions where operator_epoch=
         (select epoch::text from public.platform_operators where id=${quote(operator)});
       delete from auth.sessions where user_id=
         (select auth_user_id from public.platform_operators where id=${quote(operator)});`,
    );
});

describe("Phase 7C authoritative staffing", () => {
  it("keeps all new authority private and service-command-only", () => {
    expect(
      sql(`select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='ocais_private' and c.relname in
          ('staff_departments','staff_profiles','staff_employment_history',
           'staff_grant_requests','staff_invites','staff_professional_verifications',
           'staff_commands','staff_events')
        and c.relrowsecurity
        and not has_table_privilege('authenticated',c.oid,'SELECT')
        and not has_table_privilege('service_role',c.oid,'SELECT')`),
    ).toBe("8");
    expect(
      sql(`select has_function_privilege('authenticated',
        'public.phase7c_command(text,jsonb)','execute')`),
    ).toBe("f");
    expect(
      sql(`select has_function_privilege('service_role',
        'public.phase7c_command(text,jsonb)','execute')`),
    ).toBe("t");
  });

  it("persists departments, rejects duplicate names and deactivates without deletion", async () => {
    const created = await command(adminA, "department_upsert", {
      version: 0,
      name: " General Medicine ",
    });
    expect(created).toMatchObject({ outcome: "saved", name: "General Medicine" });
    const department = String(created!.id);
    expect(
      await command(adminA, "department_upsert", {
        version: 0,
        name: "general medicine",
      }),
    ).toBeNull();
    const updated = await command(adminA, "department_upsert", {
      id: department,
      version: 1,
      name: "Internal Medicine",
    });
    expect(updated).toMatchObject({ version: 2, name: "Internal Medicine" });
    expect(
      await command(adminA, "department_deactivate", {
        id: department,
        version: 2,
      }),
    ).toMatchObject({ outcome: "deactivated", version: 3 });
    expect(
      sql(`select active||'|'||version from ocais_private.staff_departments
        where id=${quote(department)}`),
    ).toBe("false|3");
  });

  it("returns a stored result for a matching retry and rejects payload reuse", async () => {
    const request = randomUUID();
    const first = await db.rpc("phase7c_command", {
      p_actor: adminA.token,
      p_input: {
        action: "department_upsert",
        request,
        version: 0,
        name: "Diagnostics",
      },
    });
    expect(first.error).toBeNull();
    const retry = await db.rpc("phase7c_command", {
      p_actor: adminA.token,
      p_input: {
        action: "department_upsert",
        request,
        version: 0,
        name: "Diagnostics",
      },
    });
    expect(retry.data).toEqual(first.data);
    const conflict = await db.rpc("phase7c_command", {
      p_actor: adminA.token,
      p_input: {
        action: "department_upsert",
        request,
        version: 0,
        name: "Different",
      },
    });
    expect(conflict.data).toBeNull();
  });

  it("denies cross-hospital and unauthenticated commands", async () => {
    expect(
      await command(adminB, "department_upsert", {
        version: 0,
        hospitalId: branchA,
        name: "Foreign department",
      }),
    ).toBeNull();
    const denied = await db.rpc("phase7c_command", {
      p_actor: null,
      p_input: { action: "list", request: randomUUID() },
    });
    expect(denied.data).toBeNull();
  });

  it("requires an independent reviewer for role proposals", async () => {
    expect(
      await command(adminA, "department_upsert", {
        version: 0,
        name: "Doctor Department",
      }),
    ).toMatchObject({ outcome: "saved" });
    const request = randomUUID();
    const proposal = await command(adminA, "staff_register", {
      request,
      email: doctorEmail,
      role: "doctor",
      employment: {
        employeeId: "D-001",
        designation: "Consultant",
        engagementType: "consultant",
        joiningDate: "2026-01-01",
        authorizedConfirmation: true,
        department: "Doctor Department",
        professionalTitle: "Dr",
        primarySpecialty: "General Medicine",
        qualifications: "MBBS",
        registrationNumber: "SYN-REG-001",
        registrationAuthority: "Synthetic Council",
      },
    });
    expect(proposal).toMatchObject({ outcome: "proposed", role: "doctor" });
    expect(
      await command(adminA, "grant_decide", {
        id: proposal!.id,
        version: 1,
        decision: "approve",
        reason: "Synthetic verification",
      }),
    ).toBeNull();
    expect(
      sql(`select state from ocais_private.staff_grant_requests where id=${quote(String(proposal!.id))}`),
    ).toBe("proposed");
  });

  it("versions policy persistently and allows only one concurrent update", async () => {
    const first = await scheduleCommand(adminA, "policy_set", {
      version: 0,
      maxVisits: 30,
      cutoffMinutes: 0,
      walkinPercent: 30,
      openingLeadMinutes: 0,
      durationMinutes: 5,
    });
    expect(first).toMatchObject({ outcome: "saved", revision: 1 });
    const read = await command(adminA, "list");
    expect(
      (read!.policies as Array<Record<string, unknown>>).some(
        (policy) => policy.revision === 1 && policy.max_visits === 30,
      ),
    ).toBe(true);
    const race = await Promise.all([
      scheduleCommand(adminA, "policy_set", {
        version: 1,
        maxVisits: 24,
        cutoffMinutes: 0,
        walkinPercent: 30,
        openingLeadMinutes: 0,
      }),
      scheduleCommand(adminA, "policy_set", {
        version: 1,
        maxVisits: 20,
        cutoffMinutes: 0,
        walkinPercent: 30,
        openingLeadMinutes: 0,
      }),
    ]);
    expect(race.filter(Boolean)).toHaveLength(1);
    expect(
      sql(`select max(revision) from ocais_private.staff_policy_versions
        where hospital_id=${quote(branchA)} and assignment_id is null`),
    ).toBe("2");
    expect(
      sql(`select max_visits from ocais_private.staff_policy_versions
        where hospital_id=${quote(branchA)} and assignment_id is null and superseded_at is null`),
    ).not.toBe("30");
  });

  it("supports multiple role schedules while denying cross-hospital overlap without leaking it", async () => {
    const doctorAssignment = await scheduleCommand(adminA, "assignment_create", {
      grantId: doctorA.grant,
      title: "Consultation duty",
    });
    expect(doctorAssignment).toMatchObject({ outcome: "created" });
    const receptionAssignment = await scheduleCommand(
      adminA,
      "assignment_create",
      {
        grantId: receptionA.grant,
        title: "Reception duty",
      },
    );
    expect(receptionAssignment).toMatchObject({ outcome: "created" });
    const day = localDate();
    expect(
      await scheduleCommand(adminA, "period_add", {
        assignmentId: doctorAssignment!.id,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        startsAt: "00:00",
        endsAt: "01:00",
        effectiveFrom: day,
        cabinReference: "C-7",
        breaks: [{ startsAt: "00:10", endsAt: "00:20" }],
      }),
    ).toMatchObject({ outcome: "created" });
    expect(
      await scheduleCommand(adminA, "period_add", {
        assignmentId: receptionAssignment!.id,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        startsAt: "08:00",
        endsAt: "12:00",
        effectiveFrom: day,
      }),
    ).toMatchObject({ outcome: "created" });

    const crossMembership = randomUUID();
    const crossDoctor = randomUUID();
    const crossGrant = randomUUID();
    const membershipAudit = randomUUID();
    const grantAudit = randomUUID();
    sql(
      `insert into public.doctors(id,hospital_id,full_name,specialization,qualifications,cabin_number)
       values(${quote(crossDoctor)},${quote(branchB)},'Synthetic cross doctor','General','MBBS','SYN');
       insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id)
       values(${quote(membershipAudit)},${quote(branchB)},${quote(adminB.id)},'admin',
         'staff_membership_approved','authentication',${quote(crossMembership)});
       insert into public.staff_memberships(id,hospital_id,staff_id,employee_id,approval_audit_id)
       values(${quote(crossMembership)},${quote(branchB)},${quote(doctorA.id)},'CROSS-7C',${quote(membershipAudit)});
       insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id)
       values(${quote(grantAudit)},${quote(branchB)},${quote(adminB.id)},'admin',
         'staff_role_approved','authentication',${quote(crossGrant)});
       insert into public.staff_role_grants(id,membership_id,hospital_id,role,doctor_id,approval_audit_id)
       values(${quote(crossGrant)},${quote(crossMembership)},${quote(branchB)},'doctor',
         ${quote(crossDoctor)},${quote(grantAudit)});`,
    );
    const crossAssignment = await scheduleCommand(
      adminB,
      "assignment_create",
      {
        grantId: crossGrant,
        title: "Foreign duty",
      },
    );
    expect(crossAssignment).toMatchObject({ outcome: "created" });
    expect(
      await scheduleCommand(adminB, "period_add", {
        assignmentId: crossAssignment!.id,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        startsAt: "00:30",
        endsAt: "01:30",
        effectiveFrom: day,
      }),
    ).toBeNull();
    expect(
      await scheduleCommand(adminB, "period_add", {
        assignmentId: crossAssignment!.id,
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        startsAt: "01:00",
        endsAt: "01:30",
        effectiveFrom: day,
      }),
    ).toMatchObject({ outcome: "created" });
    const doctorAssignmentId = String(doctorAssignment!.id);
    const receptionAssignmentId = String(receptionAssignment!.id);
    expect(
      sql(`select count(*) from ocais_private.staff_schedule_periods
        where hospital_id=${quote(branchA)} and assignment_id=${quote(doctorAssignmentId)}`),
    ).toBe("1");
    expect(
      sql(`select count(*) from ocais_private.staff_schedule_periods
        where hospital_id=${quote(branchA)} and assignment_id=${quote(receptionAssignmentId)}`),
    ).toBe("1");
  });

  it("treats exact closing boundaries as closed", () => {
    expect(
      sql(`select ocais_private.phase7c_before_boundary(
        '2026-12-17 10:00:00+00','2026-12-17 10:00:00+00')`),
    ).toBe("f");
    expect(
      sql(`select ocais_private.phase7c_before_boundary(
        '2026-12-17 09:59:59.999999+00','2026-12-17 10:00:00+00')`),
    ).toBe("t");
  });

  it("requires physical evidence, independent leave decisions and audited corrections", async () => {
    const day = localDate();
    const tomorrow = localDate(1);
    const doctorAssignment = sql(
      `select id from ocais_private.staff_assignments where hospital_id=${quote(branchA)}
        and grant_id=${quote(doctorA.grant)}`,
    ).trim();
    expect(
      await command(adminA, "professional_verify", {
        doctorId: doctorA.doctor,
        state: "verified",
        evidence: "a".repeat(64),
        reason: "Synthetic independent verification",
        professional: {
          professionalTitle: "Dr",
          primarySpecialty: "General Medicine",
          qualifications: "MBBS",
          registrationNumber: "SYN-REG-7C",
          registrationAuthority: "Synthetic Council",
          experienceYears: 8,
          languages: ["English", "Hindi"],
        },
      }),
    ).toMatchObject({ outcome: "verified" });
    expect(
      await attendanceCommand(doctorA, "attendance_verify", {
        staffId: doctorA.id,
        assignmentId: doctorAssignment,
        workDate: day,
        source: "physical_scan",
        evidence: "b".repeat(64),
      }),
    ).toBeNull();
    const attendance = await attendanceCommand(
      adminA,
      "attendance_verify",
      {
        staffId: doctorA.id,
        assignmentId: doctorAssignment,
        workDate: day,
        source: "physical_scan",
        evidence: "b".repeat(64),
      },
    );
    expect(attendance).toMatchObject({ outcome: "present", workDate: day });
    expect(
      await attendanceCommand(adminA, "attendance_correct", {
        id: attendance!.id,
        status: "absent",
        evidence: "c".repeat(64),
        reason: "Verifier cannot review own record",
      }),
    ).toBeNull();
    expect(
      await attendanceCommand(reviewerA, "attendance_correct", {
        id: attendance!.id,
        status: "present",
        evidence: "d".repeat(64),
        reason: "Independent synthetic verification",
      }),
    ).toMatchObject({ outcome: "corrected" });
    expect(
      sql(`select count(*) from ocais_private.staff_attendance_records
        where staff_id=${quote(doctorA.id)} and work_date=${quote(day)}`),
    ).toBe("2");

    const leave = await attendanceCommand(doctorA, "leave_request", {
      startsOn: tomorrow,
      endsOn: tomorrow,
      reason: "Synthetic future clinic leave",
    });
    expect(leave).toMatchObject({ outcome: "pending", version: 1 });
    expect(
      await attendanceCommand(doctorA, "leave_decide", {
        id: leave!.id,
        version: 1,
        decision: "approve",
        reason: "Self approval must fail",
      }),
    ).toBeNull();
    expect(
      await attendanceCommand(reviewerA, "leave_decide", {
        id: leave!.id,
        version: 1,
        decision: "approve",
        reason: "Independent approval",
      }),
    ).toMatchObject({ outcome: "approved", version: 2 });
    const availability = await db.rpc("phase7c_availability", {
      p_actor: adminA.token,
      p_input: { assignmentId: doctorAssignment, date: tomorrow },
    });
    expect(availability.error).toBeNull();
    expect(availability.data).toMatchObject({
      allowed: { booking: false, entry: false },
    });
    expect((availability.data as { reasons: string[] }).reasons).toContain(
      "approved_leave",
    );
  });

  it("rejects revoked grants on an old session", async () => {
    const revoked = await command(adminA, "grant_revoke", {
      grantId: doctorA.grant,
      reason: "Synthetic revocation",
    });
    expect(revoked).toMatchObject({ outcome: "revoked" });
    expect(
      await attendanceCommand(doctorA, "leave_request", {
        startsOn: localDate(2),
        endsOn: localDate(2),
        reason: "Stale session must fail",
      }),
    ).toBeNull();
  });

  it("requires independent platform review for a branch-specific Administrator removal", async () => {
    const maker = await platformFixture();
    const alias = await platformFixture(maker.person);
    const checker = await platformFixture();
    const unassigned = await platformFixture(undefined, false);
    const options = {
      hospitalId: branchA,
      targetStaffId: reviewerA.id,
      grantId: reviewerA.grant,
      operation: "admin_remove",
      reason: "Independent removal review",
      request: randomUUID(),
    };
    expect(await command(adminA, "grant_revoke", options)).toBeNull();
    expect(await command(maker, "grant_revoke", options)).toBeNull();
    expect(await command(adminA, "protected_propose", options)).toBeNull();
    expect(await command(unassigned, "protected_propose", options)).toBeNull();
    expect(await command(maker, "protected_propose", { ...options, hospitalId: branchB })).toBeNull();
    expect(await command(maker, "protected_propose", { ...options, targetStaffId: adminA.id })).toBeNull();

    const proposal = await command(maker, "protected_propose", options);
    expect(proposal).toMatchObject({ outcome: "proposed", version: 1 });
    expect(await command(maker, "protected_propose", options)).toEqual(proposal);
    expect(await command(maker, "protected_propose", { ...options, reason: "Changed" })).toBeNull();
    expect(await command(maker, "protected_propose", { ...options, request: randomUUID() })).toBeNull();
    expect((await db.from("staff_role_grants").update({ revoked_at: new Date().toISOString() })
      .eq("id", reviewerA.grant)).error?.code).toBe("42501");

    const review = {
      hospitalId: branchA, id: proposal!.id, version: 1,
      decision: "approve", reason: "Independent platform approval",
    };
    expect(await command(checker, "protected_list", { hospitalId: branchA }))
      .toEqual(expect.arrayContaining([expect.objectContaining({ id: proposal!.id, canReview: true })]));
    expect(await command(alias, "protected_decide", review)).toBeNull();
    expect(await command(maker, "protected_decide", review)).toBeNull();
    expect(await command(unassigned, "protected_decide", review)).toBeNull();
    expect(await command(checker, "protected_decide", { ...review, version: null })).toBeNull();
    expect(await command(checker, "protected_decide", { ...review, hospitalId: branchB })).toBeNull();
    expect(await command(reviewerA, "list")).toMatchObject({ actor: { role: "admin" } });
    const result = await command(checker, "protected_decide", review);
    expect(result).toMatchObject({ outcome: "applied", action: "admin_remove", version: 2 });
    expect(await command(reviewerA, "list")).toBeNull();
    expect(await command(adminA, "list")).toMatchObject({ actor: { role: "admin" } });
    expect(sql(`select count(*) from public.staff_role_grants g join public.audit_logs a on a.id=g.revocation_audit_id
      where g.id=${quote(reviewerA.grant)} and a.user_id=${quote(checker.id)}
      and a.metadata->>'protectedRequestId'=${quote(String(proposal!.id))}`)).toBe("1");
  }, 30_000);

  it("commits one decision and audit on concurrent shared suspension retries", async () => {
    const target = await staffFixture(branchA, "receptionist", "suspend");
    const maker = await platformFixture();
    const checker = await platformFixture();
    const alternate = await platformFixture();
    const operation = {
      hospitalId: branchA, targetStaffId: target.id, operation: "shared_suspend",
      reason: "Suspend shared identity",
    };
    const proposal = await command(maker, "protected_propose", operation);
    expect(proposal).toMatchObject({ outcome: "proposed" });
    expect((await db.from("staff_identities").update({ revoked_at: new Date().toISOString() })
      .eq("staff_id", target.id)).error?.code).toBe("42501");
    expect((await db.rpc("deactivate_staff", { p_staff_id: target.id })).error?.code).toBe("42501");

    const review = {
      hospitalId: branchA, id: proposal!.id, version: 1, request: randomUUID(),
      decision: "approve", reason: "Confirm shared suspension",
    };
    const [first, retry, conflict] = await Promise.all([
      command(checker, "protected_decide", review),
      command(checker, "protected_decide", review),
      command(alternate, "protected_decide", { ...review, request: randomUUID() }),
    ]);
    expect(retry).toEqual(first);
    expect([first, conflict].filter(Boolean)).toEqual([
      expect.objectContaining({ outcome: "applied", action: "shared_suspend", version: 2 }),
    ]);
    expect(await command(target, "list")).toBeNull();
    expect(sql(`select count(*) from auth.sessions n join public.staff_accounts a on a.auth_user_id=n.user_id
      where a.id=${quote(target.id)}`)).toBe("0");
    expect(sql(`select count(*) from ocais_private.staff_events where kind='ProtectedStaffDecided'
      and payload->>'id'=${quote(String(proposal!.id))}`)).toBe("1");
  }, 30_000);

  it("fences the old PIN and sessions and rejects competing stale scope changes", async () => {
    const target = await staffFixture(branchA, "receptionist", "reset");
    const maker = await platformFixture();
    const checker = await platformFixture();
    const options = { hospitalId: branchA, targetStaffId: target.id, reason: "Credential incident" };
    const reset = await command(maker, "protected_propose", { ...options, operation: "credential_reset" });
    const suspend = await command(maker, "protected_propose", { ...options, operation: "shared_suspend" });
    expect(reset).toMatchObject({ outcome: "proposed" });
    expect(suspend).toMatchObject({ outcome: "proposed" });
    const review = { hospitalId: branchA, version: 1, decision: "approve", reason: "Confirm incident" };
    expect(await command(checker, "protected_decide", { ...review, id: reset!.id }))
      .toMatchObject({ outcome: "applied", action: "credential_reset" });
    expect(await command(checker, "protected_decide", { ...review, id: suspend!.id })).toBeNull();
    expect(await command(target, "list")).toBeNull();
    expect(sql(`select pin_hash='reset_required_phase_7c' and disabled_at is not null
      from public.staff_accounts where id=${quote(target.id)}`)).toBe("t");
    expect(sql(`select count(*) from public.staff_role_grants where id=${quote(target.grant)} and revoked_at is null`))
      .toBe("1");
  }, 30_000);

  it("denies revoked proposers and durably records independent rejection", async () => {
    const target = await staffFixture(branchA, "receptionist", "reject");
    const retired = await platformFixture();
    const maker = await platformFixture();
    const checker = await platformFixture();
    const operation = {
      hospitalId: branchA, targetStaffId: target.id, operation: "shared_suspend",
      reason: "Request review",
    };
    const prior = await command(retired, "protected_propose", operation);
    expect(prior).toMatchObject({ outcome: "proposed" });
    sql(`update ocais_private.privileged_delegations set revoked_at=now()
      where operator_mapping=${quote(retired.mapping)}`);
    const review = { hospitalId: branchA, version: 1, decision: "reject", reason: "Needs stronger evidence" };
    expect(await command(checker, "protected_decide", { ...review, id: prior!.id })).toBeNull();
    const proposal = await command(maker, "protected_propose", operation);
    expect(proposal).toMatchObject({ outcome: "proposed" });
    expect(await command(checker, "protected_decide", { ...review, id: proposal!.id }))
      .toMatchObject({ outcome: "rejected", version: 2 });
    expect(await command(checker, "protected_decide", { ...review, id: proposal!.id, decision: "approve" }))
      .toBeNull();
    expect(await command(target, "list")).toMatchObject({ actor: { role: "receptionist" } });
    expect(sql(`select decision_reason from ocais_private.staff_protected_requests
      where id=${quote(String(proposal!.id))}`)).toBe(review.reason);
  }, 30_000);
});
