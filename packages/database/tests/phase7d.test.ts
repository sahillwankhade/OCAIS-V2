import { execFileSync } from "node:child_process";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { fixtureLiteral as q, syntheticAuthSql, syntheticPlatformOperator } from "../../../tools/synthetic-platform";

const api = "http://127.0.0.1:54321";
const sql = (statement: string) => syntheticAuthSql(api, statement);
const keys: { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string } = JSON.parse(
  execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }),
);
if (keys.API_URL !== api) throw new Error("Phase 7D requires the isolated local Auth stack");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const db = createClient(api, keys.SERVICE_ROLE_KEY, options);

type Subject = { id: string; native: string; token: string; prn: string };
type Member = { id: string; bookingAllowed: boolean; medical: { allergies: string } | null };
const digest = () => randomBytes(32).toString("hex");
const input = {
  fullName: "Synthetic patient", age: 28, genderResponse: "PREFER_NOT_TO_SAY",
  version: 0, acknowledged: true, medical: { allergies: "None" },
};

async function subject(age: number): Promise<Subject> {
  const phone = "+1555" + randomInt(2_000_000, 9_999_999);
  const password = randomBytes(32).toString("hex");
  const id = randomUUID();
  const prn = randomUUID();
  const token = digest();
  const created = await db.auth.admin.createUser({ phone, password, phone_confirm: true });
  expect(created.error).toBeNull();
  const user = created.data.user!.id;
  const client = createClient(api, keys.ANON_KEY, options);
  const login = await client.auth.signInWithPassword({ phone, password });
  expect(login.error).toBeNull();
  const { session_id: native } = JSON.parse(Buffer.from(
    login.data.session!.access_token.split(".")[1], "base64url").toString("utf8")) as { session_id: string };
  sql(`insert into public.patients(id,user_id,phone,prn,full_name,age)
    values(${q(id)},${q(user)},${q(phone)},${q(prn)},'Synthetic legacy patient',${age});
    insert into public.app_sessions(token_hash,identity,expires_at,auth_session_id,portal,assurance)
    values(${q(token)},'{}',now()+interval '1 hour',${q(native)},'patient','otp');`);
  return { id, native, token, prn };
}

async function command<T = Record<string, unknown>>(actor: Subject, action: string, fields: object = {}) {
  const result = await db.rpc("phase7d_patient", { p_actor: actor.token, p_input: { action, request: randomUUID(), ...fields } });
  expect(result.error).toBeNull();
  return result.data as T | null;
}

function activeHospital() {
  const id = randomUUID();
  sql(`insert into public.hospitals(id,name,address,city,state,pincode,phone,email)
    values(${q(id)},'Synthetic public clinic','Test address','Pune','Maharashtra','411001','restricted-fixture','hidden@example.test');
    insert into ocais_private.branch_cases(id,status,stage,approved_revision) values(${q(id)},'verified','active',1);
    insert into ocais_private.branch_revisions(branch,revision,profile,author) values(${q(id)},1,
      '{"name":"Synthetic public clinic","address":"Test address","city":"Pune","state":"Maharashtra","pin":"411001"}',
      gen_random_uuid());`);
  return id;
}

async function receptionist(hospital: string) {
  const account = randomUUID();
  const email = "hospital-" + account + "@staff.ocais.invalid";
  const password = digest();
  const created = await db.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { ocais_reserved: "v1" },
  });
  expect(created.error).toBeNull();
  const nativeAuth = await createClient(api, keys.ANON_KEY, options).auth.signInWithPassword({ email, password });
  expect(nativeAuth.error).toBeNull();
  const { session_id: native } = JSON.parse(Buffer.from(
    nativeAuth.data.session!.access_token.split(".")[1], "base64url").toString()) as { session_id: string };
  const token = digest();
  sql(`insert into public.staff_accounts(id,auth_user_id,hospital_id,role,full_name,pin_hash)
    values(${q(account)},${q(created.data.user!.id)},${q(hospital)},'receptionist','Synthetic resolver','fixture');
    insert into public.app_sessions(token_hash,identity,expires_at,staff_id,staff_version,auth_session_id,last_active_at,assurance,portal)
    select ${q(token)},'{}',now()+interval '1 hour',a.id,a.credential_version,${q(native)},now(),'mfa','hospital'
    from public.staff_accounts a where a.id=${q(account)};`);
  return token;
}

