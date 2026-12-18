import { execFileSync } from "node:child_process";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, expect, it } from "vitest";
import { fixtureLiteral as q, syntheticAuthSql } from "../../../tools/synthetic-platform";

const api = "http://127.0.0.1:54321";
const sql = (value: string) => syntheticAuthSql(api, value);
const keys: { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string } = JSON.parse(execFileSync(
  "supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
));
if (keys.API_URL !== api) throw new Error("Booking tests require the isolated local stack");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(api, keys.SERVICE_ROLE_KEY, options);
const fixture = randomBytes(32).toString("hex");

type Actor = { id: string; token: string; subject: string };
type Result = { state: string; id: string; token?: number; appointmentId?: string };
type Clinic = { hospitalId: string; doctorId: string; assignment: string; day: string; staff: Actor; doctorStaff: string };
let owner: Actor;
let other: Actor;
let beneficiary: Actor;

async function principal(id: string, staff = false) {
  const email = staff ? "hospital-" + id + "@staff.ocais.invalid" : id + "@example.test";
  const password = randomBytes(32).toString("hex");
  const created = await db.auth.admin.createUser({
    email, password, email_confirm: true, ...(staff && { app_metadata: { ocais_reserved: "v1" } }),
  });
  expect(created.error).toBeNull();
  const login = await createClient(api, keys.ANON_KEY, options).auth.signInWithPassword({ email, password });
  expect(login.error).toBeNull();
  const { session_id: native } = JSON.parse(Buffer.from(
    login.data.session!.access_token.split(".")[1], "base64url").toString()) as { session_id: string };
  return { subject: created.data.user!.id, native };
}

async function patient(): Promise<Actor> {
  const id = randomUUID();
  const token = randomBytes(32).toString("hex");
  const { subject, native } = await principal(id);
  const phone = "+1555" + randomInt(2_000_000, 9_999_999);
  sql(`update auth.users set email=null,phone=${q(phone.slice(1))},phone_confirmed_at=now() where id=${q(subject)};
    insert into public.patients(id,user_id,phone,prn,full_name,age)
      values(${q(id)},${q(subject)},${q(phone)},${q(id)},'Synthetic booking patient',30);
    insert into ocais_private.patient_profiles(patient_id,gender_response,privacy_version)
      values(${q(id)},'OTHER','patient-7d-v1');
    insert into public.app_sessions(token_hash,identity,expires_at,auth_session_id,portal,assurance)
      values(${q(token)},'{}',now()+interval '1 hour',${q(native)},'patient','otp')`);
  return { id, token, subject };
}

