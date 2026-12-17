import { expect, test, type Page } from "@playwright/test";
import { randomUUID, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getServerClient } from "../packages/database/src";
import { hashPassword } from "../packages/auth/src/credentials";
import { createTotp, encryptTotp } from "../packages/auth/src/totp";
import {
  syntheticAuthSql,
  syntheticPlatformOperator,
} from "./synthetic-platform";

const admin = "http://127.0.0.1:4392";
const hospital = "http://127.0.0.1:4391";
const api = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const sql = (statement: string) => syntheticAuthSql(api, statement);
const db = getServerClient();

function otp(secret: Buffer, offset = 0) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const mac = createHmac("sha1", secret).update(counter).digest();
  return String(
    (mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
}
async function operator(page: Page, roles: string[]) {
  const id = randomUUID(),
    factor = randomUUID(),
    password = randomUUID();
  const { secret } = createTotp("Fixture");
  await syntheticPlatformOperator(
    db,
    api,
    id,
    await hashPassword(password, async () => false),
    {
      id: factor,
      encrypted: encryptTotp(
        secret,
        factor,
        "v1",
        Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, "base64url"),
      ),
    },
  );
  sql(`insert into ocais_private.verified_operators(operator_id,person_id,ready_at) values ('${id}',gen_random_uuid(),now());
    insert into ocais_private.privileged_delegations(operator_mapping,capability)
    select id,unnest(array[${roles.map((role) => "'branch_" + role + "'").join(",")}]) from ocais_private.verified_operators where operator_id='${id}'`);
  await page.goto(admin + "/login");
  await page.getByLabel("Administrator account ID").fill(id);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Six-digit code").fill(otp(Buffer.from(secret, "hex")));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(
    page.getByRole("heading", { name: "Platform administration" }),
  ).toBeVisible();
  return id;
}

