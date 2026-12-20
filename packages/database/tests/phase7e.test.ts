import { createHmac, randomBytes, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, expect, it } from "vitest";
import { localAuthorityFixture, fixtureLiteral as q, syntheticAuthSql, syntheticPlatformOperator } from "../../../tools/synthetic-platform";

const keys = localAuthorityFixture();
const api = keys.API_URL;
const sql = (statement: string) => syntheticAuthSql(api, statement);
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(api, keys.SERVICE_ROLE_KEY, options);
const fixture = randomBytes(32).toString("hex");

type Actor = { id: string; token: string; subject: string };
type Result = { state: string; id: string; token?: number; appointmentId?: string };
type Clinic = { hospitalId: string; doctorId: string; assignment: string; day: string; staff: Actor; doctorStaff: string; doctorSubject: string; doctorNative: string };
let owner: Actor;
let other: Actor;
let beneficiary: Actor;

async function principal(id: string, staff = false, secondDevice = false) {
  const email = staff ? "hospital-" + id + "@staff.ocais.invalid" : id + "@example.test";
  const password = randomBytes(32).toString("hex");
  const created = await db.auth.admin.createUser({
    email, password, email_confirm: true, ...(staff && { app_metadata: { ocais_reserved: "v1" } }),
  });
  expect(created.error).toBeNull();
  async function signIn() {
    const login = await createClient(api, keys.ANON_KEY, options).auth.signInWithPassword({ email, password });
    expect(login.error).toBeNull();
    const { session_id: native } = JSON.parse(Buffer.from(
      login.data.session!.access_token.split(".")[1], "base64url").toString()) as { session_id: string };
    return native;
  }
  const native=await signIn();
  const alternate=secondDevice ? await signIn() : undefined;
  return { subject: created.data.user!.id, native, alternate };
}

async function patient(secondDevice=false): Promise<Actor & {alternateToken?:string}> {
  const id = randomUUID();
  const token = randomBytes(32).toString("hex");
  const { subject, native, alternate } = await principal(id,false,secondDevice);
  const phone = "+1555" + randomInt(2_000_000, 9_999_999);
  sql(`update auth.users set email=null,phone=${q(phone.slice(1))},phone_confirmed_at=now() where id=${q(subject)};
    insert into public.patients(id,user_id,phone,prn,full_name,age)
      values(${q(id)},${q(subject)},${q(phone)},${q(id)},'Synthetic booking patient',30);
    insert into ocais_private.patient_profiles(patient_id,gender_response,privacy_version)
      values(${q(id)},'OTHER','patient-7d-v1');
    insert into public.app_sessions(token_hash,identity,expires_at,auth_session_id,portal,assurance)
      values(${q(token)},'{}',now()+interval '1 hour',${q(native)},'patient','otp')`);
  const alternateToken=alternate ? randomBytes(32).toString("hex") : undefined;
  if (alternate && alternateToken) {
    sql(`insert into public.app_sessions(token_hash,identity,expires_at,auth_session_id,portal,assurance)
      values(${q(alternateToken)},'{}',now()+interval '1 hour',${q(alternate)},'patient','otp')`);
  }
  return { id, token, subject, alternateToken };
}