async function clinic({ cap = 30, oldToken = 0, spent = 0, walkin = 0, collision = false } = {}): Promise<Clinic> {
  const hospitalId = randomUUID(), doctorId = randomUUID(), assignment = randomUUID(), doctorStaff = randomUUID();
  const membership = randomUUID(), grant = randomUUID(), identityAudit = randomUUID(), memberAudit = randomUUID(), grantAudit = randomUUID();
  const [{ subject: doctorSubject }, receptionist] = await Promise.all([
    principal(doctorStaff, true),
    (async () => {
      const id = randomUUID();
      return { id, token: randomBytes(32).toString("hex"), ...await principal(id, true) };
    })(),
  ]);
  const offset = 12 - new Date().getUTCHours();
  const zone = "Etc/GMT" + (offset ? (offset > 0 ? "-" : "+") + Math.abs(offset) : "");
  const day = sql(`select (now() at time zone ${q(zone)})::date`);
  sql(`
    insert into public.hospitals(id,name,address,city,state,pincode,phone,email,timezone,opening_time,closing_time)
      values(${q(hospitalId)},'Synthetic clinic','Fixture','Pune','MH','411001','fixture','fixture@example.test',${q(zone)},'00:00','23:59');
    insert into public.doctors(id,hospital_id,full_name,specialization,qualifications,cabin_number)
      values(${q(doctorId)},${q(hospitalId)},'Synthetic physician','Medicine','Fixture','1');
    insert into public.staff_accounts(id,auth_user_id,hospital_id,doctor_id,role,full_name,pin_hash)
      values(${q(doctorStaff)},${q(doctorSubject)},${q(hospitalId)},${q(doctorId)},'doctor','Synthetic physician','fixture'),
        (${q(receptionist.id)},${q(receptionist.subject)},${q(hospitalId)},null,'receptionist','Synthetic desk','fixture');
    insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id) values
      (${q(identityAudit)},${q(hospitalId)},${q(doctorStaff)},'admin','staff_identity_verified','authentication',${q(doctorStaff)}),
      (${q(memberAudit)},${q(hospitalId)},${q(doctorStaff)},'admin','staff_membership_approved','authentication',${q(membership)}),
      (${q(grantAudit)},${q(hospitalId)},${q(doctorStaff)},'admin','staff_role_approved','authentication',${q(grant)});
    insert into public.staff_identities(staff_id,verified_audit_id) values(${q(doctorStaff)},${q(identityAudit)});
    insert into public.staff_memberships(id,staff_id,hospital_id,employee_id,approval_audit_id)
      values(${q(membership)},${q(doctorStaff)},${q(hospitalId)},'E-1',${q(memberAudit)});
    insert into public.staff_role_grants(id,membership_id,hospital_id,role,doctor_id,approval_audit_id)
      values(${q(grant)},${q(membership)},${q(hospitalId)},'doctor',${q(doctorId)},${q(grantAudit)});
    insert into ocais_private.staff_assignments(id,hospital_id,membership_id,grant_id,role,title,created_by)
      values(${q(assignment)},${q(hospitalId)},${q(membership)},${q(grant)},'doctor','Fixture duty','fixture');
    insert into ocais_private.staff_professional_verifications(doctor_id,hospital_id,staff_id,version,state,professional,maker_text)
      values(${q(doctorId)},${q(hospitalId)},${q(doctorStaff)},1,'verified',
        '{"primarySpecialty":"Medicine","experienceYears":6,"languages":["English"],"professionalTitle":"Dr"}','fixture');
    insert into ocais_private.staff_policy_versions(hospital_id,revision,max_visits,created_by)
      values(${q(hospitalId)},1,${cap},'fixture');
    insert into ocais_private.staff_schedule_periods(hospital_id,assignment_id,weekdays,starts_at,ends_at,effective_from,created_by)
      values(${q(hospitalId)},${q(assignment)},array[1,2,3,4,5,6,7]::smallint[],'10:00','23:59',${q(day)},'fixture');
    insert into ocais_private.staff_attendance_records(hospital_id,membership_id,staff_id,assignment_id,work_date,status,source,evidence_hash,verifier_text,verified_by_staff_id,request_id)
      values(${q(hospitalId)},${q(membership)},${q(doctorStaff)},${q(assignment)},${q(day)},'present','in_person_review',repeat('a',64),'fixture',${q(receptionist.id)},gen_random_uuid());
    insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,assurance,portal)
      select ${q(receptionist.token)},'{}',now()+interval '1 hour',a.id,a.credential_version,${q(receptionist.native)},'mfa','hospital'
      from public.staff_accounts a where a.id=${q(receptionist.id)};
    insert into public.appointments(hospital_id,doctor_id,patient_id,token_number,slot_date,slot_start_time,slot_end_time,state,is_walk_in,deleted_at)
      select ${q(hospitalId)},${q(doctorId)},${q(beneficiary.id)},n,${q(day)},'08:00','08:15','COMPLETED',
        n>${spent},null from generate_series(1,${spent + walkin}) n;
    insert into public.appointments(hospital_id,doctor_id,patient_id,token_number,slot_date,slot_start_time,slot_end_time,state,deleted_at)
      select ${q(hospitalId)},${q(doctorId)},${q(beneficiary.id)},${oldToken},${q(day)},'08:00','08:15','CANCELLED',now()
      from generate_series(1,${oldToken ? (collision ? 2 : 1) : 0});
    insert into ocais_private.branch_cases(id,status,stage,revision,approved_revision) values(${q(hospitalId)},'verified','active',1,1);
    insert into ocais_private.branch_revisions(branch,revision,profile,author)
      values(${q(hospitalId)},1,'{"name":"Synthetic clinic","address":"Fixture","city":"Pune","state":"MH","pin":"411001"}',gen_random_uuid());
  `);
  return { hospitalId, doctorId, assignment, day, staff: receptionist, doctorStaff };
}

async function call(actor: Actor, action: string, attrs: object = {}) {
  const result = await db.rpc("phase7e_booking", { p_actor: actor.token, p_input: { action, request: randomUUID(), ...attrs } });
  expect(result.error).toBeNull();
  return result.data as Result | null;
}
const selection = (c: Clinic) => ({ hospitalId: c.hospitalId, doctorId: c.doctorId });
const reserve = (actor: Actor, c: Clinic, attrs: object = {}) => call(actor, "reserve", { ...selection(c), ...attrs });
async function evidence(actor: Actor, id: string, key = fixture) {
  const result = await db.rpc("phase7e_synthetic_checkout", { p_actor: actor.token, p_reservation: id, p_fixture_key: key });
  expect(result.error).toBeNull();
  return result.data as boolean;
}

beforeAll(async () => {
  [owner, other, beneficiary] = await Promise.all([patient(), patient(), patient()]);
  sql(`insert into ocais_private.booking_synthetic_keys values(extensions.digest(${q(fixture)},'sha256'),now()+interval '20 minutes')`);
}, 40000);