test("signed branch review, private enrollment, setup and activation fences", async ({
  browser,
  page,
}) => {
  test.setTimeout(170000);
  const reviewer = await browser.newPage();
  const member = await browser.newPage();
  let branch = randomUUID();
  const email = randomUUID() + "@example.test";
  const profile = {
    name: "Synthetic Branch",
    type: "Clinic",
    ownership: "Private",
    address: "Street 1",
    city: "Pune",
    district: "Pune",
    locality: "Test",
    state: "MH",
    pin: "411001",
    phone: "9000000000",
    email,
    country: "India",
    representative: "Representative",
    designation: "Owner",
    repPhone: "9000000000",
    repEmail: email,
    identityProof: "Checked identity file",
    contactProof: "Contact record",
    addressProof: "Address file",
    authorityProof: "Signed letter",
    license: "exempt",
    exemption: "Reviewed synthetic exemption",
    adminName: "Test Admin",
    adminEmail: email,
    employee: "A1",
    employment: "Owner",
    joining: "2026-01-01",
    adminDesignation: "Administrator",
    adminAuthority: "Reviewed mandate",
  };
  sql(`insert into ocais_private.branch_people(person,email,full_name,verification_ref)
    values(gen_random_uuid(),'${email}','Test Admin',gen_random_uuid())`);
  const [makerId] = await Promise.all([
    operator(page, ["request", "issue", "review"]),
    operator(reviewer, ["review"]),
  ]);
  const post = (p: Page, body: object, origin = admin) =>
    p.request.post(origin + "/api/branch", {
      headers: { origin, "x-ocais-request": "1" },
      data: { request: randomUUID(), branch, ...body },
    });
  let version = 0;
  async function run(
    p: Page,
    action: string,
    extra: object = {},
    origin = admin,
  ) {
    const response = await post(
      p,
      {
        action,
        version,
        reason: "Verified synthetic record",
        verified: true,
        ...extra,
      },
      origin,
    );
    expect(response.status(), action + " " + version).toBe(200);
    version = (await response.json()).version;
  }
  await expect(
    page.getByRole("button", { name: "Register branch" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Register branch" }).click();
  await page
    .getByLabel("Official name", { exact: false })
    .fill("Private UI draft");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Draft saved", { exact: true })).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: /Private UI draft/ })
    .first()
    .click();
  await expect(page.getByLabel("Official name", { exact: false })).toHaveValue(
    "Private UI draft",
  );
  expect(
    (await post(reviewer, { action: "save", version, profile })).ok(),
  ).toBe(false);
  expect(
    (
      await post(page, {
        action: "save",
        version,
        profile: { ...profile, coordinates: "91,200" },
      })
    ).ok(),
  ).toBe(false);
  const save = {
    action: "save",
    version,
    profile: { name: "Draft" },
    request: randomUUID(),
  };
  const pair = await Promise.all([post(page, save), post(page, save)]);
  expect(pair.map((r) => r.status())).toEqual([200, 200]);
  version = 1;
  expect((await post(page, { action: "submit", version })).ok()).toBe(false);
  for (const change of [
    { license: "required", exemption: "" },
    { contactProof: "unverified" },
    { email: "invalid" },
  ]) {
    await run(page, "save", { profile: { ...profile, ...change } });
    expect((await post(page, { action: "submit", version })).ok()).toBe(false);
  }
  const race = await Promise.all([
    post(page, { action: "save", version, profile }),
    post(page, { action: "save", version, profile }),
  ]);
  expect(race.map((response) => response.status()).sort()).toEqual([200, 409]);
  version++;
  await run(page, "submit");
  expect(
    (
      await post(page, {
        action: "approve",
        version,
        reason: "Self",
        verified: true,
      })
    ).ok(),
  ).toBe(false);
  expect(
    (
      await post(reviewer, {
        action: "approve",
        version: 1,
        reason: "Stale",
        verified: true,
      })
    ).ok(),
  ).toBe(false);
  await run(reviewer, "correct");
  await run(page, "save", { profile });
  await run(page, "submit");
  await run(reviewer, "approve");
  await run(page, "propose");
  await run(reviewer, "approveAdmin");
  const issue = async () => {
    const request = randomUUID();
    await run(page, "invite", { request });
    return JSON.parse(
      readFileSync(
        join(process.env.OCAIS_BRANCH_TEST_MAILBOX!, request),
        "utf8",
      ),
    ).invitation;
  };
  const pin = "73519028";
  const invalid = async (invitation: string) =>
    expect(
      (
        await post(member, { action: "prepare", invitation, pin }, hospital)
      ).ok(),
    ).toBe(false);
  const old = await issue();
  await run(page, "revoke");
  await invalid(old);
  await run(page, "propose");
  await run(reviewer, "approveAdmin");
  const expired = await issue();
  sql(
    `update ocais_private.branch_invites set expires_at=now() where branch='${branch}'`,
  );
  await invalid(expired);
  const interrupted = await issue();
  expect(
    (
      await post(
        member,
        { action: "prepare", invitation: interrupted, pin },
        hospital,
      )
    ).ok(),
  ).toBe(true);
  version++;
  await invalid(interrupted);
  const invitation = await issue();
  await member.goto(hospital + "/enroll");
  await member.getByLabel("Branch ID").fill(branch);
  await member.getByLabel("Invitation").fill(invitation);
  await member.getByLabel("New PIN").fill(pin);
  await member.getByRole("button", { name: "Set up authenticator" }).click();
  const secret = await member.locator("code").innerText();
  await invalid(invitation);
  const bits = [...secret]
    .map((c) =>
      "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
        .indexOf(c)
        .toString(2)
        .padStart(5, "0"),
    )
    .join("");
  const seed = Buffer.from(
    bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)),
  );
  await member.getByLabel("Six-digit code").fill(otp(seed));
  const finishing = member.waitForRequest(
    (r) =>
      r.url() === hospital + "/api/branch" &&
      r.postDataJSON()?.action === "finish",
  );
  await member.getByRole("button", { name: "Complete enrollment" }).click();
  const account = await member.locator("output").innerText();
  const replay = await post(member, (await finishing).postDataJSON(), hospital);
  expect((await replay.json()).account).toBe(account);
  expect(
    sql(
      `select count(*) from public.staff_memberships where staff_id='${account}'`,
    ),
  ).toBe("1");
  await member.goto(hospital + "/login");
  await member.getByLabel("Setup branch ID").fill(branch);
  await member.getByLabel("Role", { exact: true }).selectOption("admin");
  await member.getByLabel("Staff account ID").fill(account);
  await member.getByLabel("PIN", { exact: true }).fill(pin);
  await member.getByRole("button", { name: "Continue" }).click();
  await member.getByLabel("Six-digit code").fill(otp(seed, 1));
  await member.getByRole("button", { name: "Verify code" }).click();
  await expect(
    member.getByRole("heading", { name: "Branch setup" }),
  ).toBeVisible();
  version += 2;
  expect(
    (
      await post(
        member,
        {
          action: "setup",
          branch: randomUUID(),
          version,
          departments: ["Test"],
        },
        hospital,
      )
    ).ok(),
  ).toBe(false);
  await run(member, "setup", { departments: ["General"] }, hospital);
  const original = branch;
  const originalVersion = version;
  branch = randomUUID();
  version = 0;
  await run(page, "save", { profile: { ...profile, name: "Second branch" } });
  await run(page, "submit");
  await run(reviewer, "approve");
  await run(page, "propose");
  await run(reviewer, "approveAdmin");
  const second = await issue();
  expect(
    (
      await post(member, { action: "reuse", invitation: second }, hospital)
    ).ok(),
  ).toBe(true);
  expect(
    (
      await post(member, { action: "reuse", invitation: second }, hospital)
    ).ok(),
  ).toBe(false);
  expect(
    sql(
      `select count(*) from public.staff_memberships where staff_id='${account}'`,
    ),
  ).toBe("2");
  branch = original;
  version = originalVersion;
  await run(page, "activate");
  expect(
    (
      await post(reviewer, { action: "decide", version, reason: "Incomplete" })
    ).ok(),
  ).toBe(false);
  expect(sql(`select ocais_private.branch_live('${branch}')`)).toBe("f");
  sql(
    `insert into ocais_private.branch_readiness select id,revision,gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),now()+interval '1 day' from ocais_private.branch_cases where id='${branch}'`,
  );
  await run(reviewer, "decide");
  expect((await post(member, { action: "status" }, hospital)).ok()).toBe(false);
  await run(page, "save", {
    profile: { ...profile, name: "Revised synthetic branch" },
  });
  expect(sql(`select name from hospitals where id='${branch}'`)).toBe(
    profile.name,
  );
  await run(page, "submit");
  await run(reviewer, "approve");
  expect(sql(`select name from hospitals where id='${branch}'`)).toBe(
    "Revised synthetic branch",
  );
  await run(page, "suspend");
  await run(reviewer, "decide");
  expect((await post(member, { action: "status" }, hospital)).ok()).toBe(false);
  sql(
    `update ocais_private.branch_readiness set revision=(select revision from ocais_private.branch_cases where id='${branch}') where branch='${branch}'`,
  );
  await run(page, "reactivate");
  await run(reviewer, "decide");
  sql(`update ocais_private.privileged_delegations set revoked_at=now() where operator_mapping in
    (select id from ocais_private.verified_operators where operator_id='${makerId}')`);
  expect((await post(page, { action: "read" })).ok()).toBe(false);
  await member.close();
  await reviewer.close();
});