async function clinic({ cap = 30, oldToken = 0, spent = 0, walkin = 0, collision = false, historical = "", bookedMinutesAgo = 0, attended = true } = {}): Promise<Clinic> {
  const hospitalId = randomUUID(), doctorId = randomUUID(), assignment = randomUUID(), doctorStaff = randomUUID();
  const membership = randomUUID(), grant = randomUUID(), identityAudit = randomUUID(), memberAudit = randomUUID(), grantAudit = randomUUID();
  const [{ subject: doctorSubject, native: doctorNative }, receptionist] = await Promise.all([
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
    ${attended ? `insert into ocais_private.staff_attendance_records(hospital_id,membership_id,staff_id,assignment_id,work_date,status,source,evidence_hash,verifier_text,verified_by_staff_id,request_id)
      values(${q(hospitalId)},${q(membership)},${q(doctorStaff)},${q(assignment)},${q(day)},'present','in_person_review',repeat('a',64),'fixture',${q(receptionist.id)},gen_random_uuid());` : ""}
    insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,assurance,portal)
      select ${q(receptionist.token)},'{}',now()+interval '1 hour',a.id,a.credential_version,${q(receptionist.native)},'mfa','hospital'
      from public.staff_accounts a where a.id=${q(receptionist.id)};
    insert into public.appointments(hospital_id,doctor_id,patient_id,token_number,slot_date,slot_start_time,slot_end_time,state,is_walk_in,deleted_at,created_at)
      select ${q(hospitalId)},${q(doctorId)},${q(beneficiary.id)},n,${q(historical || day)},'08:00','08:15','COMPLETED',
        n>${spent},null,now()-make_interval(mins=>${bookedMinutesAgo}) from generate_series(1,${spent + walkin}) n;
    insert into public.appointments(hospital_id,doctor_id,patient_id,token_number,slot_date,slot_start_time,slot_end_time,state,deleted_at)
      select ${q(hospitalId)},${q(doctorId)},${q(beneficiary.id)},${oldToken},${q(day)},'08:00','08:15','CANCELLED',now()
      from generate_series(1,${oldToken ? (collision ? 2 : 1) : 0});
    insert into ocais_private.branch_cases(id,status,stage,revision,approved_revision) values(${q(hospitalId)},'verified','active',1,1);
    insert into ocais_private.branch_revisions(branch,revision,profile,author)
      values(${q(hospitalId)},1,'{"name":"Synthetic clinic","address":"Fixture","city":"Pune","state":"MH","pin":"411001"}',gen_random_uuid());
  `);
  return { hospitalId, doctorId, assignment, day, staff: receptionist, doctorStaff, doctorSubject, doctorNative };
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
  sql(`insert into ocais_private.booking_synthetic_keys values(extensions.digest(${q(fixture)},'sha256'),now()+interval '20 minutes'); insert into ocais_private.legacy_finance_test_keys values(extensions.digest(${q(fixture)},'sha256'))`);
}, 40000);

it("rejects absent sessions and denies browser-role execution", () => {
  expect(sql("select public.phase7e_booking(null, '{\"action\":\"read\"}') is null")).toBe("t");
  expect(sql("select not has_function_privilege('authenticated','public.phase7e_booking(text,jsonb)','EXECUTE')")).toBe("t");
});

it("serializes two patients competing for the last general place while protecting the walk-in pool", async () => {
  const c = await clinic({ spent: 20 });
  expect(sql(`select ocais_private.phase7d_availability(${q(c.assignment)},null)#>>'{remaining,protectedPool}'`)).toBe("9");
  const desk = await registerDesk(c,"Synthetic Protected Walk-in");
  const [first, second, walkin] = await Promise.all([
    reserve(owner,c), reserve(other,c),
    deskBook(c,desk!.id),
  ]);
  expect([first?.state, second?.state].sort()).toEqual(["full","reserved"]);
  expect(walkin).toMatchObject({ state: "confirmed", token: 21 });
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
  const desk = await registerDesk(site,"Synthetic Scoped Walk-in");
  expect(await deskBook(wrong,desk!.id,{ doctorId:site.doctorId })).toBeNull();
  expect(await deskBook(site,desk!.id,{ present:false })).toBeNull();
  expect(await call(site.staff,"walkin_reserve",{...selection(site),beneficiaryId:actor.id,physicallyPresent:true})).toBeNull();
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

it("Phase 7F issues a single free token for a hospital-scoped unlinked patient", async () => {
  const c = await clinic();
  const request = randomUUID();
  const register = { action: "register", request, fullName: "Synthetic Desk Subject", age: 34, consent: true };
  const invoke = (input: object) => JSON.parse(sql(
    `select coalesce(public.phase7f_desk(${q(c.staff.token)},${q(JSON.stringify(input))}::jsonb),'null')`,
  ));
  const subject = invoke(register);
  expect(subject).toMatchObject({ state: "registered" });
  expect(invoke(register)).toEqual(subject);
  const physical = { action: "book", request: randomUUID(), subjectId: subject.id, doctorId: c.doctorId, physical: true, present: true };
  const visit = invoke(physical);
  expect(visit).toMatchObject({ state: "confirmed", token: 1 });
  expect(invoke(physical)).toEqual(visit);
  expect(sql(`select patient_id is null from public.appointments where id=${q(visit.appointmentId)}`)).toBe("t");
  expect(await reserve(await patient(), c)).toMatchObject({ state: "reserved" });
});
async function reception(actor: Actor, action: string, input: object = {}, portal: "desk" | "patient" = "desk") {
  const { data, error } = await db.rpc(portal === "desk" ? "phase7f_desk" : "phase7f_patient", {
    p_actor: actor.token, p_input: { action, request: randomUUID(), ...input },
  });
  expect(error).toBeNull();
  return data as (Result & { reference?: string; identifier?: string; arrivedAt?: string; method?: string }) | null;
}
const patientReception = (actor: Actor, action: string, input: object = {}) => reception(actor, action, input, "patient");
const registerDesk = (c: Clinic, fullName: string) => reception(c.staff, "register", { fullName, age: 30, consent: true });
const deskBook = (c: Clinic, subjectId: string, input: object = {}) => reception(c.staff, "book", {
  subjectId, doctorId: c.doctorId, physical: true, present: true, fixtureKey: fixture, ...input,
});

async function additionalDesk(c: Clinic, role: "admin" | "receptionist") {
  const id = randomUUID(), token = randomBytes(32).toString("hex");
  const { native, subject } = await principal(id, true);
  sql(`insert into public.staff_accounts(id,auth_user_id,hospital_id,role,full_name,pin_hash)
      values(${q(id)},${q(subject)},${q(c.hospitalId)},${q(role)},'Synthetic staff','fixture');
    insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,assurance,portal)
      select ${q(token)},'{}',now()+interval '1 hour',a.id,a.credential_version,${q(native)},'mfa','hospital'
      from public.staff_accounts a where a.id=${q(id)}`);
  return { id, token, subject };
}

it("Phase 7F enforces consent and hospital scope for existing-account assistance", async () => {
  const c = await clinic(), foreign = await clinic();
  const assisted = await patient();
  expect(await patientReception(assisted, "grant", { hospitalId: c.hospitalId, consent: false })).toBeNull();
  const grant = await patientReception(assisted, "grant", { hospitalId: c.hospitalId, consent: true });
  expect(grant).toMatchObject({ state: "granted" });
  expect(await reception(foreign.staff, "lookup", { consentId: grant!.id })).toBeNull();
  expect(await reception(other, "read")).toBeNull();
  expect(await reception(c.staff, "lookup", { consentId: grant!.id })).toMatchObject({ state: "available" });
  const book = { doctorId: c.doctorId, consentId: grant!.id, physical: false, paid: true, fixtureKey: fixture, request: randomUUID() };
  const claim = await reception(c.staff, "book", book);
  expect(claim).toMatchObject({ state: "reserved" });
  expect(sql(`select lane from ocais_private.booking_reservations where id=${q(claim!.id)}`)).toBe("general");
  await patientReception(assisted, "revoke", { id: grant!.id });
  expect(await reception(c.staff, "lookup", { consentId: grant!.id })).toBeNull();
  expect(await reception(c.staff, "book", book)).toBeNull();
  expect(await reception(c.staff, "pay_online", { reservationId: claim!.id, fixtureKey: fixture })).toBeNull();
}, 30000);

it("Phase 7F reuses canonical family grants and their revocation", async () => {
  const c = await clinic();
  const fam = randomUUID();
  sql(`insert into ocais_private.patient_family(id,owner,beneficiary,full_name,relationship,age,gender_response)
        values(${q(fam)},${q(owner.id)},${q(beneficiary.id)},'Synthetic family','PARENT',30,'OTHER')`);
  expect(await patientReception(owner, "grant", { hospitalId: c.hospitalId, familyId: fam, consent: true })).toBeNull();
  sql(`insert into ocais_private.patient_purpose_consent(family_id,beneficiary,delegate,purpose,approved_at,expires_at,digest)
        values(${q(fam)},${q(beneficiary.id)},${q(owner.id)},'booking',now(),now()+interval '1 hour',
          replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''))`);
  const grant = await patientReception(owner, "grant", { hospitalId: c.hospitalId, familyId: fam, consent: true });
  expect(grant).toMatchObject({ state: "granted" });
  const visit = await reception(c.staff, "book", { doctorId: c.doctorId, consentId: grant!.id, physical: false });
  expect(visit).toMatchObject({ state: "confirmed", token: 1 });
  expect(sql(`select patient_id from public.appointments where id=${q(visit!.appointmentId)}`)).toBe(beneficiary.id);
  sql(`update ocais_private.patient_purpose_consent set revoked_at=now() where family_id=${q(fam)}`);
  expect(await reception(c.staff, "lookup", { consentId: grant!.id })).toBeNull();
  expect(await reserve(beneficiary, c)).toMatchObject({ state: "duplicate" });
}, 30000);

it("Phase 7F serializes online and remote desk demand while retaining the physical lane", async () => {
  const c = await clinic({ cap: 30, spent: 20 });
  const desk = await registerDesk(c,"Synthetic Remote Capacity");
  const duplicate = await registerDesk(c,"Synthetic Remote Capacity");
  const absent = await deskBook(c,desk!.id,{ present:false });
  expect(duplicate).toMatchObject({ state:"review_required" });
  expect(absent).toBeNull();
  const online = await patient();
  const race = await Promise.all([reserve(online,c),deskBook(c,desk!.id,{ physical:false,present:false })]);
  expect(race.map((entry) => entry?.state).sort()).toEqual([race[0]?.state==="reserved" ? "reserved" : "confirmed","full"].sort());
  const physical = await registerDesk(c,"Synthetic Protected Capacity");
  expect(await deskBook(c,physical!.id)).toMatchObject({ state:"confirmed" });
}, 30000);

it("Phase 7F shares token order across regular, paid and online visits and isolates cash evidence", async () => {
  const c = await clinic();
  const first = await registerDesk(c,"Synthetic Free Patient");
  const second = await registerDesk(c,"Synthetic Paid Patient");
  const regular = await deskBook(c,first!.id);
  const claim = await deskBook(c,second!.id,{ paid:true });
  expect(regular).toMatchObject({ state:"confirmed",token:1 });
  expect(claim).toMatchObject({ state:"reserved" });
  const charge = { reservationId:claim!.id, fixtureKey:fixture };
  expect(await reception(c.staff,"cash_confirm",{ ...charge,cashReceived:true })).toBeNull();
  sql(`insert into ocais_private.desk_cash_hospitals(hospital_id,expires_at) values(${q(c.hospitalId)},now()+interval '1 hour')`);
  expect(await reception(c.staff,"cash_confirm",{ ...charge,cashReceived:true })).toBeNull();
  expect(await reception(c.staff,"pay_online",{ ...charge,fixtureKey:"0".repeat(64) })).toBeNull();
  expect(await reception(c.staff,"pay_online",charge)).toMatchObject({ state:"pending" });
  sql(`insert into ocais_private.desk_cash_collectors(hospital_id,actor,expires_at)
      values(${q(c.hospitalId)},${q(c.staff.id)},now()+interval '1 hour')`);
  expect(await reception(c.staff,"cash_confirm",{ ...charge,cashReceived:true })).toBeNull();
  expect(await reception(c.staff,"test_no_debit",charge)).toMatchObject({ state:"no_debit" });
  expect(await reception(c.staff,"cash_confirm",{ ...charge,cashReceived:false })).toBeNull();
  const paid = await reception(c.staff,"cash_confirm",{ ...charge,cashReceived:true });
  expect(paid).toMatchObject({ state:"confirmed",token:2 });
  const online = await patient();
  const onlineClaim = await reserve(online,c);
  await evidence(online,onlineClaim!.id);
  expect(await call(online,"confirm",{ id:onlineClaim!.id,fixtureKey:fixture })).toMatchObject({ state:"confirmed",token:3 });
  expect(sql(`select string_agg(token_number||':'||state::text,',' order by token_number) from public.appointments
    where hospital_id=${q(c.hospitalId)}`)).toBe("1:BOOKED,2:BOOKED,3:BOOKED");
  const upgrade = { visitId:regular!.appointmentId,fixtureKey:fixture };
  expect(await reception(c.staff,"upgrade",{ ...upgrade,consent:true })).toMatchObject({ state:"ready" });
  expect(await reception(c.staff,"pay_online",upgrade)).toMatchObject({ state:"pending" });
  const expected = { state:"upgrade_pending_entitlement",appointmentId:regular!.appointmentId };
  expect(await reception(c.staff,"test_capture",upgrade)).toMatchObject(expected);
  expect(await reception(c.staff,"test_capture",upgrade)).toMatchObject(expected);
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe("3");
  expect(sql(`select count(*) from public.payments where appointment_id in(select id from public.appointments
    where hospital_id=${q(c.hospitalId)})`)).toBe("0");
}, 30000);

it("Phase 7F requires independent evidence, review, association and revocation for a printed walk-in", async () => {
  const c = await clinic(), foreign = await clinic();
  const [reviewer, associator] = await Promise.all([additionalDesk(c,"receptionist"),additionalDesk(c,"admin")]);
  const subject = await registerDesk(c,"Synthetic Link Patient");
  const visit = await deskBook(c,subject!.id);
  const print = { visitId:visit!.appointmentId,format:"58" };
  const slip = await reception(c.staff,"slip",print);
  expect(slip).toMatchObject({ state:"issued",token:1 });
  expect(await reception(c.staff,"slip",{ ...print,format:"80" })).toMatchObject({ reference:slip!.reference,token:1 });
  expect(await reception(foreign.staff,"slip",print)).toBeNull();
  expect(Object.keys(slip!)).not.toContain("patientId");

  const forged = await patientReception(other,"link",{ hospitalId:c.hospitalId,reference:randomUUID() });
  expect(forged).toMatchObject({ state:"submitted" });
  expect(await reception(c.staff,"evidence",{ linkId:forged!.id,inPersonVerified:true,ownershipVerified:true })).toBeNull();
  const input = { hospitalId:c.hospitalId,reference:slip!.reference };
  const linked = await patientReception(owner,"link",input);
  expect(await patientReception(owner,"link",input)).toEqual(linked);
  const proof = { linkId:linked!.id,inPersonVerified:true,ownershipVerified:true };
  expect(await reception(foreign.staff,"evidence",proof)).toBeNull();
  expect(await reception(c.staff,"evidence",{ ...proof,ownershipVerified:false })).toBeNull();
  expect(await reception(c.staff,"evidence",proof)).toMatchObject({ state:"evidenced" });
  expect(await reception(c.staff,"review",{ linkId:linked!.id,decision:"approved" })).toBeNull();
  expect(await reception(reviewer,"review",{ linkId:linked!.id,decision:"approved" })).toMatchObject({ state:"approved" });
  expect(await reception(reviewer,"associate",proof)).toBeNull();
  expect(await reception(associator,"associate",proof)).toMatchObject({ state:"associated" });
  expect(await patientReception(owner,"arrival_identifier",{ visitId:visit!.appointmentId })).toMatchObject({ state:"issued" });
  expect(await patientReception(other,"arrival_identifier",{ visitId:visit!.appointmentId })).toBeNull();
  const conflict = await patientReception(other,"link",input);
  const disputed = { linkId:conflict!.id,inPersonVerified:true,ownershipVerified:true };
  await reception(c.staff,"evidence",disputed);
  expect(await reception(reviewer,"review",{ linkId:conflict!.id,decision:"approved" })).toMatchObject({ state:"conflicting" });
  expect(await reception(associator,"revoke_association",proof)).toMatchObject({ state:"revoked" });
  expect(await patientReception(owner,"arrival_identifier",{ visitId:visit!.appointmentId })).toBeNull();
  expect(sql(`select id||':'||token_number from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe(visit!.appointmentId+":1");
}, 30000);

it("Phase 7F records arrival once in concurrent desk and leased-station requests", async () => {
  const c = await clinic();
  const arriving = await patient();
  const grant = await patientReception(arriving,"grant",{ hospitalId:c.hospitalId,consent:true });
  const visit = await reception(c.staff,"book",{ doctorId:c.doctorId,consentId:grant!.id,physical:false });
  expect(visit).toMatchObject({ state:"confirmed",token:1 });
  const qr = await patientReception(arriving,"arrival_identifier",{ visitId:visit!.appointmentId });
  expect(qr).toMatchObject({ state:"issued" });
  const device=randomUUID(), secret=randomBytes(32).toString("hex");
  sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
    values(${q(device)},${q(c.hospitalId)},${q(c.doctorId)},'SCAN');
    insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
      values(${q(device)},${q(c.hospitalId)},${q(c.doctorId)},'SCAN',${q(c.staff.id)},now(),extensions.digest(${q(secret)},'sha256'),now()+interval '1 hour')`);
  const scan = { p_device_id:device,p_credential:secret,p_identifier:qr!.identifier! };
  const manual = { visitId:visit!.appointmentId,present:true };
  expect(await reception(c.staff,"manual_arrival",{ ...manual,present:false })).toBeNull();
  const [desk, station] = await Promise.all([reception(c.staff,"manual_arrival",manual),db.rpc("verify_station_identifier",scan)]);
  expect(desk).toMatchObject({ state:"arrived",token:1 });
  expect(station.data).toMatchObject({ verified:true,tokenNumber:1 });
  expect((await db.rpc("verify_station_identifier",scan)).data).toBeNull();
  expect(await reception(c.staff,"manual_arrival",manual)).toMatchObject({ arrivedAt:desk!.arrivedAt,method:desk!.method });
  expect(sql(`select count(*) from ocais_private.desk_arrivals where appointment_id=${q(visit!.appointmentId)}`)).toBe("1");
  expect(sql(`select state from public.appointments where id=${q(visit!.appointmentId)}`)).toBe("BOOKED");
  sql(`update public.app_sessions set expires_at=now()-interval '1 second' where token_hash=${q(c.staff.token)}`);
  expect(await reception(c.staff,"manual_arrival",manual)).toBeNull();
}, 30000);
it("Phase 7F leaves an expired online attempt blocked until authoritative test no-debit clearance", async () => {
  const c = await clinic();
  const subject = await registerDesk(c,"Synthetic Uncertain Patient");
  const held = await deskBook(c,subject!.id,{ paid:true });
  expect(held).toMatchObject({ state:"reserved" });
  const attempt = { reservationId:held!.id,fixtureKey:fixture };
  expect(await reception(c.staff,"pay_online",attempt)).toMatchObject({ state:"pending" });
  sql(`update ocais_private.booking_reservations set expires_at=now()-interval '1 second' where id=${q(held!.id)};
    update ocais_private.desk_payment_intents set expires_at=now()-interval '1 second'
      where reservation_id=${q(held!.id)}`);
  expect(await deskBook(c,subject!.id)).toMatchObject({ state:"duplicate" });
  expect(await reception(c.staff,"test_no_debit",attempt)).toMatchObject({ state:"no_debit" });
  expect(await deskBook(c,subject!.id)).toMatchObject({ state:"confirmed",token:1 });
}, 30000);

function queueScope(actor: Actor) {
  sql(`insert into ocais_private.staff_context_families(id,token_hash)
      select auth_session_id,token_hash from public.app_sessions where token_hash=${q(actor.token)};
    insert into ocais_private.staff_session_contexts(native_id,family_id,grant_id,scope_versions)
      select s.auth_session_id,s.auth_session_id,g.id,array[i.scope_version,m.scope_version,g.scope_version]
      from public.app_sessions s join public.staff_identities i on i.staff_id=s.staff_id
      join public.staff_memberships m on m.staff_id=i.staff_id
      join public.staff_role_grants g on g.membership_id=m.id
      where s.token_hash=${q(actor.token)}`);
  return actor;
}

function queueDesk(c: Clinic, actor = c.staff, role = "receptionist", approver = actor.id) {
  const membership = randomUUID(), grant = randomUUID(), audit = randomUUID();
  sql(`insert into public.audit_logs(id,hospital_id,user_id,role,action,entity_type,entity_id)
    values(${q(audit)},${q(c.hospitalId)},${q(actor.id)},'admin','staff_identity_verified','authentication',${q(actor.id)}),
      (${q(membership)},${q(c.hospitalId)},${q(actor.id)},'admin','staff_membership_approved','authentication',${q(membership)}),
      (${q(grant)},${q(c.hospitalId)},${q(approver)},'superadmin','staff_role_approved','authentication',${q(grant)});
    insert into public.staff_identities(staff_id,verified_audit_id) values(${q(actor.id)},${q(audit)});
    insert into public.staff_memberships(id,staff_id,hospital_id,employee_id,approval_audit_id)
      values(${q(membership)},${q(actor.id)},${q(c.hospitalId)},${q(actor.id)},${q(membership)});
    insert into public.staff_role_grants(id,membership_id,hospital_id,role,approval_audit_id)
      values(${q(grant)},${q(membership)},${q(c.hospitalId)},${q(role)},${q(grant)})`);
  return queueScope(actor);
}

function queueDoctor(c: Clinic) {
  const token = randomBytes(32).toString("hex");
  sql(`insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,assurance,portal)
      select ${q(token)},'{}',now()+interval '1 hour',id,credential_version,${q(c.doctorNative)},'mfa','hospital'
      from public.staff_accounts where id=${q(c.doctorStaff)}`);
  return queueScope({ id: c.doctorStaff, token, subject: c.doctorSubject });
}

async function consultation(actor: Actor, c: Clinic, action: string, input: object = {}) {
  const { data, error } = await db.rpc("phase7g_queue", {
    p_actor: actor.token, p_input: { action, doctorId: c.doctorId, request: randomUUID(), ...input },
  });
  expect(error).toBeNull();
  return data as (Result & { next?: string; current?: string; revision?: number }) | null;
}

it("Phase 7G reads the full queue and serializes verified entry, replay and finish", async () => {
  const c = await clinic();
  const first = await deskBook(c, (await registerDesk(c, "Synthetic first visit"))!.id);
  const second = await deskBook(c, (await registerDesk(c, "Synthetic second visit"))!.id);
  const firstId = first!.appointmentId!, secondId = second!.appointmentId!;
  queueDesk(c);
  const doctor = queueDoctor(c);
  const queue = await consultation(c.staff, c, "read");
  expect(queue).toMatchObject({ current: null, next: firstId, revision: 0 });
  expect(await consultation(c.staff, c, "entry", {
    expectedCurrent: null, revision: 0, visitId: secondId, verified: true,
  })).toBeNull();
  const entry = { expectedCurrent: null, revision: 0, visitId: firstId, verified: true, request: randomUUID() };
  const doctorEntry = { ...entry, request: randomUUID() };
  const [result, duplicate] = await Promise.all([
    consultation(c.staff, c, "entry", entry),
    consultation(doctor, c, "entry", doctorEntry),
  ]);
  expect([result, duplicate].filter(Boolean)).toHaveLength(1);
  const winner = result ? c.staff : doctor;
  const success = result ?? duplicate;
  expect(success).toMatchObject({ state: "consulting", id: firstId, revision: 1 });
  expect(await consultation(winner, c, "entry", result ? entry : doctorEntry)).toEqual(success);
  expect(await consultation(c.staff, c, "read")).toMatchObject({ current: firstId, next: secondId, revision: 1 });
  const finish = { expectedCurrent: firstId, revision: 1, request: randomUUID() };
  expect(await consultation(c.staff, c, "finish", finish)).toMatchObject({ state: "completed", id: firstId });
  expect(await consultation(c.staff, c, "read")).toMatchObject({ current: null, next: secondId });
}, 30000);

it("Phase 7G hands over after a call, preserves paid and regular visits, and restricts corrections", async () => {
  const c = await clinic(), foreign = await clinic();
  const regular = await deskBook(c, (await registerDesk(c, "Synthetic desk arrival"))!.id);
  const customer = await patient();
  const claim = await reserve(customer, c);
  await evidence(customer, claim!.id);
  const paid = await call(customer, "confirm", { id: claim!.id, fixtureKey: fixture });
  const first = regular!.appointmentId!, second = paid!.appointmentId!;
  queueDesk(c);
  const doctor = queueDoctor(c), outsider = queueDesk(foreign);
  const approver = randomUUID();
  await syntheticPlatformOperator(db, api, approver, "synthetic-queue-fixture");
  const admin = queueDesk(c, await additionalDesk(c, "admin"), "admin", approver);
  const integrity = () => sql(`select md5(jsonb_agg(jsonb_build_array(a.id,a.patient_id,a.desk_subject_id,a.token_number,
    a.booking_reservation_id,a.amount_paid,a.payment_status,r.amount_paise,r.state) order by a.id)::text)
    from public.appointments a join ocais_private.booking_reservations r on r.id=a.booking_reservation_id
    where a.id in (${q(first)},${q(second)})`);
  const before = integrity();
  const start = { revision: 0, expectedCurrent: null, visitId: first, verified: true };
  expect(await consultation(outsider, c, "entry", start)).toBeNull();
  expect(await consultation(admin, c, "entry", start)).toBeNull();
  expect(await consultation(doctor, c, "entry", start)).toMatchObject({ state: "consulting" });

  const next = { revision: 1, expectedCurrent: first, visitId: second };
  expect(await consultation(c.staff, c, "arrival", { ...next, verified: true })).toMatchObject({ state: "arrived" });
  expect(await consultation(c.staff, c, "call", next)).toMatchObject({ state: "called" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({ current: first, next: second, revision: 2 });
  const handover = { ...next, revision: 2, verified: true, request: randomUUID() };
  const accepted = await consultation(c.staff, c, "entry", handover);
  expect(accepted).toMatchObject({ state: "consulting", id: second, revision: 3 });
  expect(await consultation(c.staff, c, "reconcile", { request: handover.request })).toEqual(accepted);
  expect(await consultation(doctor, c, "reconcile", { request: handover.request })).toEqual({ state: "unconfirmed" });
  expect(await consultation(c.staff, c, "entry", { ...handover, visitId: first })).toBeNull();
  expect(await consultation(c.staff, c, "read")).toMatchObject({ current: second, next: null, rows: [
    { id: first, state: "completed", note_status: "pending" }, { id: second, state: "consulting", note_status: "pending" },
  ] });
  expect(await consultation(c.staff, c, "note_save", { visitId: first, noteRevision: 0, body: "Denied note" })).toBeNull();
  expect(await consultation(doctor, c, "note_save", { visitId: first, noteRevision: 0, body: "Synthetic short note" }))
    .toMatchObject({ state: "documented", noteRevision: 1 });
  expect(await consultation(doctor, c, "note_save", { visitId: first, noteRevision: 1, body: "No reason" })).toBeNull();
  expect(await consultation(doctor, c, "note_save", {
    visitId: first, noteRevision: 1, body: "Corrected synthetic note", reason: "Corrected spelling",
  })).toMatchObject({ state: "documented", noteRevision: 2 });
  expect(await consultation(doctor, c, "note_read", { visitId: first })).toMatchObject({ body: "Corrected synthetic note" });
  expect(await consultation(admin, c, "note_read", { visitId: first })).toBeNull();
  expect(await consultation(c.staff, c, "note_read", { visitId: first })).toBeNull();
  expect(JSON.stringify(await consultation(admin, c, "read"))).not.toContain("Corrected synthetic note");
  const recommendedOn = sql(`select ${q(c.day)}::date + 7`);
  expect(await consultation(doctor, c, "followup", { visitId: first, recommendedOn })).toMatchObject({ state: "recommended" });
  expect(sql(`select count(*) from ocais_private.consultation_notes where appointment_id=${q(first)}`)).toBe("2");
  expect(sql(`select (a.consultation_start_time=c.started_at and a.consultation_end_time=c.finished_at
    and a.actual_duration_minutes>=0) from public.appointments a join ocais_private.consultations c on c.appointment_id=a.id
    where a.id=${q(first)}`)).toBe("t");
  expect(integrity()).toBe(before);
  sql(`update public.app_sessions set expires_at=clock_timestamp()-interval '1 minute' where token_hash=${q(c.staff.token)}`);
  expect(await consultation(c.staff, c, "read")).toBeNull();
}, 30000);

it("Phase 7G separates deferred breaks from intake stops and preserves call grace across overlapping pauses", async () => {
  const c = await clinic();
  const first = (await deskBook(c, (await registerDesk(c, "Synthetic break first"))!.id))!.appointmentId!;
  const second = (await deskBook(c, (await registerDesk(c, "Synthetic break second"))!.id))!.appointmentId!;
  queueDesk(c);
  const doctor = queueDoctor(c);
  const begin = { revision: 0, expectedCurrent: null, visitId: first, verified: true };
  expect(await consultation(doctor, c, "start_break", { hospitalWide: true })).toBeNull();
  expect(await consultation(c.staff, c, "entry", begin)).toMatchObject({ state: "consulting" });
  const stop = await consultation(c.staff, c, "set_booking_stop", { hospitalWide: true, stopped: true });
  expect(stop).toMatchObject({ state: "started" });
  expect(await reserve(await patient(), c)).toMatchObject({ state: "unavailable" });
  expect(await consultation(c.staff, c, "call", { revision: 1, expectedCurrent: first, visitId: second }))
    .toMatchObject({ state: "called" });
  const planned = await consultation(c.staff, c, "start_break", { hospitalWide: false, minutes: 10, afterConsultation: true });
  expect(planned).toMatchObject({ state: "deferred" });
  expect(await consultation(doctor, c, "entry", { revision: 2, expectedCurrent: first, visitId: second, verified: true })).toBeNull();
  expect(await consultation(doctor, c, "finish", { revision: 2, expectedCurrent: first })).toMatchObject({ state: "completed" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({ current: null, next: null, admissionPaused: true });
  const branchBreak = await consultation(c.staff, c, "start_break", { hospitalWide: true });
  expect(branchBreak).toMatchObject({ state: "started" });
  sql(`update ocais_private.queue_marks set called_at=now()-interval '7 minutes' where appointment_id=${q(second)};
    update ocais_private.staff_restrictions set starts_at=now()-interval '4 minutes',created_at=now()-interval '4 minutes'
      where id in (${q(planned!.id)},${q(branchBreak!.id)})`);
  expect(Number(sql(`select extract(epoch from ocais_private.consultation_grace(${q(c.hospitalId)},${q(c.assignment)},
    (select called_at from ocais_private.queue_marks where appointment_id=${q(second)}),now()))`))).toBeCloseTo(120, -1);
  expect(await consultation(c.staff, c, "end_break", { hospitalWide: false, restrictionId: planned!.id, version: 1 })).toBeNull();
  expect(await consultation(c.staff, c, "end_break", { hospitalWide: false, restrictionId: planned!.id, version: 2 }))
    .toMatchObject({ state: "ended" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({ admissionPaused: true, next: null });
  expect(await consultation(c.staff, c, "end_break", { hospitalWide: true, restrictionId: branchBreak!.id, version: 1 }))
    .toMatchObject({ state: "ended" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({ admissionPaused: false, next: second });
  expect(await reserve(await patient(), c)).toMatchObject({ state: "unavailable" });
  expect(await consultation(doctor, c, "entry", { revision: 3, expectedCurrent: null, visitId: second, verified: true }))
    .toMatchObject({ state: "consulting" });
}, 30000);

it("Phase 7G recalls missed visits and preserves the original hold episode across repeated transitions", async () => {
  const c = await clinic();
  const first = (await deskBook(c, (await registerDesk(c, "Synthetic recall first"))!.id))!.appointmentId!;
  const second = (await deskBook(c, (await registerDesk(c, "Synthetic recall second"))!.id))!.appointmentId!;
  queueDesk(c);
  const displayDevice = randomUUID(), displayKey = randomBytes(32).toString("hex");
  sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
    values(${q(displayDevice)},${q(c.hospitalId)},${q(c.doctorId)},'DISPLAY');
    insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
    values(${q(displayDevice)},${q(c.hospitalId)},${q(c.doctorId)},'DISPLAY',${q(c.staff.id)},now(),
      extensions.digest(${q(displayKey)},'sha256'),now()+interval '5 minutes')`);
  const display = async () => {
    const result = await db.rpc("read_station_display", { p_device_id: displayDevice, p_credential: displayKey });
    expect(result.error).toBeNull();
    return result.data;
  };
  const act = (action: string, revision: number, visitId: string, verified = true) =>
    consultation(c.staff, c, action, { revision, expectedCurrent: null, visitId, verified });
  expect(await act("call", 0, first)).toMatchObject({ state: "called" });
  expect(await act("mark_missed", 1, first)).toBeNull();
  sql(`update ocais_private.queue_marks set called_at=now()-interval '6 minutes' where appointment_id=${q(first)}`);
  expect(await consultation(c.staff, c, "read")).toMatchObject({ next: second });
  expect(await act("mark_missed", 1, first)).toMatchObject({ state: "missed" });
  expect(await display()).toMatchObject({ upcomingTokens: [2], calledToken: null, missedToken: 1, recalledToken: null });
  expect(await act("recall", 2, first, false)).toBeNull();
  expect(await act("recall", 2, first)).toMatchObject({ state: "waiting" });
  expect(await act("recall", 3, first)).toBeNull();
  expect(await consultation(c.staff, c, "read")).toMatchObject({ next: first });
  expect(await display()).toMatchObject({ upcomingTokens: [1, 2], missedToken: null, recalledToken: 1 });
  expect(await act("hold", 3, first)).toMatchObject({ state: "held" });
  const time = () => sql(`select first_held_at from ocais_private.queue_marks where appointment_id=${q(first)}`);
  const initial = time();
  expect(await act("unhold", 4, first)).toMatchObject({ state: "waiting" });
  expect(await act("hold", 5, first)).toMatchObject({ state: "held" });
  expect(time()).toBe(initial);
  sql(`update ocais_private.queue_marks set first_held_at=now()-interval '31 minutes' where appointment_id=${q(first)}`);
  expect(await act("unhold", 6, first)).toBeNull();
  expect(sql(`select token_number||':'||state from public.appointments where id=${q(first)}`)).toBe("1:BOOKED");
}, 30000);

it("Phase 7G orders concurrent break activation and entry without changing the visit on denial", async () => {
  const c = await clinic();
  const visitId = (await deskBook(c, (await registerDesk(c, "Synthetic break race"))!.id))!.appointmentId!;
  queueDesk(c);
  const doctor = queueDoctor(c);
  const [entry, pause] = await Promise.all([
    consultation(doctor, c, "entry", { visitId, expectedCurrent: null, revision: 0, verified: true }),
    consultation(c.staff, c, "start_break", { hospitalWide: true, minutes: 10 }),
  ]);
  expect(pause).toMatchObject({ state: "started" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({
    admissionPaused: true, next: null, current: entry ? visitId : null,
  });
  expect(sql(`select state from public.appointments where id=${q(visitId)}`)).toBe(entry ? "IN_CONSULT" : "BOOKED");
  expect(sql("select has_function_privilege('authenticated','public.phase7g_queue(text,jsonb)','execute')")).toBe("f");
  expect(sql("select has_table_privilege('service_role','ocais_private.consultation_notes','select')")).toBe("f");
}, 30000);

it("Phase 7H holds a called visit and orders verified returns behind a valid call", async () => {
  const c = await clinic();
  const ids = [];
  for (const name of ["First", "Second", "Third"])
    ids.push((await deskBook(c, (await registerDesk(c, "Synthetic " + name))!.id))!.appointmentId!);
  queueDesk(c);
  const [first, second, third] = ids;
  const act = (action: string, revision: number, visitId: string) =>
    consultation(c.staff, c, action, { revision, expectedCurrent: null, visitId, verified: true });
  expect(await act("call", 0, first!)).toMatchObject({ state: "called" });
  expect(await act("hold", 1, first!)).toMatchObject({ state: "held" });
  expect(await act("hold", 2, second!)).toMatchObject({ state: "held" });
  expect(await act("call", 3, third!)).toMatchObject({ state: "called" });
  expect(await act("unhold", 4, second!)).toMatchObject({ state: "waiting" });
  expect(await act("unhold", 5, first!)).toMatchObject({ state: "waiting" });
  expect(await consultation(c.staff, c, "read")).toMatchObject({
    next: third, waitingCount: 3, rows: [
      { id: first, position: 3 }, { id: second, position: 2 }, { id: third, position: 1 },
    ],
  });
}, 30000);

it("Phase 7H only expires a held visit with complete continuity and never cancels a returned or disrupted visit", async () => {
  const c = await clinic();
  const ids: string[] = [];
  for (const name of ["Expiry", "Return", "Disruption"])
    ids.push((await deskBook(c, (await registerDesk(c, "Synthetic " + name))!.id))!.appointmentId!);
  queueDesk(c);
  const [first, second, third] = ids as [string,string,string];
  const act = (action: string, revision: number, visitId: string) =>
    consultation(c.staff, c, action, { revision, expectedCurrent: null, visitId, verified: true, continuityVerified: true });
  for (const [i, id] of ids.entries()) expect(await act("hold", i, id)).toMatchObject({ state: "held" });
  sql(`update ocais_private.queue_marks set first_held_at=now()-interval '31 minutes' where appointment_id in (${ids.map(q).join(",")})`);
  expect(await act("unhold", 3, first)).toBeNull();
  expect(await act("expire_hold", 3, first)).toBeNull();
  sql(`insert into ocais_private.queue_signals
    select ${q(c.hospitalId)},t from generate_series(date_bin(interval '10 seconds',now()-interval '32 minutes','2000-01-01'),now(),interval '10 seconds') t
    on conflict do nothing;
    insert into ocais_private.queue_returns(appointment_id,hold_cycle,actor,accepted_at,return_order)
    select appointment_id,hold_cycle,${q(c.staff.id)},first_held_at+interval '29 minutes 59 seconds',nextval('ocais_private.queue_return_order')
      from ocais_private.queue_marks where appointment_id=${q(second)}`);
  expect(await act("expire_hold", 3, second)).toMatchObject({ state: "waiting" });
  const request = randomUUID();
  const expiry = { revision: 4, expectedCurrent: null, visitId: first, verified: true, continuityVerified: true, request };
  expect(await consultation(c.staff, c, "expire_hold", expiry)).toMatchObject({ state: "no_show" });
  expect(await consultation(c.staff, c, "expire_hold", expiry)).toMatchObject({ state: "no_show" });
  expect(sql(`select count(*) from ocais_private.queue_expiries where appointment_id=${q(first)}`)).toBe("1");
  expect(sql(`select a.state||':'||a.token_number||':'||r.state from public.appointments a
    join ocais_private.booking_reservations r on r.id=a.booking_reservation_id where a.id=${q(first)}`)).toBe("NO_SHOW:1:confirmed");
  expect(await consultation(c.staff, c, "disruption_start", { hospitalWide: true, verified: true })).toMatchObject({ state: "disruption" });
  expect(await act("expire_hold", 5, third)).toBeNull();
  expect(await reserve(await patient(), c)).toMatchObject({ state: "unavailable" });
  expect(await consultation(c.staff, c, "disruption_end", { hospitalWide: true, verified: true })).toMatchObject({ state: "restored" });
  expect(await act("expire_hold", 5, third)).toBeNull();
  expect(sql(`select state from public.appointments where id=${q(third)}`)).toBe("BOOKED");
}, 30000);

it("Phase 7H gates private tracking on isolated entitlement and shares queue estimates without leaking clinical data", async () => {
  const c = await clinic(), customer = await patient(), foreign = await patient();
  const reservation = await reserve(customer,c);
  await evidence(customer,reservation!.id);
  const paid = await call(customer,"confirm",{ id:reservation!.id,fixtureKey:fixture });
  const visitId = paid!.appointmentId!;
  const track = async (actor: Actor, key = fixture) => {
    const { data,error } = await db.rpc("phase7h_patient_queue", { p_actor: actor.token,p_fixture_key:key });
    expect(error).toBeNull();
    return data;
  };
  expect(await track(customer)).toEqual({ visits: [] });
  sql(`insert into ocais_private.queue_test_entitlements
    values(${q(visitId)},${q(customer.id)},extensions.digest(${q(fixture)},'sha256'),now()+interval '5 minutes')`);
  expect(await track(foreign)).toEqual({ visits: [] });
  expect(await track(customer,"wrong")).toEqual({ visits: [] });
  expect(await track(customer)).toMatchObject({ visits: [{ id:visitId,token:1,estimate:{position:1},arrivalBufferMinutes:20 }] });
  queueDesk(c);
  const staff = await consultation(c.staff,c,"read");
  expect(staff).toMatchObject({ waitingCount: 1, rows: [{id:visitId,position:1}] });
  const displayDevice = randomUUID(), displayKey = randomBytes(32).toString("hex");
  sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
    values(${q(displayDevice)},${q(c.hospitalId)},${q(c.doctorId)},'DISPLAY');
    insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
    values(${q(displayDevice)},${q(c.hospitalId)},${q(c.doctorId)},'DISPLAY',${q(c.staff.id)},now(),
      extensions.digest(${q(displayKey)},'sha256'),now()+interval '5 minutes')`);
  const display = async () => {
    const result = await db.rpc("read_station_display", { p_device_id: displayDevice, p_credential: displayKey });
    expect(result.error).toBeNull();
    return result.data;
  };
  expect(await display()).toMatchObject({ breakState: "none", upcomingTokens: [1] });
  const started = await consultation(c.staff,c,"start_break",{hospitalWide:false});
  expect(started).toMatchObject({state:"started"});
  expect(await display()).toMatchObject({ breakState: "active", upcomingTokens: [1] });
  expect(await consultation(c.staff,c,"read")).toMatchObject({ admissionPaused: true });
  expect(await track(customer)).toMatchObject({visits:[{estimate:{position:1,earliest:null,latest:null}}]});
  expect(await consultation(c.staff,c,"end_break",{hospitalWide:false,restrictionId:started!.id,version:1})).toMatchObject({state:"ended"});
  expect(await display()).toMatchObject({ breakState: "none", upcomingTokens: [1] });
}, 30000);

it("Phase 7H pauses new intake when monitored facility contact is uncertain and resumes on signed refresh", async () => {
  const c = await clinic();
  queueDesk(c);
  const existing = await deskBook(c,(await registerDesk(c,"Synthetic retained visit"))!.id);
  expect(existing).toMatchObject({state:"confirmed",token:1});
  expect(await consultation(c.staff,c,"read")).toMatchObject({disrupted:false,waitingCount:1});
  sql(`update ocais_private.queue_signals set observed_at=now()-interval '70 seconds' where hospital_id=${q(c.hospitalId)}`);
  expect(await reserve(await patient(),c)).toMatchObject({state:"unavailable"});
  expect(sql(`select count(*) from ocais_private.queue_disruptions where hospital_id=${q(c.hospitalId)}`)).toBe("0");
  expect(await consultation(c.staff,c,"read")).toMatchObject({disrupted:false,waitingCount:1});
  expect(await reserve(await patient(),c)).toMatchObject({state:"reserved"});
  expect(sql(`select state||':'||token_number from public.appointments where id=${q(existing!.appointmentId!)}`)).toBe("BOOKED:1");
}, 30000);

it("Phase 7I binds one payment obligation to an authorized reservation and recovers a duplicate request", async () => {
  const c = await clinic(), customer = await patient(true), outsider = await patient();
  const reservation = await reserve(customer,c);
  const invoke = async (actor: Actor, action: string, input: object = {}) => {
    const {data,error}=await db.rpc("phase7i_payment" as "phase7e_booking",{
      p_actor:actor.token,p_input:{action,fixtureKey:fixture,request:randomUUID(),...input},
    });
    expect(error).toBeNull();
    return data;
  };
  const input={reservationId:reservation!.id,method:"upi"};
  expect(await invoke(outsider,"start",input)).toBeNull();
  expect(await invoke(customer,"start",{...input,fixtureKey:"invalid"})).toBeNull();
  const [first,second]=await Promise.all([invoke(customer,"start",input),invoke({...customer,token:customer.alternateToken!},"start",input)]);
  expect(first).toMatchObject({state:"pending",amountPaise:2000,currency:"INR"});
  expect(second).toEqual(first);
  expect(await invoke(customer,"status",{reservationId:reservation!.id})).toEqual(first);
  expect(await invoke(outsider,"status",{reservationId:reservation!.id})).toBeNull();
}, 30000);

async function financePayment(actor: Actor, action: string, input: object = {}) {
  const {data,error}=await db.rpc("phase7i_payment", {
    p_actor:actor.token,p_input:{action,fixtureKey:fixture,request:randomUUID(),...input},
  });
  expect(error).toBeNull();
  return data as {id:string; attemptId:string; orderRef:string; state:string; appointmentId?:string; receipt?:Record<string,unknown>} | null;
}

async function providerEvent(attempt: NonNullable<Awaited<ReturnType<typeof financePayment>>>, attrs: object = {},
  eventId=randomUUID(), signatureOverride?: string) {
  const body=JSON.stringify({attemptId:attempt.attemptId, orderRef:attempt.orderRef, merchant:"ocais-local-fixture",
    environment:"synthetic", currency:"INR", status:"captured", amountPaise:2000, paymentRef:randomUUID(),...attrs});
  const signature=signatureOverride ?? createHmac("sha256",fixture).update(body).digest("hex");
  const {data,error}=await db.rpc("phase7i_provider_event",{p_body:body,p_signature:signature,p_event_id:eventId,p_fixture_key:fixture});
  expect(error).toBeNull();
  return data;
}

it("Phase 7I verifies callback identity and atomically posts one fulfilment plus separately held duplicate funds",async()=>{
  const c=await clinic(),customer=await patient(),outsider=await patient();
  const r=await reserve(customer,c);
  const intent=await financePayment(customer,"start",{reservationId:r!.id,method:"qr"});
  expect(intent).toMatchObject({state:"pending",orderRef:expect.any(String)});
  const orphanRef=randomUUID(),orphanOrder=randomUUID();
  expect(await providerEvent(intent!,{paymentRef:orphanRef,orderRef:orphanOrder})).toMatchObject({state:"reconcile"});
  expect(await providerEvent(intent!,{paymentRef:orphanRef,orderRef:orphanOrder})).toMatchObject({state:"reconcile"});
  expect(sql(`select count(*) from ocais_private.payment_unmatched where payment_ref=${q(orphanRef)}`)).toBe("1");
  expect(sql(`select count(*) from ocais_private.finance_journals j join ocais_private.payment_unmatched u on u.id=j.source_id
    where u.payment_ref=${q(orphanRef)} and j.hospital_id is null`)).toBe("1");
  const paymentRef=randomUUID(),eventId=randomUUID();
  expect(await providerEvent(intent!,{paymentRef},eventId,"0".repeat(64))).toBeNull();
  expect(await providerEvent(intent!,{merchant:"wrong",paymentRef})).toMatchObject({state:"reconcile"});
  expect(await providerEvent(intent!,{environment:"live",paymentRef})).toMatchObject({state:"reconcile"});
  expect(await providerEvent(intent!,{currency:"USD",paymentRef})).toMatchObject({state:"reconcile"});
  expect(await providerEvent(intent!,{attemptId:randomUUID(),paymentRef})).toMatchObject({state:"reconcile"});
  const results=await Promise.all([providerEvent(intent!,{paymentRef},eventId),providerEvent(intent!,{paymentRef},eventId)]);
  expect(results[0]).toEqual(results[1]);
  expect(results[0]).toMatchObject({state:"confirmed",receipt:{token:1,amountPaise:2000,environment:"synthetic"}});
  expect(await providerEvent(intent!,{status:"no_debit",paymentRef})).toMatchObject({state:"confirmed"});
  expect(await providerEvent(intent!,{paymentRef:randomUUID()})).toMatchObject({state:"reconcile"});
  const recovered=await financePayment(customer,"status",{intentId:intent!.id});
  expect(recovered).toMatchObject({state:"confirmed"});
  expect(await financePayment(outsider,"receipt",{intentId:intent!.id})).toBeNull();
  expect(await financePayment(customer,"receipt",{intentId:intent!.id})).toEqual(recovered!.receipt);
  expect(sql(`select count(*) from ocais_private.payment_fulfilments where intent_id=${q(intent!.id)}`)).toBe("1");
  expect(sql(`select count(*) from ocais_private.payment_captures where attempt_id=${q(intent!.attemptId)}`)).toBe("2");
  expect(sql(`select sum(p.debit-p.credit) from ocais_private.finance_postings p join ocais_private.finance_journals j on j.id=p.journal_id
    where j.hospital_id=${q(c.hospitalId)}`)).toBe("0");
  expect(sql(`select sum(p.credit-p.debit) from ocais_private.finance_postings p join ocais_private.finance_journals j on j.id=p.journal_id
    where j.hospital_id=${q(c.hospitalId)} and p.account='unapplied'`)).toBe("2000");
  expect(sql(`select count(*) from ocais_private.payment_entitlements where intent_id=${q(intent!.id)}`)).toBe("1");
},30000);

it("Phase 7I records wrong amount and late capture without allocating a visit",async()=>{
  const c=await clinic(),customer=await patient();
  const r=await reserve(customer,c);
  const intent=await financePayment(customer,"start",{reservationId:r!.id,method:"upi"});
  expect(await providerEvent(intent!,{amountPaise:1900})).toMatchObject({state:"reconcile"});
  sql(`update ocais_private.booking_reservations set expires_at=now()-interval '1 second' where id=${q(r!.id)}`);
  expect(await providerEvent(intent!,{})).toMatchObject({state:"reconcile"});
  expect(sql(`select count(*) from public.appointments where booking_reservation_id=${q(r!.id)}`)).toBe("0");
  expect(sql(`select count(*) from ocais_private.payment_captures where attempt_id=${q(intent!.attemptId)}`)).toBe("2");
  expect(sql(`select count(*) from ocais_private.payment_cases where intent_id=${q(intent!.id)}`)).toBe("2");
},30000);

it("Phase 7I cash upgrades preserve token and deny a revoked collector or uncertain digital attempt",async()=>{
  const c=await clinic();
  const regular=await deskBook(c,(await registerDesk(c,"Synthetic finance upgrade"))!.id);
  const visitId=regular!.appointmentId!;
  queueDesk(c);
  const first=await financePayment(c.staff,"start",{visitId,consent:true,method:"qr"});
  expect(first).toMatchObject({state:"pending"});
  expect(await providerEvent(first!,{status:"uncertain"})).toMatchObject({state:"uncertain"});
  expect(await financePayment(c.staff,"start",{visitId,consent:true,method:"cash"})).toMatchObject({method:"qr",state:"uncertain"});
  expect(await financePayment(c.staff,"cash_confirm",{intentId:first!.id,cashReceived:true})).toBeNull();
  expect(await providerEvent(first!,{status:"no_debit"})).toMatchObject({state:"no_debit"});
  expect(sql(`select count(*) from ocais_private.payment_entitlements where intent_id=${q(first!.id)}`)).toBe("0");
  expect(sql(`select count(*) from ocais_private.payment_fulfilments where intent_id=${q(first!.id)}`)).toBe("0");
  const cash=await financePayment(c.staff,"start",{visitId,consent:true,method:"cash"});
  expect(cash).toMatchObject({method:"cash",state:"pending"});
  sql(`insert into ocais_private.desk_cash_hospitals(hospital_id,expires_at) values(${q(c.hospitalId)},now()+interval '1 hour');
    insert into ocais_private.desk_cash_collectors(hospital_id,actor,expires_at,revoked_at)
      values(${q(c.hospitalId)},${q(c.staff.id)},now()+interval '1 hour',now())`);
  expect(await financePayment(c.staff,"cash_confirm",{intentId:cash!.id,cashReceived:true})).toBeNull();
  sql(`update ocais_private.desk_cash_collectors set revoked_at=null where hospital_id=${q(c.hospitalId)} and actor=${q(c.staff.id)}`);
  const verified=await financePayment(c.staff,"cash_confirm",{intentId:cash!.id,cashReceived:true});
  expect(verified).toMatchObject({state:"confirmed",appointmentId:visitId,receipt:{token:1,method:"cash"}});
  expect(await financePayment(c.staff,"cash_confirm",{intentId:cash!.id,cashReceived:true})).toEqual(verified);
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe("1");
  expect(sql(`select count(*) from ocais_private.payment_fulfilments where intent_id=${q(cash!.id)}`)).toBe("1");
  const reportActor=await financeOperator();
  expect(await reporting(reportActor,"admin",{kind:"finance",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({
    data:{capturedCashPaise:2000,accruedServicePaise:2000,paidUpgrades:1,paidOnline:0,paidWalkIn:0},
  });
  expect(await reporting(c.staff,"hospital",{kind:"finance",period:"daily",anchor:c.day})).toMatchObject({data:{capturedCashPaise:2000,cashCollections:1}});
  const other=await clinic();queueDesk(other);
  expect(await financePayment(other.staff,"status",{intentId:cash!.id})).toBeNull();
  const captured=sql(`select capture_id from ocais_private.payment_fulfilments where intent_id=${q(cash!.id)}`);
  const [maker,checker]=await Promise.all([financeOperator(),financeOperator()]);
  async function remit(actor:{token:string},action:string,input:object) {
    const {data,error}=await db.rpc("phase7i_finance",{p_actor:actor.token,p_input:{action,request:randomUUID(),fixtureKey:fixture,...input}});
    expect(error).toBeNull();return data as {id:string;state:string}|null;
  }
  const remittance={captureId:captured,kind:"remittance",reference:randomUUID(),amountPaise:1800,evidence:"Synthetic bank collection"};
  const proposal=await remit(maker,"propose",remittance);
  expect(await remit(checker,"approve",{proposalId:proposal!.id})).toMatchObject({state:"approved"});
  expect(await remit(maker,"propose",{...remittance})).toBeNull();
  const excessive=await remit(maker,"propose",{...remittance,reference:randomUUID(),amountPaise:201});
  expect(await remit(checker,"approve",{proposalId:excessive!.id})).toBeNull();
  expect(()=>sql(`update ocais_private.finance_postings set debit=0 where journal_id in
    (select id from ocais_private.finance_journals where hospital_id=${q(c.hospitalId)})`)).toThrow();
  expect(()=>sql(`insert into ocais_private.finance_journals(hospital_id,source_id,purpose)
    values(${q(c.hospitalId)},gen_random_uuid(),'unbalanced')`)).toThrow();
},30000);

async function financeOperator() {
  const id=randomUUID(),person=randomUUID(),mapping=randomUUID(),epoch=randomUUID(),token=randomBytes(32).toString("hex");
  const email="admin-"+id+"@staff.ocais.invalid",password=randomBytes(32).toString("hex");
  const created=await db.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{ocais_reserved:"v1"}});
  expect(created.error).toBeNull();
  const signed=await createClient(api,keys.ANON_KEY,options).auth.signInWithPassword({email,password});
  expect(signed.error).toBeNull();
  const {session_id:native}=JSON.parse(Buffer.from(signed.data.session!.access_token.split(".")[1],"base64url").toString());
  sql(`insert into public.platform_operators(id,auth_user_id,password_hash,epoch)
      values(${q(id)},${q(created.data.user!.id)},'fixture',${q(epoch)});
    insert into public.auth_factors(id,portal,account_id,encrypted_secret,last_step)
      values(gen_random_uuid(),'admin',${q(id)},'synthetic',0);
    insert into ocais_private.verified_operators(id,person_id,operator_id,ready_at)
      values(${q(mapping)},${q(person)},${q(id)},now());
    insert into ocais_private.privileged_delegations(operator_mapping,capability)
      select ${q(mapping)},capability from unnest(array['finance_request','finance_review','finance_read']) capability;
    insert into public.app_sessions(token_hash,identity,expires_at,operator_epoch,auth_session_id,last_active_at,assurance,portal,created_at)
      values(${q(token)},'{}',now()+interval '1 hour',${q(epoch)},${q(native)},now(),'mfa','admin',now())`);
  return {id,token,person};
}

it("Phase 7I requires independent settlement and exception review, prevents excessive allocations and recovers refunds",async()=>{
  const c=await clinic(),customer=await patient();
  const r=await reserve(customer,c);
  const intent=await financePayment(customer,"start",{reservationId:r!.id,method:"upi"});
  const paid=await providerEvent(intent!,{});
  expect(paid).toMatchObject({state:"confirmed"});
  const captureId=sql(`select capture_id from ocais_private.payment_fulfilments where intent_id=${q(intent!.id)}`);
  expect(await providerEvent(intent!,{})).toMatchObject({state:"reconcile"});
  // The patient's voluntary cancellation retains the verified service receipt.
  const receiptBefore = await financePayment(customer,"receipt",{intentId:intent!.id});
  expect(await call(customer,"cancel",{id:r!.id,acknowledged:true})).toMatchObject({state:"cancelled",token:1});
  expect(await financePayment(customer,"receipt",{intentId:intent!.id})).toEqual(receiptBefore);
  const duplicate=sql(`select c.id from ocais_private.payment_captures c where c.attempt_id=${q(intent!.attemptId)} and c.id<>${q(captureId)}`);
  const [maker,checker]=await Promise.all([financeOperator(),financeOperator()]);
  const finance=async(actor:{token:string},action:string,input:object={})=>{
    const {data,error}=await db.rpc("phase7i_finance",{p_actor:actor.token,p_input:{action,request:randomUUID(),fixtureKey:fixture,...input}});
    expect(error).toBeNull();return data as {id:string;state:string}|null;
  };
  const supportInput={captureId,kind:"hospital_disruption",request:randomUUID(),evidence:"Synthetic evidence reviewed by platform"};
  const support=await finance(maker,"case_open",supportInput);
  expect(support).toMatchObject({state:"recorded"});
  expect(await finance(maker,"case_open",supportInput)).toEqual(support);
  expect(await finance(maker,"case_assign",{caseId:support!.id})).toBeNull();
  expect(await finance(checker,"case_assign",{caseId:support!.id})).toMatchObject({state:"recorded"});
  expect(sql(`select assigned_to from ocais_private.payment_cases where id=${q(support!.id)}` )).toBe(checker.person);
  const settlement={captureId,kind:"settlement",reference:randomUUID(),amountPaise:1700,evidence:"Synthetic bank evidence"};
  const draft=await finance(maker,"propose",settlement);
  expect(draft).toMatchObject({state:"pending"});
  expect(await finance(maker,"approve",{proposalId:draft!.id})).toBeNull();
  expect(await finance(checker,"approve",{proposalId:draft!.id})).toMatchObject({state:"approved"});
  expect(await finance(maker,"propose",{...settlement,request:randomUUID()})).toBeNull();
  const extra=await finance(maker,"propose",{...settlement,reference:randomUUID(),amountPaise:400});
  expect(await finance(checker,"approve",{proposalId:extra!.id})).toBeNull();
  const correction=await finance(maker,"propose",{captureId:duplicate,kind:"refund",reference:randomUUID(),amountPaise:2000,evidence:"Synthetic duplicate capture"});
  expect(await finance(checker,"approve",{proposalId:correction!.id})).toMatchObject({state:"approved"});
  expect(await finance(checker,"refund_unknown",{proposalId:correction!.id})).toMatchObject({state:"refund_unknown"});
  const completed={proposalId:correction!.id,reference:randomUUID(),evidence:"Synthetic verified refund"};
  expect(await finance(checker,"refund_complete",completed)).toMatchObject({state:"refunded"});
  expect(await finance(checker,"refund_complete",completed)).toMatchObject({state:"refunded"});
  expect(sql(`select count(*) from ocais_private.finance_refund_results where proposal_id=${q(correction!.id)}`)).toBe("1");
  expect(await reporting(checker,"admin",{kind:"finance",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({
    data:{capturedUpiPaise:4000,accruedServicePaise:2000,settledProviderPaise:1700,completedRefundPaise:2000,refundObligationsPaise:0},
  });
  expect(sql(`select sum(p.debit-p.credit) from ocais_private.finance_postings p join ocais_private.finance_journals j on j.id=p.journal_id
    where j.hospital_id=${q(c.hospitalId)}`)).toBe("0");
},30000);


it("Phase 7I.1 separates ordinary simulation from retired payment authorizations", async () => {
  const c=await clinic(), customer=await patient();
  const claim=await reserve(customer,c);
  const appKey=randomBytes(32).toString("hex");
  sql(`insert into ocais_private.booking_synthetic_keys values(extensions.digest(${q(appKey)},'sha256'),now()+interval '10 minutes')`);
  expect(await evidence(customer,claim!.id,appKey)).toBe(false);
  const subject=await registerDesk(c,"Synthetic alternate payment denial");
  const deskClaim=await deskBook(c,subject!.id,{paid:true,fixtureKey:appKey});
  expect(deskClaim).toMatchObject({state:"reserved"});
  expect(await reception(c.staff,"pay_online",{reservationId:deskClaim!.id,fixtureKey:appKey})).toBeNull();
  expect(await call(customer,"confirm",{id:claim!.id,fixtureKey:appKey})).toMatchObject({state:"payment_pending"});
  expect(()=>sql(`select ocais_private.payment_allocate(r) from ocais_private.booking_reservations r where id=${q(claim!.id)}`)).toThrow(/23514/);
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe("0");
  expect(await deskBook(c,(await registerDesk(c,"Synthetic free visit"))!.id)).toMatchObject({state:"confirmed",token:1});
},30000);

async function correctiveFinance(actor:{token:string},action:string,input:object={}) {
  const {data,error}=await db.rpc("phase7i_finance",{p_actor:actor.token,p_input:{action,request:randomUUID(),fixtureKey:fixture,...input}});
  expect(error).toBeNull();
  return data as {id:string;state:string;unmatched?:Array<{id:string;payment_ref:string;state:string}>}|null;
}

it("Phase 7I.1 independently associates signed late order evidence and posts the capture once", async () => {
  const c=await clinic(), customer=await patient();
  const reservation=await reserve(customer,c);
  const attempt=await financePayment(customer,"start",{reservationId:reservation!.id,method:"qr"});
  const paymentRef=randomUUID();
  expect(await providerEvent(attempt!,{orderRef:randomUUID(),paymentRef})).toMatchObject({state:"reconcile"});
  const id=sql(`select id from ocais_private.payment_unmatched where payment_ref=${q(paymentRef)}`);
  const [maker,checker]=await Promise.all([financeOperator(),financeOperator()]);
  expect(await reporting(checker,"admin",{kind:"finance",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({data:{capturedUpiPaise:0,accruedServicePaise:0}});
  expect(await correctiveFinance(maker,"unmatched_propose",{unmatchedId:id,evidence:"No confirmed order yet"})).toBeNull();
  expect(await providerEvent(attempt!,{paymentRef})).toMatchObject({state:"reconcile"});
  const proposalInput={unmatchedId:id,request:randomUUID(),evidence:"Signed matching order identity"};
  const proposal=await correctiveFinance(maker,"unmatched_propose",proposalInput);
  expect(proposal).toMatchObject({id,state:"reviewed"});
  expect(await correctiveFinance(maker,"unmatched_propose",proposalInput)).toEqual(proposal);
  expect(await correctiveFinance(maker,"unmatched_propose",{...proposalInput,evidence:"Conflicting evidence"})).toBeNull();
  expect(await correctiveFinance(maker,"unmatched_approve",{unmatchedId:id})).toBeNull();
  const approval={request:randomUUID(),unmatchedId:id};
  const [first,second]=await Promise.all([
    correctiveFinance(checker,"unmatched_approve",approval),correctiveFinance(checker,"unmatched_approve",approval),
  ]);
  expect(first).toMatchObject({id,state:"resolved_fulfilled"});
  expect(second).toEqual(first);
  expect(await correctiveFinance(checker,"unmatched_approve",{...approval,unmatchedId:randomUUID()})).toBeNull();
  expect(await financePayment(customer,"status",{intentId:attempt!.id})).toMatchObject({state:"confirmed"});
  expect(sql(`select count(*) from ocais_private.payment_captures where payment_ref=${q(paymentRef)}`)).toBe("1");
  expect(sql(`select count(*) from ocais_private.finance_journals where source_id=${q(id)}`)).toBe("2");
  expect(await providerEvent(attempt!,{paymentRef})).toMatchObject({state:"confirmed"});
  expect(sql(`select count(*) from ocais_private.payment_fulfilments where intent_id=${q(attempt!.id)}`)).toBe("1");
  expect(await reporting(checker,"admin",{kind:"finance",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({data:{capturedUpiPaise:2000,accruedServicePaise:2000,paidOnline:1}});
},30000);


it("Phase 7I.1 retains expired matched funds in suspense and rejects revoked approval replay", async () => {
  const c=await clinic(), customer=await patient();
  const reservation=await reserve(customer,c);
  const attempt=await financePayment(customer,"start",{reservationId:reservation!.id,method:"qr"});
  const paymentRef=randomUUID();
  expect(await providerEvent(attempt!,{orderRef:randomUUID(),paymentRef})).toMatchObject({state:"reconcile"});
  expect(await providerEvent(attempt!,{paymentRef})).toMatchObject({state:"reconcile"});
  const id=sql(`select id from ocais_private.payment_unmatched where payment_ref=${q(paymentRef)}`);
  sql(`update ocais_private.booking_reservations set expires_at=now()-interval '1 second' where id=${q(reservation!.id)}`);
  const [maker,checker]=await Promise.all([financeOperator(),financeOperator()]);
  expect(await correctiveFinance(maker,"unmatched_propose",{unmatchedId:id,evidence:"Signed matching order identity"})).toMatchObject({state:"reviewed"});
  const approval={request:randomUUID(),unmatchedId:id};
  expect(await correctiveFinance(checker,"unmatched_approve",approval)).toMatchObject({state:"resolved_suspense"});
  expect(await correctiveFinance(checker,"unmatched_approve",{unmatchedId:id})).toMatchObject({state:"resolved_suspense"});
  expect(sql(`select count(*) from public.appointments where hospital_id=${q(c.hospitalId)}`)).toBe("0");
  expect(sql(`select count(*) from ocais_private.payment_cases where intent_id=${q(attempt!.id)}
    and category='unapplied_capture' and status='open'`)).toBe("1");
  const report=await correctiveFinance(maker,"read");
  expect(report?.unmatched).toContainEqual(expect.objectContaining({id,state:"resolved_suspense"}));
  sql(`update ocais_private.privileged_delegations set revoked_at=now() where capability='finance_review'
    and operator_mapping in (select id from ocais_private.verified_operators where operator_id=${q(checker.id)})`);
  expect(await correctiveFinance(checker,"unmatched_approve",approval)).toBeNull();
},30000);

it("Phase 7J persists one authorized inbox notification per verified booking and payment",async()=>{
  const c=await clinic(),customer=await patient(),outsider=await patient();
  const claim=await reserve(customer,c);
  const payment=await financePayment(customer,"start",{reservationId:claim!.id,method:"qr"});
  const ref=randomUUID();
  expect(await providerEvent(payment!,{paymentRef:ref})).toMatchObject({state:"confirmed"});
  expect(await providerEvent(payment!,{paymentRef:ref})).toMatchObject({state:"confirmed"});
  const invoke=async(actor:Actor,input:object)=>{
    const {data,error}=await db.rpc("phase7j_notifications",{p_actor:actor.token,p_input:input});
    expect(error).toBeNull();return data as {items:Array<{id:string;category:string;read:boolean}>;unread:number};
  };
  const first=await invoke(customer,{action:"read"});
  expect(first.items.map(item=>item.category).sort()).toEqual(["booking_confirmed","next","payment_verified"]);
  expect((await invoke(customer,{action:"read"})).items).toEqual(first.items);
  expect((await invoke(outsider,{action:"read"})).items).toEqual([]);
  expect((await invoke(customer,{action:"mark_all"})).unread).toBe(0);
},30000);

it("Phase 7J preserves callback identity, concurrency, retries and cost evidence",async()=>{
  const c=await clinic(),customer=await patient();
  const claim=await reserve(customer,c);
  const payment=await financePayment(customer,"start",{reservationId:claim!.id,method:"qr"});
  const paid=await providerEvent(payment!,{});
  expect(paid).toMatchObject({state:"confirmed"});
  const visit=sql(`select appointment_id from ocais_private.payment_fulfilments where intent_id=${q(payment!.id)}`);
  sql(`insert into ocais_private.queue_disruptions(hospital_id,started_at,actor) values(${q(c.hospitalId)},now(),${q(c.staff.id)})`);
  const event=sql(`select id from ocais_private.notification_events where appointment_id=${q(visit)} and category='disruption'`);
  const invoke=async(input:object)=>{
    const {data,error}=await db.rpc("phase7j_delivery",{p_fixture_key:fixture,p_input:input});
    expect(error).toBeNull();return data as {jobId:string;attemptId:string;state:string}|null;
  };
  const claims=await Promise.all([invoke({action:"claim",eventId:event}),invoke({action:"claim",eventId:event})]);
  const captured=claims.find(Boolean)!;
  expect(claims.filter(Boolean)).toHaveLength(1);
  const body=JSON.stringify({attemptId:captured.attemptId,eventRef:randomUUID(),outcome:"delivered",costPaise:3,segments:0});
  expect(await invoke({action:"callback",body,signature:"0".repeat(64)})).toBeNull();
  const evidence={action:"callback",body,signature:createHmac("sha256",fixture).update(body).digest("hex")};
  expect(await invoke(evidence)).toMatchObject({state:"delivered"});
  expect(await invoke(evidence)).toMatchObject({state:"delivered"});
  expect(sql(`select sum(cost_paise) from ocais_private.notification_delivery_evidence where attempt_id=${q(captured.attemptId)}`)).toBe("3");
  const reportActor=await financeOperator();
  sql("insert into ocais_private.privileged_delegations(operator_mapping,capability) select id,'notification_read' from ocais_private.verified_operators where operator_id="+q(reportActor.id));
  expect(await reporting(reportActor,"admin",{kind:"notifications",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({
    data:{paidSyntheticPaise:3,channels:[{channel:"push",submitted:1,delivered:1,syntheticPaise:3}]},
  });
},30000);

it("Phase 7J bounds transient retries, recovers unknown outcomes and escalates essential fallback",async()=>{
  const c=await clinic(),customer=await patient();
  const claim=await reserve(customer,c);
  const payment=await financePayment(customer,"start",{reservationId:claim!.id,method:"qr"});
  expect(await providerEvent(payment!,{})).toMatchObject({state:"confirmed"});
  const visit=sql(`select appointment_id from ocais_private.payment_fulfilments where intent_id=${q(payment!.id)}`);
  sql(`insert into ocais_private.queue_disruptions(hospital_id,started_at,actor) values(${q(c.hospitalId)},now(),${q(c.staff.id)})`);
  const event=sql(`select id from ocais_private.notification_events where appointment_id=${q(visit)} and category='disruption'`);
  const invoke=async(input:object)=>{
    const {data,error}=await db.rpc("phase7j_delivery",{p_fixture_key:fixture,p_input:input});
    expect(error).toBeNull();return data as {jobId:string;attemptId:string;channel:string;state:string}|null;
  };
  const callback=(attemptId:string,outcome:string)=>{
    const body=JSON.stringify({attemptId,eventRef:randomUUID(),outcome,costPaise:outcome==="unknown"?0:3,segments:0});
    return invoke({action:"callback",body,signature:createHmac("sha256",fixture).update(body).digest("hex")});
  };
  const first=await invoke({action:"claim",eventId:event});
  expect(first?.channel).toBe("push");
  expect(await callback(first!.attemptId,"unknown")).toMatchObject({state:"unknown"});
  expect(await invoke({action:"claim",eventId:event})).toBeNull();
  expect(await callback(first!.attemptId,"transient")).toMatchObject({state:"pending"});
  for(let retry=1;retry<=3;retry++){
    sql(`update ocais_private.notification_jobs set due_at=now()-interval '1 second' where id=${q(first!.jobId)}`);
    const attempt=await invoke({action:"claim",eventId:event});
    expect(attempt?.jobId).toBe(first!.jobId);
    expect(await callback(attempt!.attemptId,"transient")).toMatchObject({state:retry===3?"failed":"pending"});
  }
  const wa=await invoke({action:"claim",eventId:event});
  expect(wa?.channel).toBe("whatsapp");
  expect(await callback(wa!.attemptId,"permanent")).toMatchObject({state:"failed"});
  const sms=await invoke({action:"claim",eventId:event});
  expect(sms?.channel).toBe("sms");
  expect(await callback(sms!.attemptId,"permanent")).toMatchObject({state:"failed"});
  expect(await invoke({action:"claim",eventId:event})).toBeNull();
  expect(sql(`select count(*) from ocais_private.notification_escalations where event_id=${q(event)}`)).toBe("1");
  const reportActor=await financeOperator();
  sql("insert into ocais_private.privileged_delegations(operator_mapping,capability) select id,'notification_read' from ocais_private.verified_operators where operator_id="+q(reportActor.id));
  expect(sql("select string_agg(category,',' order by category) from ocais_private.notification_events where hospital_id="+q(c.hospitalId))).toBe("booking_confirmed,disruption,next,payment_verified");
  expect(await reporting(reportActor,"admin",{kind:"notifications",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({
    data:{logical:4,paidSyntheticPaise:18,escalated:1,channels:[
      {channel:"push",submitted:4,retries:3,syntheticPaise:12}, {channel:"sms",submitted:1,syntheticPaise:3}, {channel:"whatsapp",submitted:1,syntheticPaise:3},
    ]},
  });
},30000);

it("Phase 7J protects subscription scope and delivers essential disruption without payment",async()=>{
  const c=await clinic(),customer=await patient(),otherCustomer=await patient();
  const grant=await patientReception(customer,"grant",{hospitalId:c.hospitalId,consent:true});
  const visit=await reception(c.staff,"book",{doctorId:c.doctorId,consentId:grant!.id,physical:true,present:true,paid:false});
  expect(visit).toMatchObject({state:"confirmed"});
  const visitId=visit!.appointmentId!;
  const invoke=async(actor:Actor,input:object)=>{
    const {data,error}=await db.rpc("phase7j_notifications",{p_actor:actor.token,p_input:input});
    expect(error).toBeNull();return data as {items:Array<{category:string}>;unread:number}|null;
  };
  expect(await invoke(customer,{action:"travel",visitId,journeyMinutes:20,bufferMinutes:20})).toBeNull();
  const prefs={action:"preferences",language:"mr",routine:false,push:true};
  const unconsented={action:"subscribe",deviceId:randomUUID(),endpoint:"https://push.invalid/"+randomUUID(),publicKey:"a".repeat(32),authKey:"b".repeat(20)};
  expect(await invoke(customer,unconsented)).toBeNull();
  await invoke(customer,prefs);
  await invoke(otherCustomer,prefs);
  const subscription={action:"subscribe",deviceId:randomUUID(),endpoint:"https://push.invalid/"+randomUUID(),publicKey:"a".repeat(32),authKey:"b".repeat(20)};
  expect(await invoke(customer,subscription)).not.toBeNull();
  expect(await invoke(otherCustomer,subscription)).toBeNull();
  expect(await invoke(customer,{action:"unsubscribe",deviceId:subscription.deviceId})).not.toBeNull();
  expect(sql(`select retired_at is not null from ocais_private.notification_subscriptions where patient_id=${q(customer.id)}`)).toBe("t");
  sql(`insert into ocais_private.queue_disruptions(hospital_id,started_at,actor) values(${q(c.hospitalId)},now(),${q(c.staff.id)})`);
  const inbox=await invoke(customer,{action:"read"});
  expect(inbox?.items.map(item=>item.category)).toEqual(["disruption"]);
  expect((await invoke(otherCustomer,{action:"read"}))?.items).toEqual([]);
},30000);

it("Phase 7J rejects expired delivery and forged callback credentials",async()=>{
  const c=await clinic(),customer=await patient();
  const claim=await reserve(customer,c);
  const payment=await financePayment(customer,"start",{reservationId:claim!.id,method:"qr"});
  expect(await providerEvent(payment!,{})).toMatchObject({state:"confirmed"});
  const visit=sql(`select appointment_id from ocais_private.payment_fulfilments where intent_id=${q(payment!.id)}`);
  sql(`insert into ocais_private.queue_disruptions(hospital_id,started_at,actor) values(${q(c.hospitalId)},now(),${q(c.staff.id)})`);
  const event=sql(`select id from ocais_private.notification_events where appointment_id=${q(visit)} and category='disruption'`);
  sql(`update ocais_private.notification_events set due_at=now()-interval '2 minutes',expires_at=now()-interval '1 minute' where id=${q(event)}`);
  const {data,error}=await db.rpc("phase7j_delivery",{p_fixture_key:fixture,p_input:{action:"claim",eventId:event}});
  expect(error).toBeNull();expect(data).toBeNull();
  expect(sql(`select state from ocais_private.notification_jobs where event_id=${q(event)} and channel='push'`)).toBe("expired");
  const {data:denied,error:authError}=await db.rpc("phase7j_delivery",{p_fixture_key:"0".repeat(64),p_input:{action:"claim"}});
  expect(authError).toBeNull();expect(denied).toBeNull();
},30000);

it("Phase 7J coalesces pending travel schedules and suppresses them on verified arrival",async()=>{
  const c=await clinic(),customer=await patient();
  const claim=await reserve(customer,c);
  const payment=await financePayment(customer,"start",{reservationId:claim!.id,method:"qr"});
  expect(await providerEvent(payment!,{})).toMatchObject({state:"confirmed"});
  const visit=sql(`select appointment_id from ocais_private.payment_fulfilments where intent_id=${q(payment!.id)}`);
  const invoke=async(input:object)=>{
    const {data,error}=await db.rpc("phase7j_notifications",{p_actor:customer.token,p_input:input});
    expect(error).toBeNull();return data;
  };
  sql(`update public.doctors set delay_minutes=60 where id=${q(c.doctorId)}`);
  expect(await invoke({action:"travel",visitId:visit,journeyMinutes:10,bufferMinutes:20})).not.toBeNull();
  const schedule=()=>sql(`select count(*)||':'||count(distinct id)||':'||round(extract(epoch from(max(due_at)-min(due_at)))/60)
    from ocais_private.notification_events where appointment_id=${q(visit)} and category in ('prepare','depart')`);
  expect(schedule()).toBe("2:2:10");
  const old=sql(`select due_at from ocais_private.notification_events where appointment_id=${q(visit)} and category='depart'`);
  sql(`update public.doctors set delay_minutes=90 where id=${q(c.doctorId)}`);
  await invoke({action:"read"});
  expect(sql(`select (due_at>${q(old)}::timestamptz+interval '25 minutes')::text from ocais_private.notification_events
    where appointment_id=${q(visit)} and category='depart'`)).toBe("true");
  expect(schedule()).toBe("2:2:10");
  // Arrival is recorded by the existing signed reception authority.
  expect(await reception(c.staff,"manual_arrival",{visitId:visit,present:true})).not.toBeNull();
  await invoke({action:"read"});
  expect(sql(`select count(*) from ocais_private.notification_events where appointment_id=${q(visit)}
    and category in ('prepare','depart') and suppressed_at is not null`)).toBe("2");
},30000);

it("Phase 7J revokes delegated patient notifications without affecting the beneficiary inbox",async()=>{
  const c=await clinic(),delegate=await patient(),member=await patient(),fam=randomUUID();
  sql(`insert into ocais_private.patient_family(id,owner,beneficiary,full_name,relationship,age,gender_response)
    values(${q(fam)},${q(delegate.id)},${q(member.id)},'Synthetic family','PARENT',30,'OTHER');
    insert into ocais_private.patient_purpose_consent(family_id,beneficiary,delegate,purpose,approved_at,expires_at,digest)
    values(${q(fam)},${q(member.id)},${q(delegate.id)},'booking',now(),now()+interval '1 hour',
    replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''))`);
  const claim=await reserve(delegate,c,{familyId:fam});
  expect(claim).toMatchObject({state:"reserved"});
  const payment=await financePayment(delegate,"start",{reservationId:claim!.id,method:"qr"});
  expect(await providerEvent(payment!,{})).toMatchObject({state:"confirmed"});
  const inbox=async(actor:Actor)=>{
    const {data,error}=await db.rpc("phase7j_notifications",{p_actor:actor.token,p_input:{action:"read"}});
    expect(error).toBeNull();return (data as {items:Array<{category:string}>}).items.map(item=>item.category);
  };
  expect(await inbox(delegate)).toContain("booking_confirmed");
  expect(await inbox(member)).toContain("booking_confirmed");
  sql(`update ocais_private.patient_purpose_consent set revoked_at=now() where family_id=${q(fam)}`);
  expect(await inbox(delegate)).not.toContain("booking_confirmed");
  expect(await inbox(member)).toContain("booking_confirmed");
},30000);

it("Phase 7K honors half-open hospital-local reporting periods and missing observations", () => {
  const interval = (period: string, anchor: string, start = "null", end = "null") => sql(
    "select first_day||'/'||last_day_exclusive||'/'||starts_at from ocais_private.report_period(" +
    [q(period),q(anchor),start,end,q("Asia/Kolkata")].join(",") + ")"
  );
  expect(interval("daily","2024-02-29")).toBe("2024-02-29/2024-03-01/2024-02-28 18:30:00+00");
  expect(interval("weekly","2024-02-29")).toMatch(/^2024-02-26\/2024-03-04\//u);
  expect(interval("monthly","2024-02-29")).toMatch(/^2024-02-01\/2024-03-01\//u);
  expect(interval("yearly","2024-02-29")).toMatch(/^2024-01-01\/2025-01-01\//u);
  expect(interval("custom","2024-02-29",q("2024-02-29"),q("2024-02-29"))).toMatch(/^2024-02-29\/2024-03-01\//u);
  expect(interval("custom","2024-02-29",q("2024-03-01"),q("2024-02-29"))).toBe("");
  expect(JSON.parse(sql("select ocais_private.report_distribution(array[5,10,15,null]::numeric[],4)"))).toMatchObject({
    valid:3,missing:1,mean:10,median:10,p90:14,under15:2,from15To29:1,
  });
});

type ReportingActor = { token: string };
async function reporting(actor: ReportingActor, portal: "hospital" | "admin", input: Record<string,string>) {
  const {data,error}=await db.rpc("phase7k_report",{p_actor:actor.token,p_portal:portal,p_input:input});
  expect(error).toBeNull();
  return data;
}

it("Phase 7K scopes doctor and reception reports to separate signed actors and rejects tenant manipulation", async () => {
  const c=await clinic({spent:2});
  const doc=queueDoctor(c), reception=queueDesk(c);
  expect(await reporting(doc,"hospital",{period:"daily",anchor:c.day})).toMatchObject({
    scope:{role:"doctor",hospital:c.hospitalId,doctor:c.doctorId},
    data:{totals:{confirmed:2,active:0},prediction:{status:"insufficient_data"}},
  });
  expect(await reporting(reception,"hospital",{period:"daily",anchor:c.day})).toMatchObject({
    data:{totals:{visitsWithOwnActivity:0},durationMinutes:null,rush:null},
  });
  const appointment=await deskBook(c,(await registerDesk(c,"Phase 7K synthetic patient"))!.id);
  expect(appointment).toMatchObject({state:"confirmed"});
  expect(await reporting(reception,"hospital",{period:"daily",anchor:c.day})).toMatchObject({
    data:{totals:{visitsWithOwnActivity:1},durationMinutes:null},
  });
  expect(await reporting(doc,"hospital",{period:"daily",anchor:c.day,hospital:randomUUID()})).toBeNull();
  expect(await reporting(reception,"hospital",{period:"daily",anchor:c.day,doctor:c.doctorId})).toBeNull();
  expect(await reporting(doc,"hospital",{kind:"finance"})).toBeNull();
  expect(await reporting(reception,"hospital",{kind:"finance"})).toBeNull();
  expect(await reporting(owner,"hospital",{})).toBeNull();
  expect(await reporting(doc,"hospital",{period:"daily",anchor:c.day,start:c.day})).toBeNull();
  const empty=await reporting(doc,"hospital",{period:"daily",anchor:"1900-01-01"});
  expect(empty).toMatchObject({data:{totals:{confirmed:0},rush:null,durationMinutes:null}});
  expect(JSON.stringify(empty)).not.toMatch(/notes|prescription|patient_id|phone/u);
  expect(sql("select not has_function_privilege('authenticated','public.phase7k_report(text,text,jsonb)','EXECUTE')")).toBe("t");
},30000);

it("Phase 7K snapshots and deduplicates reports and reauthorizes export generation and downloads", async () => {
  const c=await clinic({spent:2});
  const doc=queueDoctor(c), reception=queueDesk(c);
  const req=randomUUID(), filters={kind:"operations",period:"daily",anchor:c.day};
  const action=async(actor:ReportingActor,input:Record<string,string|boolean|object>)=>{
    const {data,error}=await db.rpc("phase7k_export",{p_actor:actor.token,p_portal:"hospital",p_input:{localFixture:true,...input}});
    expect(error).toBeNull();return data as {id:string;status:string;snapshot?:object}|null;
  };
  sql("insert into ocais_private.reporting_policy(singleton,minimum_cohort,export_lifetime,environment) values(true,2,interval '1 minute','synthetic')");
  try {
    const payload={action:"request",request:req,filters,format:"xlsx",language:"mr"};
    expect(await action(doc,{...payload,localFixture:false})).toBeNull();
    const [first,second]=await Promise.all([action(doc,{...payload,localFixture:true}),action(doc,{...payload,localFixture:true})]);
    expect(first).toEqual(second);
    expect(first).toMatchObject({status:"requested"});
    expect(await action(doc,{...payload,format:"csv",localFixture:true})).toBeNull();
    expect(await action(doc,{action:"download",id:first!.id})).toBeNull();
    expect(await action(reception,{action:"generate",id:first!.id})).toBeNull();
    expect(await action(doc,{action:"generate",id:first!.id})).toMatchObject({status:"ready"});
    expect(await action(doc,{action:"download",id:first!.id})).toMatchObject({snapshot:{definition:"report-7k-v1"}});
    expect(await action(reception,{action:"download",id:first!.id})).toBeNull();
    sql("update ocais_private.report_exports set expires_at=now()-interval '1 second' where id="+q(first!.id));
    expect(await action(doc,{action:"download",id:first!.id})).toBeNull();
    const fresh=await action(doc,{...payload,request:randomUUID(),localFixture:true});
    expect(await action(doc,{action:"generate",id:fresh!.id})).toMatchObject({status:"ready"});
    sql("update ocais_private.staff_assignments set active=false where id="+q(c.assignment));
    expect(await action(doc,{action:"download",id:fresh!.id})).toBeNull();
  } finally {
    sql("delete from ocais_private.reporting_policy");
  }
},30000);

it("Phase 7K retains initial summary evidence and records a single late-fact restatement", async () => {
  const day="2024-02-29", c=await clinic({spent:1,historical:day});
  const summarize=()=>sql("select public.phase7k_summarize("+q(c.hospitalId)+",'daily',"+q(day)+")");
  expect(summarize()).toBe("1");
  expect(summarize()).toBe("1");
  sql("insert into ocais_private.queue_returns select id,1,"+q(c.staff.id)+",now(),nextval('ocais_private.queue_return_order') from public.appointments where hospital_id="+q(c.hospitalId));
  expect(summarize()).toBe("2");
  expect(summarize()).toBe("2");
  expect(sql("select string_agg(snapshot#>>'{totals,returnedVisits}',',' order by revision) from ocais_private.report_summary_versions where hospital_id="+q(c.hospitalId))).toBe("0,1");
},30000);

it("Phase 7L restates a closed daily summary once for late notification evidence", async () => {
  const day = "2024-02-29";
  const c = await clinic({ spent: 1, historical: day });
  const customer = await patient();
  const event = randomUUID(), job = randomUUID(), attempt = randomUUID();
  const historicalNoon = `(${q(day)}::date + time '12:00') at time zone
    (select timezone from public.hospitals where id=${q(c.hospitalId)})`;
  // Seed an isolated historical event and submitted attempt; the real callback arrives now.
  sql(`insert into ocais_private.notification_events(id,patient_id,hospital_id,category,occurrence,essential,due_at,expires_at,created_at)
    values(${q(event)},${q(customer.id)},${q(c.hospitalId)},'disruption',${q(event)},true,
      ${historicalNoon},now()+interval '1 hour',${historicalNoon});
    insert into ocais_private.notification_jobs(id,event_id,channel,state,language,attempts,due_at,claim_id,claimed_at)
    values(${q(job)},${q(event)},'push','claimed','en',1,${historicalNoon},${q(attempt)},now());
    insert into ocais_private.notification_attempts(id,job_id,sequence,created_at)
    values(${q(attempt)},${q(job)},1,${historicalNoon})`);
  const summarize = () => sql(`select public.phase7k_summarize(${q(c.hospitalId)},'daily',${q(day)})`);
  expect(summarize()).toBe("1");
  const body = JSON.stringify({ attemptId: attempt, eventRef: randomUUID(), outcome: "delivered", costPaise: 3, segments: 0 });
  const callback = { action: "callback", body, signature: createHmac("sha256", fixture).update(body).digest("hex") };
  const deliver = () => db.rpc("phase7j_delivery", { p_fixture_key: fixture, p_input: callback });
  const result = await deliver();
  expect(result.error).toBeNull();
  expect(result.data).toMatchObject({ state: "delivered" });
  expect(sql(`select count(*) from ocais_private.report_summary_dirty
    where hospital_id=${q(c.hospitalId)} and service_day=${q(day)}`)).toBe("1");
  expect(summarize()).toBe("2");
  expect((await deliver()).data).toEqual(result.data);
  expect(summarize()).toBe("2");
  expect(sql(`select string_agg(snapshot#>>'{notifications,channels,0,delivered}',',' order by revision)
    from ocais_private.report_summary_versions where hospital_id=${q(c.hospitalId)} and starts_on=${q(day)}`)).toBe("0,1");
  expect(sql(`select sum(cost_paise) from ocais_private.notification_delivery_evidence where attempt_id=${q(attempt)}`)).toBe("3");
}, 30000);

it("Phase 7K gates platform publishing and isolates tenant and portal audiences", async () => {
  const c=await clinic(), staff=queueDesk(c), otherClinic=await clinic(), otherStaff=queueDesk(otherClinic);
  const publisher=await financeOperator(), unapproved=await financeOperator();
  sql("insert into ocais_private.privileged_delegations(operator_mapping,capability) select id,'notice_publish' from ocais_private.verified_operators where operator_id="+q(publisher.id));
  const notice=async(actor:ReportingActor,portal:string,input:Record<string,string|string[]|object>)=>{
    const {data,error}=await db.rpc("phase7k_notices",{p_actor:actor.token,p_portal:portal,p_input:input});
    expect(error).toBeNull();return data;
  };
  const request=randomUUID(),payload={action:"draft",request,hospital:c.hospitalId,portals:["hospital"],
    translations:{en:"Synthetic maintenance",hi:"परीक्षण रखरखाव",mr:"चाचणी देखभाल"},
    startsAt:new Date(Date.now()-60000).toISOString(),expiresAt:new Date(Date.now()+60000).toISOString()};
  expect(await notice(unapproved,"admin",payload)).toBeNull();
  expect(await notice(staff,"hospital",payload)).toBeNull();
  const created=await notice(publisher,"admin",payload) as {id:string};
  expect(created).toMatchObject({hospital_id:c.hospitalId});
  expect(await notice(publisher,"admin",payload)).toEqual(created);
  const active={action:"active",language:"mr"};
  expect(await notice(staff,"hospital",active)).toEqual([]);
  expect(await notice(publisher,"admin",{action:"preview",id:created.id})).toEqual(created);
  const published=await notice(publisher,"admin",{action:"publish",id:created.id});
  expect(await notice(publisher,"admin",{action:"publish",id:created.id})).toEqual(published);
  expect(await notice(staff,"hospital",active)).toMatchObject([{message:payload.translations.mr}]);
  expect(await notice(otherStaff,"hospital",active)).toEqual([]);
  expect(await notice(owner,"patient",active)).toEqual([]);
  await notice(publisher,"admin",{action:"withdraw",id:created.id});
  expect(await notice(staff,"hospital",active)).toEqual([]);
  expect(sql("select count(*) from ocais_private.maintenance_notice_events where notice_id="+q(created.id))).toBe("3");
},40000);

it("Phase 7K reconciles countable demand, waiting samples, capacity and verified prediction error", async () => {
  const c=await clinic({spent:3}), doctor=queueDoctor(c);
  const appointmentIds=sql("select string_agg(id::text,',' order by token_number) from public.appointments where hospital_id="+q(c.hospitalId)).split(",");
  expect(appointmentIds).toHaveLength(3);
  const values=appointmentIds.map((id,index)=>"("+q(id)+",now()-interval '80 minutes','five_ahead',1,now()-interval '70 minutes',now()-interval '50 minutes','available',now()-interval '"+[60,55,40][index]+" minutes')").join(",");
  sql("insert into ocais_private.reporting_policy(singleton,minimum_cohort,prediction_milestone,environment) values(true,2,'five_ahead','synthetic')");
  try {
    sql("insert into ocais_private.report_prediction_observations values "+values);
    const report=await reporting(doctor,"hospital",{period:"daily",anchor:c.day});
    expect(report).toMatchObject({data:{totals:{confirmed:3,verifiedArrivals:0},
      rush:{bookingHour:[{count:3}],bookingWeekday:[{count:3}]},
      staffing:{approvedCapacity:30,confirmedCapacityUse:3,outstandingReservations:0,verifiedScheduledDutyMinutes:839},
      durationMinutes:{bookingToArrival:null},
      prediction:{samples:3,evaluated:3,available:3,coveragePercent:66.67,midpointErrorMinutes:{mean:8.33,median:5,p90:17}},
    }});
    sql("update ocais_private.reporting_policy set minimum_cohort=4");
    expect(await reporting(doctor,"hospital",{period:"daily",anchor:c.day})).toMatchObject({
      data:{rush:null,prediction:{status:"insufficient_data"}},
    });
  } finally {
    sql("delete from ocais_private.reporting_policy");
  }
},30000);

it("Phase 7K separates verified capture, service accrual and notification attempts", async () => {
  const c=await clinic(), customer=await patient(), operator=await financeOperator();
  sql("insert into ocais_private.privileged_delegations(operator_mapping,capability) select id,'notification_read' from ocais_private.verified_operators where operator_id="+q(operator.id));
  const reservation=await reserve(customer,c);
  const intent=await financePayment(customer,"start",{reservationId:reservation!.id,method:"upi"});
  const eventRef=randomUUID(), evidence={paymentRef:randomUUID()};
  expect(await providerEvent(intent!,evidence,eventRef)).toMatchObject({state:"confirmed"});
  expect(await providerEvent(intent!,evidence,eventRef)).toMatchObject({state:"confirmed"});
  const report=await reporting(operator,"admin",{kind:"finance",hospital:c.hospitalId,period:"daily",anchor:c.day});
  expect(report).toMatchObject({data:{capturedUpiPaise:2000,capturedCashPaise:0,paidOnline:1,paidWalkIn:0,paidUpgrades:0,
    accruedServicePaise:2000,settledProviderPaise:0,remittedCashPaise:0}});
  expect(await reporting(operator,"admin",{kind:"notifications",hospital:c.hospitalId,period:"daily",anchor:c.day})).toMatchObject({
    data:{logical:2,paidBookings:1,escalated:0,channels:[]},
  });
},30000);

it("Phase 7K.1 authorizes hospital notices for booked patients and current leased stations only",async()=>{
  const c=await clinic(), outsider=await clinic(), staff=queueDesk(c), customer=await patient();
  const otherCustomer=await patient(), publisher=await financeOperator();
  const grant=await patientReception(customer,"grant",{hospitalId:c.hospitalId,consent:true});
  const visit=await reception(c.staff,"book",{doctorId:c.doctorId,consentId:grant!.id,physical:false});
  expect(visit).toMatchObject({state:"confirmed"});
  sql("insert into ocais_private.privileged_delegations(operator_mapping,capability) select id,'notice_publish' from ocais_private.verified_operators where operator_id="+q(publisher.id));
  const station=async(h:Clinic,kind:"SCAN"|"DISPLAY")=>{
    const device=randomUUID(),credential=randomBytes(32).toString("hex");
    sql("insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type) values("+[device,h.hospitalId,h.doctorId,kind].map(q).join(",")+");"+
      "insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at) values("+
      [device,h.hospitalId,h.doctorId,kind,h.staff.id].map(q).join(",")+",now(),extensions.digest("+q(credential)+",'sha256'),now()+interval '10 minutes')");
    return {device,credential};
  };
  const [scan,display,wrong]=await Promise.all([station(c,"SCAN"),station(c,"DISPLAY"),station(outsider,"SCAN")]);
  const rpc=async(token:string,portal:string,input:object)=>{
    const {data,error}=await db.rpc("phase7k_notices",{p_actor:token,p_portal:portal,p_input:input});
    expect(error).toBeNull();return data;
  };
  const payload={action:"draft",request:randomUUID(),hospital:c.hospitalId,portals:["patient","hospital","admin","scan","display"],
    translations:{en:"<script>text only</script>",hi:"परीक्षण सूचना",mr:"चाचणी सूचना"},startsAt:new Date(Date.now()-60000).toISOString(),expiresAt:new Date(Date.now()+300000).toISOString()};
  const created=await rpc(publisher.token,"admin",payload) as {id:string};
  expect(created).toMatchObject({hospital_id:c.hospitalId});
  expect(await rpc(publisher.token,"admin",{action:"publish",id:created.id})).toMatchObject({id:created.id});
  const active={action:"active",language:"hi"};
  expect(await rpc(customer.token,"patient",active)).toMatchObject([{message:"परीक्षण सूचना"}]);
  expect(await rpc(otherCustomer.token,"patient",{...active,hospital:c.hospitalId})).toEqual([]);
  expect(await rpc(staff.token,"hospital",active)).toMatchObject([{message:"परीक्षण सूचना"}]);
  expect(await rpc(publisher.token,"admin",active)).toMatchObject([{message:"परीक्षण सूचना"}]);
  expect(await rpc("","scan",{...active,...scan})).toMatchObject([{message:"परीक्षण सूचना"}]);
  expect(await rpc("","display",{...active,...display})).toMatchObject([{message:"परीक्षण सूचना"}]);
  expect(await rpc("","scan",{...active,...wrong,hospital:c.hospitalId})).toEqual([]);
  expect(await rpc("","display",{...active,...scan})).toEqual([]);
  expect(await rpc("","scan",{...active,device:scan.device,credential:"0".repeat(64)})).toEqual([]);
  sql("update ocais_private.station_leases set expires_at=now()-interval '1 second' where device_id="+q(scan.device));
  expect(await rpc("","scan",{...active,...scan})).toEqual([]);
  sql("update ocais_private.maintenance_notices set starts_at=now()-interval '2 minutes',expires_at=now()-interval '1 second' where id="+q(created.id));
  expect(await rpc(customer.token,"patient",active)).toEqual([]);
},40000);

it("Phase 7K.1 fails closed for overlapping aggregate filters and independent finance permissions",async()=>{
  const c=await clinic({spent:2}), approver=randomUUID();
  await syntheticPlatformOperator(db,api,approver,"synthetic-report-fixture");
  const admin=queueDesk(c,await additionalDesk(c,"admin"),"admin",approver), doctor=queueDoctor(c);
  expect(await reporting(admin,"hospital",{period:"daily",anchor:c.day})).toMatchObject({data:{totals:null,rush:null,suppression:"policy_required"}});
  expect(await reporting(admin,"hospital",{kind:"finance"})).toBeNull();
  expect(await reporting(doctor,"hospital",{doctor:c.doctorId,department:randomUUID()})).toBeNull();
  expect(await reporting(doctor,"hospital",{hospital:c.hospitalId,role:"admin"})).toBeNull();
  expect(await reporting(doctor,"hospital",{period:"today",anchor:"2024-02-29"})).not.toBeNull();
  const grant=sql("select id from public.staff_role_grants where membership_id=(select id from public.staff_memberships where staff_id="+q(admin.id)+")");
  sql("insert into ocais_private.hospital_finance_report_grants(grant_id,evidence,expires_at) values("+q(grant)+","+q(grant)+",now()+interval '5 minutes')");
  expect(await reporting(admin,"hospital",{kind:"finance"})).toMatchObject({data:{capturedCashPaise:0,capturedUpiPaise:0}});
  sql("update ocais_private.hospital_finance_report_grants set revoked_at=now() where grant_id="+q(grant));
  expect(await reporting(admin,"hospital",{kind:"finance"})).toBeNull();
},30000);

it("Phase 7K.1 expires and scrubs protected snapshots while retaining duplicate request audit evidence",async()=>{
  const c=await clinic({spent:2}), doc=queueDoctor(c);
  const execute=async(input:object)=>{
    const {data,error}=await db.rpc("phase7k_export",{p_actor:doc.token,p_portal:"hospital",p_input:{...input,localFixture:true}});
    expect(error).toBeNull();return data as {id:string;status:string;snapshot?:object}|null;
  };
  sql("insert into ocais_private.reporting_policy(singleton,minimum_cohort,export_lifetime,environment) values(true,2,interval '2 minutes','synthetic')");
  try {
    const payload={action:"request",request:randomUUID(),filters:{kind:"operations",period:"daily",anchor:c.day},format:"csv",language:"hi"};
    const created=await execute(payload);
    expect(created).toMatchObject({status:"requested"});
    expect(await execute({action:"generate",id:created!.id,format:"pdf"})).toBeNull();
    expect(await execute({action:"generate",id:created!.id})).toMatchObject({status:"ready"});
    const first=await execute({action:"download",id:created!.id});
    expect(first).toMatchObject({snapshot:{definition:"report-7k-v1"}});
    expect(await execute({action:"download",id:created!.id})).toEqual(first);
    sql("update ocais_private.report_exports set expires_at=now()-interval '1 second' where id="+q(created!.id));
    expect(await execute({action:"download",id:created!.id})).toBeNull();
    expect(Number(sql("select ocais_private.report_expire_exports(clock_timestamp())"))).toBeGreaterThan(0);
    expect(sql("select status||':'||snapshot::text from ocais_private.report_exports where id="+q(created!.id))).toBe("expired:{}");
    expect(await execute(payload)).toBeNull();
    expect(sql("select count(*) from ocais_private.report_exports where id="+q(created!.id))).toBe("1");
    expect(sql("select not has_function_privilege('service_role','ocais_private.report_expire_exports(timestamptz)','EXECUTE')")).toBe("t");
  } finally {sql("delete from ocais_private.reporting_policy");}
},30000);

it("Phase 7K.1 writes distinct queue events and keeps analytical summaries independent of repeated marks",async()=>{
  const c=await clinic(), doc=queueDoctor(c);
  const visit=await deskBook(c,(await registerDesk(c,"Phase 7K.1 queue test"))!.id);
  const id=visit!.appointmentId!;
  sql("insert into ocais_private.queue_marks(appointment_id,missed) values("+q(id)+",true) on conflict(appointment_id) do update set missed=true");
  sql("update ocais_private.queue_marks set missed=true where appointment_id="+q(id));
  sql("update ocais_private.queue_marks set missed=false,return_order=nextval('ocais_private.queue_return_order') where appointment_id="+q(id));
  sql("update ocais_private.queue_marks set missed=true where appointment_id="+q(id));
  expect(await reporting(doc,"hospital",{period:"daily",anchor:c.day})).toMatchObject({
    data:{totals:{confirmed:1,missedVisits:1,missedEvents:2,recalledVisits:1,recallEvents:1}},
  });
},30000);

it("Phase 7K.1 calculates populated waiting-time, cabin unions and outstanding demand from authoritative rows",async()=>{
  const loginOnly=await clinic({attended:false}), loginDoctor=queueDoctor(loginOnly);
  expect(await reporting(loginDoctor,"hospital",{period:"daily",anchor:loginOnly.day})).toMatchObject({
    data:{staffing:{scheduledDutyMinutes:839,verifiedScheduledDutyMinutes:0,verifiedAbsenceDays:0}},
  });
  const c=await clinic({spent:4,bookedMinutesAgo:65}), doc=queueDoctor(c), customer=await patient();
  expect(await reserve(customer,c)).toMatchObject({state:"reserved"});
  sql("update ocais_private.staff_schedule_periods set cabin_reference='Shared synthetic cabin',starts_at='00:00' where assignment_id="+q(c.assignment));
  sql("insert into ocais_private.desk_arrivals(appointment_id,hospital_id,actor,method,arrived_at) "+
    "select id,hospital_id,"+q(c.staff.id)+",'manual',created_at+interval '10 minutes' from public.appointments where hospital_id="+q(c.hospitalId)+" and token_number<=2");
  sql("insert into ocais_private.consultations(appointment_id,hospital_id,assignment_id,doctor_id,treating_staff,started_at,started_by,finished_at,finished_by) "+
    "select id,hospital_id,"+q(c.assignment)+",doctor_id,"+q(c.doctorStaff)+",created_at+interval '30 minutes',"+q(c.staff.id)+",created_at+interval '50 minutes',"+q(c.staff.id)+
    " from public.appointments where hospital_id="+q(c.hospitalId)+" and token_number<=2");
  sql("insert into ocais_private.reporting_policy(singleton,minimum_cohort,environment) values(true,2,'synthetic')");
  try {
    const result=await reporting(doc,"hospital",{period:"daily",anchor:c.day});
    expect(result).toMatchObject({data:{totals:{confirmed:4,completed:2,verifiedArrivals:2},
      durationMinutes:{
        bookingToArrival:{valid:2,missing:2,mean:10,median:10,p90:10},
        bookingToEntry:{valid:2,missing:2,mean:30,median:30,p90:30},
        arrivalToEntry:{valid:2,missing:2,mean:20,median:20,p90:20},
        consultation:{valid:2,missing:2,mean:20,median:20,p90:20},
      },
      rush:{bookingWeekday:[{count:4}],arrivalHour:[{count:2}]},
      staffing:{approvedCapacity:30,confirmedCapacityUse:4,outstandingReservations:1,
        availableCabinMinutes:1439,occupiedCabinMinutes:20},
    }});
    const nextDay=sql("select ("+q(c.day)+"::date+1)::text");
    expect(await reporting(doc,"hospital",{period:"custom",start:c.day,end:c.day})).toMatchObject({data:{totals:{confirmed:4}}});
    expect(await reporting(doc,"hospital",{period:"daily",anchor:nextDay})).toMatchObject({data:{totals:{confirmed:0}}});
  } finally {sql("delete from ocais_private.reporting_policy");}
},30000);