it("rejects absent sessions and denies browser-role execution", () => {
  expect(sql("select public.phase7e_booking(null, '{\"action\":\"read\"}') is null")).toBe("t");
  expect(sql("select not has_function_privilege('authenticated','public.phase7e_booking(text,jsonb)','EXECUTE')")).toBe("t");
});

it("serializes two patients competing for the last general place while protecting the walk-in pool", async () => {
  const c = await clinic({ spent: 20 });
  expect(sql(`select ocais_private.phase7d_availability(${q(c.assignment)},null)#>>'{remaining,protectedPool}'`)).toBe("9");
  const [first, second, walkin] = await Promise.all([
    reserve(owner,c), reserve(other,c),
    call(c.staff,"walkin_reserve", { ...selection(c), beneficiaryId: beneficiary.id, physicallyPresent: true }),
  ]);
  expect([first?.state, second?.state].sort()).toEqual(["full","reserved"]);
  expect(walkin).toMatchObject({ state: "reserved" });
  expect(await call(c.staff,"walkin_confirm",{ id: walkin!.id, physicallyPresent: true })).toMatchObject({ state: "confirmed", token: 21 });
  expect(sql(`select (ocais_private.phase7d_availability(${q(c.assignment)},null)->'remaining'->>'general')::int`)).toBe("0");
}, 30000);

it("prevents forged evidence, allocates 025 once, and never reuses a cancelled token", async () => {
  const c = await clinic({ oldToken: 24 });
  const reserved = await reserve(owner,c);
  expect(reserved).toMatchObject({ state: "reserved" });
  expect(await call(other,"confirm",{ id: reserved!.id, fixtureKey: fixture })).toBeNull();
  expect(await evidence(owner,reserved!.id,randomBytes(32).toString("hex"))).toBe(false);
  expect(await call(owner,"confirm",{ id: reserved!.id, fixtureKey: fixture, paymentId: "client-success" })).toMatchObject({ state: "payment_pending" });
  expect(await evidence(owner,reserved!.id)).toBe(true);
  expect(await call(owner,"confirm",{ id: reserved!.id })).toMatchObject({ state: "payment_pending" });
  const retry = { id: reserved!.id, request: randomUUID(), fixtureKey: fixture };
  const [first, second] = await Promise.all([call(owner,"confirm",retry),call(owner,"confirm",retry)]);
  expect(first).toMatchObject({ state: "confirmed", token: 25 });
  expect(second).toEqual(first);
  const payment = await db.from("payments").insert({ appointment_id:first!.appointmentId, patient_id:owner.id, amount:2000 });
  expect(payment.error?.code).toBe("42501");
  expect(await call(owner,"cancel",{id: reserved!.id, acknowledged: true})).toMatchObject({ state: "cancelled", token: 25 });
  sql(`update ocais_private.staff_schedule_periods set active=false where assignment_id=${q(c.assignment)};
    insert into ocais_private.staff_schedule_periods(hospital_id,assignment_id,weekdays,starts_at,ends_at,effective_from,created_by)
      values(${q(c.hospitalId)},${q(c.assignment)},array[1,2,3,4,5,6,7]::smallint[],'13:00','23:59',${q(c.day)},'fixture-shift-two')`);
  const replacement = await reserve(other,c);
  expect(await evidence(other,replacement!.id)).toBe(true);
  expect(await call(other,"confirm",{id:replacement!.id, fixtureKey: fixture})).toMatchObject({ state: "confirmed", token: 26 });
}, 30000);