describe("Phase 7D patient authority", () => {
  let owner: Subject;
  let adult: Subject;
  let stranger: Subject;
  let minor: Subject;
  let hospital: string;

  beforeAll(async () => {
    [owner, adult, stranger, minor] = await Promise.all([subject(28), subject(32), subject(40), subject(12)]);
    hospital = activeHospital();
  }, 60_000);

  it("limits execution to the signed server and denies absent authority", () => {
    expect(sql("select public.phase7d_patient(null, '{\"action\":\"read\"}') is null")).toBe("t");
    expect(sql(`select not has_function_privilege('anon','public.phase7d_patient(text,jsonb)','EXECUTE')
      and not has_function_privilege('authenticated','public.phase7d_patient(text,jsonb)','EXECUTE')
      and not has_table_privilege('service_role','ocais_private.patient_reported_medical','SELECT')`)).toBe("t");
  });

  it("requires explicit fields, leaves legacy gender unset and retains the canonical PRN", async () => {
    expect(await command(owner, "read", { view: "profile" })).toMatchObject({
      profile: { genderResponse: null, prn: owner.prn, version: 0 },
    });
    expect(await command(owner, "profile_save", { ...input, fullName: "" })).toBeNull();
    expect(await command(owner, "profile_save", { ...input, age: null })).toBeNull();
    expect(await command(owner, "profile_save", { ...input, genderResponse: null })).toBeNull();
    expect(await command(owner, "profile_save", { ...input, acknowledged: false })).toBeNull();
    expect(await command(owner, "profile_save", input)).toMatchObject({ version: 1 });
    expect(await command(owner, "read", { view: "profile" })).toMatchObject({
      profile: { genderResponse: "PREFER_NOT_TO_SAY", prn: owner.prn, medical: { allergies: "None" } },
    });
    expect(await command(stranger, "read", { view: "profile", patientId: owner.id })).toMatchObject({
      profile: { prn: stranger.prn, medical: {} },
    });
    expect(await command(owner, "read", { view: "find" })).toMatchObject({ profile: { medical: {} } });
    expect((await db.from("patients").insert({ user_id: sql(`select user_id from public.patients where id=${q(owner.id)}`),
      phone: "+15550000000", prn: randomUUID(), age: 32, full_name: "Duplicate fixture" })).error).not.toBeNull();
  });

  it("serializes profile edits, replays exact retries and persists preferences", async () => {
    const a = { ...input, version: 1, fullName: "Synthetic edit A", request: randomUUID() };
    const b = { ...a, fullName: "Synthetic edit B", request: randomUUID() };
    const [left, right] = await Promise.all([command(owner, "profile_save", a), command(owner, "profile_save", b)]);
    expect([left, right].filter(Boolean)).toEqual([{ saved: true, version: 2 }]);
    expect(await command(owner, "profile_save", left ? a : b)).toEqual(left ?? right);
    expect(await command(owner, "profile_save", { ...(left ? a : b), fullName: "Different payload" })).toBeNull();
    const values = { low: true, senior: true, scale: 125, locale: "mr" };
    expect(await command(owner, "preferences_save", { values })).toMatchObject({ saved: true });
    expect(await command(owner, "read")).toMatchObject({ profile: { preferences: values } });
  });

  it("separates adult booking consent, medical reads, replay, and revocation", async () => {
    await command(adult, "profile_save", { ...input, age: 32 });
    const family = await command<{ id: string }>(owner, "family_save", {
      ...input, age: 32, relationship: "SIBLING",
    });
    expect(family?.id).toBeTruthy();
    const booking = digest();
    const issued = await command<{ id: string }>(adult, "consent_issue", { digest: booking, purpose: "booking" });
    const grant = { id: family!.id, version: 1, digest: booking, purpose: "booking" };
    expect(await command(stranger, "consent_accept", grant)).toBeNull();
    expect(await command(owner, "consent_accept", { ...grant, purpose: "medical" })).toBeNull();
    expect(await command(owner, "consent_accept", grant)).toMatchObject({ version: 2 });
    expect(await command(owner, "consent_accept", { ...grant, version: 2 })).toBeNull();
    const member = async () => (await command<{ family: Member[] }>(owner, "read", { view: "family" }))!.family.find(
      (value) => value.id === family!.id);
    expect(await member()).toMatchObject({ bookingAllowed: false, medical: null });
    expect(await command(owner, "consent_approve", { id: issued!.id })).toBeNull();
    expect(await command(adult, "consent_approve", { id: issued!.id })).toMatchObject({ approved: true });
    expect(await member()).toMatchObject({ bookingAllowed: true, medical: null });
    const medical = digest();
    const permission = await command<{ id: string }>(adult, "consent_issue", { digest: medical, purpose: "medical" });
    expect(await command(owner, "consent_accept", { id: family!.id, digest: medical, purpose: "medical", version: 2 }))
      .toMatchObject({ version: 3 });
    expect(await member()).toMatchObject({ bookingAllowed: true, medical: null });
    expect(await command(adult, "consent_approve", { id: permission!.id })).toMatchObject({ approved: true });
    expect(await member()).toMatchObject({ bookingAllowed: true, medical: { allergies: "None" } });
    expect(await command(adult, "consent_revoke", { id: permission!.id })).toMatchObject({ revoked: true });
    expect(await command(adult, "consent_revoke", { id: issued!.id })).toMatchObject({ revoked: true });
    expect(await member()).toMatchObject({ bookingAllowed: false, medical: null });
  });

  it("denies missing, expired and revoked independent guardian evidence", async () => {
    const member = await command<{ id: string }>(owner, "family_save", { ...input, age: 12, relationship: "CHILD" });
    const id = member!.id;
    const verifier = randomUUID();
    const check = () => sql(`select ocais_private.phase7d_booking_allowed(${q(owner.id)},${q(id)})`);
    await syntheticPlatformOperator(db, api, verifier, "synthetic");
    sql(`update ocais_private.patient_family set beneficiary=${q(minor.id)} where id=${q(id)};
      insert into ocais_private.verified_operators(operator_id,person_id,ready_at)
      values(${q(verifier)},gen_random_uuid(),now());`);
    expect(check()).toBe("f");
    sql(`insert into ocais_private.patient_guardian_evidence(family_id,owner,beneficiary,verifier,evidence_hash,expires_at)
      values(${q(id)},${q(owner.id)},${q(minor.id)},${q(verifier)},'${digest()}',now()-interval '1 hour');`);
    expect(check()).toBe("f");
    sql(`update ocais_private.patient_guardian_evidence set expires_at=now()+interval '1 hour' where family_id=${q(id)};`);
    expect(check()).toBe("t");
    const report = { id, version: 1, medical: { allergies: "None" } };
    expect(await command(owner, "family_medical_save", report)).toBeNull();
    sql(`insert into ocais_private.patient_guardian_evidence(family_id,owner,beneficiary,verifier,evidence_hash,expires_at,purpose)
      values(${q(id)},${q(owner.id)},${q(minor.id)},${q(verifier)},'${digest()}',now()+interval '1 hour','medical');`);
    expect(await command(owner, "family_medical_save", report)).toMatchObject({ version: 2 });
    sql(`update ocais_private.patient_guardian_evidence set revoked_at=now() where family_id=${q(id)};`);
    expect(check()).toBe("f");
    expect(await command(owner, "family_medical_save", { ...report, version: 2 })).toBeNull();
    expect(await command(minor, "profile_save", input)).toMatchObject({ version: 1 });
    expect(await command(minor, "consent_issue", { digest: digest(), purpose: "booking" })).toBeNull();
  });

  it("publishes an allowlisted current directory and withdraws suspended hospitals", async () => {
    const published = activeHospital();
    const data = await command<{ hospitals: { id: string }[] }>(owner, "directory");
    const entry = data!.hospitals.find((item) => item.id === published);
    expect(entry).toEqual({
      id: published, name: "Synthetic public clinic", address: "Test address", city: "Pune",
      state: "Maharashtra", pincode: "411001", coordinates: null,
    });
    sql(`update ocais_private.branch_cases set stage='suspended' where id=${q(published)};`);
    expect((await command<{ hospitals: { id: string }[] }>(owner, "directory"))!.hospitals)
      .not.toContainEqual(expect.objectContaining({ id: published }));
  });

  it("limits card resolution by tenant, expiry and one successful scan", async () => {
    const otherHospital = activeHospital();
    const [staff, other] = await Promise.all([receptionist(hospital), receptionist(otherHospital)]);
    const readCard = async (actor: string, value: string) => {
      const result = await db.rpc("phase7d_resolve_card", { p_actor: actor, p_digest: value });
      expect(result.error).toBeNull();
      return result.data;
    };
    const first = digest();
    const allowed = await command<{ id: string }>(owner, "card_issue", { hospitalId: hospital, digest: first });
    expect(allowed?.id).toBeTruthy();
    expect(await readCard(other, first)).toBeNull();
    expect(await readCard(owner.token, first)).toBeNull();
    expect(await command(stranger, "card_revoke", { id: allowed!.id })).toBeNull();
    const resolutions = await Promise.all([readCard(staff, first), readCard(staff, first)]);
    expect(resolutions.filter(Boolean)).toEqual([expect.objectContaining({ displayName: expect.stringMatching(/^Synthetic edit/) })]);
    const revoked = digest();
    const card = await command<{ id: string }>(owner, "card_issue", { hospitalId: hospital, digest: revoked });
    expect(await command(owner, "card_revoke", { id: card!.id })).toMatchObject({ revoked: true });
    expect(await readCard(staff, revoked)).toBeNull();
    const expired = digest();
    await command(owner, "card_issue", { hospitalId: hospital, digest: expired });
    sql(`update ocais_private.patient_cards set expires_at=now()-interval '1 second' where digest=${q(expired)};`);
    expect(await readCard(staff, expired)).toBeNull();
  }, 30_000);

  it("denies stale native sessions", async () => {
    sql(`delete from auth.sessions where id=${q(stranger.native)};`);
    expect(await command(stranger, "read")).toBeNull();
  });
});