it("quarantines historical collisions without changing either token", async () => {
  const c = await clinic({ oldToken: 24, collision: true });
  expect(await reserve(owner,c)).toMatchObject({ state: "review_required" });
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)} and token_number=24`)).toBe("2");
}, 30000);

it("preserves uncertain late evidence without creating a visit", async () => {
  const c = await clinic();
  const claim = await reserve(owner,c);
  expect(claim?.state).toBe("reserved");
  sql(`update ocais_private.booking_reservations set expires_at=clock_timestamp() where id=${q(claim!.id)}`);
  expect(await reserve(owner,c)).toMatchObject({ state: "reserved" });
  expect(await evidence(owner,claim!.id)).toBe(true);
  expect(await call(owner,"confirm",{ id: claim!.id, fixtureKey: fixture })).toMatchObject({ state: "reconcile", token: null });
  expect(await reserve(other,c)).toMatchObject({ state: "reserved" });
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe("0");
}, 30000);

it("honors a retained capacity claim after reduction and rejects changed attendance", async () => {
  const [c,one,two] = await Promise.all([clinic(),patient(),patient()]);
  const first = await reserve(one,c);
  const second = await reserve(two,c);
  expect(first?.state).toBe("reserved");
  expect(second?.state).toBe("reserved");
  sql(`update ocais_private.staff_policy_versions set max_visits=1 where hospital_id=${q(c.hospitalId)}`);
  expect(await evidence(one,first!.id)).toBe(true);
  expect(await call(one,"confirm",{ id:first!.id, fixtureKey:fixture })).toMatchObject({ state:"confirmed", token:1 });
  sql(`update ocais_private.staff_attendance_records set status='absent' where hospital_id=${q(c.hospitalId)}`);
  expect(await evidence(two,second!.id)).toBe(true);
  expect(await call(two,"confirm",{ id:second!.id, fixtureKey:fixture })).toMatchObject({ state:"reconcile", token:null });
}, 30000);

it("enforces the fourth-checkout limit and releases exactly one unused claim", async () => {
  const actor = await patient();
  const clinics = await Promise.all([clinic(),clinic(),clinic(),clinic()]);
  const claims = await Promise.all(clinics.map((site) => reserve(actor,site)));
  expect(claims.map((r) => r?.state).sort()).toEqual(["quota","reserved","reserved","reserved"]);
  const held = claims.find((claim) => claim?.state === "reserved")!;
  const request = { id: held.id, acknowledged: true, request: randomUUID() };
  expect(await call(actor,"release",request)).toEqual(await call(actor,"release",request));
  expect(await reserve(actor,clinics[claims.findIndex((claim) => claim?.state === "quota")])).toMatchObject({ state:"reserved" });
}, 60000);

it("serializes canonical demand across delegates and fences revoked consent", async () => {
  const site = await clinic();
  const [a,b] = await Promise.all([patient(),patient()]);
  const [fa,fb] = [randomUUID(),randomUUID()];
  sql(`insert into ocais_private.patient_family(id,owner,full_name,relationship,age,gender_response,beneficiary) values
    (${q(fa)},${q(a.id)},'Synthetic beneficiary','SIBLING',30,'OTHER',${q(beneficiary.id)}),
    (${q(fb)},${q(b.id)},'Synthetic beneficiary','SIBLING',30,'OTHER',${q(beneficiary.id)});
    insert into ocais_private.patient_purpose_consent(beneficiary,purpose,digest,delegate,family_id,expires_at,approved_at)
    select ${q(beneficiary.id)},'booking',replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),owner,id,
      now()+interval '1 hour',now() from ocais_private.patient_family where id in (${q(fa)},${q(fb)});`);
  const matches = await Promise.all([reserve(a,site,{ familyId:fa }),reserve(b,site,{ familyId:fb })]);
  expect(matches.map((r) => r?.state).sort()).toEqual(["duplicate","reserved"]);
  const index = matches.findIndex((r) => r?.state === "reserved");
  const [winner, familyId] = index === 0 ? [a,fa] : [b,fb];
  sql(`update ocais_private.patient_purpose_consent set revoked_at=now() where family_id=${q(familyId)};`);
  expect(await evidence(winner,matches[index]!.id)).toBe(false);
  expect(await call(winner,"confirm",{id:matches[index]!.id,fixtureKey:fixture})).toBeNull();
}, 45000);

it("rechecks the hospital-local service date and denies cross-hospital desk actions", async () => {
  const actor = await patient();
  const [site,wrong] = await Promise.all([clinic(),clinic()]);
  const claim = await reserve(actor,site);
  expect(claim?.state).toBe("reserved");
  expect(await call(wrong.staff,"walkin_reserve",{...selection(site),beneficiaryId:actor.id,physicallyPresent:true})).toBeNull();
  expect(await call(site.staff,"walkin_reserve",{...selection(site),beneficiaryId:actor.id,physicallyPresent:false})).toBeNull();
  sql(`update ocais_private.booking_reservations set service_date=service_date-1 where id=${q(claim!.id)}`);
  expect(await evidence(actor,claim!.id)).toBe(true);
  expect(await call(actor,"confirm",{id:claim!.id,fixtureKey:fixture})).toMatchObject({state:"reconcile",token:null});
  expect(sql("select ocais_private.phase7c_before_boundary('2026-12-18 08:00Z','2026-12-18 08:00Z')")).toBe("f");
}, 45000);

it("blocks new claims and safely holds evidence during a doctor break", async () => {
  const first = await patient();
  const site = await clinic();
  const claim = await reserve(first,site);
  sql(`insert into ocais_private.staff_restrictions(hospital_id,assignment_id,kind,reason,created_by)
    values(${q(site.hospitalId)},${q(site.assignment)},'break','synthetic break','fixture')`);
  expect(await reserve(other,site)).toMatchObject({state:"unavailable",reasons:["break"]});
  expect(await evidence(first,claim!.id)).toBe(true);
  expect(await call(first,"confirm",{id:claim!.id,fixtureKey:fixture})).toMatchObject({state:"reconcile",token:null});
  expect(sql(`select expires_at from ocais_private.booking_reservations where id=${q(claim!.id)}`))
    .toBeTruthy();
}, 30000);
