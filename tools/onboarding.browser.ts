import { expect, test, type Page } from "@playwright/test";
import { randomBytes, randomUUID, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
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
const patient = "http://127.0.0.1:4390";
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
    select id,unnest(array[${roles.map((role) => "'" + (role.startsWith("branch_") || role.startsWith("finance_") || role === "notification_read" || role === "staff_review" || role === "notice_publish" || role === "report_read" ? role : "branch_" + role) + "'").join(",")}]) from ocais_private.verified_operators where operator_id='${id}'`);
  async function signIn() {
    await page.goto(admin + "/login");
    await page.getByLabel("Administrator account ID").fill(id);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Continue" }).click();
    const code = page.getByLabel("Six-digit code");
    await expect(code).toBeVisible();
    // Use an unused code from the existing one-step verification window.
    const previous = Number(sql(`select coalesce(last_step,-1) from public.auth_factors where id='${factor}'`));
    const current = Math.floor(Date.now() / 30000);
    const step = Math.max(current, previous + 1);
    expect(step).toBeLessThanOrEqual(current + 1);
    await code.fill(otp(Buffer.from(secret, "hex"), step - Math.floor(Date.now() / 30000)));
    await page.getByRole("button", { name: "Verify code" }).click();
    await expect(page.getByRole("heading", { name: "Platform administration" })).toBeVisible();
  }
  async function ensureRecentSignIn() {
    const recent = sql(`select exists(
      select 1 from public.app_sessions s
      join auth.sessions n on n.id=s.auth_session_id
      join public.platform_operators o on o.auth_user_id=n.user_id
      where o.id='${id}' and s.portal='admin'
        and s.created_at>clock_timestamp()-interval '2 minutes'
        and s.assurance='mfa' and s.expires_at>clock_timestamp())`);
    if (recent !== "t") await signIn();
  }
  await signIn();
  return { id, ensureRecentSignIn };
}

test("signed branch review, private enrollment, setup and activation fences", async ({
  browser,
  page,
}) => {
  test.setTimeout(300000);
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
  const [maker, reviewerAccount] = await Promise.all([
    operator(page, ["request", "issue", "review","notification_read"]),
    operator(reviewer, ["review", "staff_review"]),
  ]);
  const makerId = maker.id;
  const post = (p: Page, body: object, origin = admin) =>
    p.request.post(origin + "/api/branch", {
      headers: { origin, "x-ocais-request": "1" },
      data: { request: randomUUID(), branch, ...body },
    });
  const staffPost = (p: Page, body: object, origin = hospital) =>
    p.request.post(origin + "/api/staff", {
      headers: { origin, "x-ocais-request": "1" },
      data: { request: randomUUID(), ...body },
    });
  async function staffCommand(
    p: Page,
    contract: "staff" | "schedule" | "attendance",
    action: string,
    extra: object = {},
    origin = hospital,
  ) {
    const response = await staffPost(
      p,
      { contract, action, ...extra },
      origin,
    );
    expect(response.status(), action).toBe(200);
    return response.json();
  }
  async function staffEnrollment(
    invitation: string,
    pin: string,
    pageToUse: Page,
  ) {
    await pageToUse.goto(hospital + "/enroll?kind=staff");
    await pageToUse.getByLabel("Invitation").fill(invitation);
    await pageToUse.getByLabel("New PIN").fill(pin);
    await pageToUse.getByRole("button", { name: "Set up authenticator" }).click();
    const secret = await pageToUse.locator("code").innerText();
    const bits = [...secret]
      .map((character) =>
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
          .indexOf(character)
          .toString(2)
          .padStart(5, "0"),
      )
      .join("");
    const seed = Buffer.from(
      bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2)),
    );
    await pageToUse.getByLabel("Six-digit code").fill(otp(seed));
    const finished = pageToUse.waitForResponse(
      (response) =>
        response.url() === hospital + "/api/staff" &&
        response.request().postDataJSON()?.action === "enrollment_finish",
    );
    await pageToUse.getByRole("button", { name: "Complete enrollment" }).click();
    const result = await (await finished).json();
    await expect(pageToUse.getByText(result.account, { exact: true })).toBeVisible();
    return { ...result, seed } as {
      account: string;
      hospital: string;
      grant: string;
      seed: Buffer;
    };
  }
  async function registerAndInvite(
    role: "doctor" | "receptionist",
    staffEmail: string,
    name: string,
    employee: string,
    departmentName: string,
    administrator: Page = member,
  ) {
    const proposal = await staffCommand(administrator, "staff", "staff_register", {
      email: staffEmail,
      fullName: name,
      verificationEvidence: randomUUID(),
      role,
      employment: {
        employeeId: employee,
        designation: role === "doctor" ? "Consultant" : "Receptionist",
        engagementType: "consultant",
        joiningDate: "2026-01-01",
        authorizedConfirmation: true,
        department: departmentName,
        ...(role === "doctor"
          ? {
              professionalTitle: "Dr",
              primarySpecialty: "General Medicine",
              qualifications: "MBBS",
              registrationNumber: "SYN-" + employee,
              registrationAuthority: "Synthetic Council",
            }
          : {}),
      },
    });
    expect(proposal.outcome, role + " proposal").toBe("proposed");
    await reviewerAccount.ensureRecentSignIn();
    await staffCommand(
      reviewer,
      "staff",
      "grant_decide",
      {
        id: proposal.id,
        version: proposal.version,
        decision: "approve",
        reason: "Independent synthetic platform review",
      },
      admin,
    );
    const invitationRequest = randomUUID();
    const issued = await administrator.request.post(hospital + "/api/staff", {
      headers: { origin: hospital, "x-ocais-request": "1" },
      data: {
        request: invitationRequest,
        contract: "staff",
        action: "staff_invite",
        id: proposal.id,
      },
    });
    expect(issued.status()).toBe(200);
    return JSON.parse(
      readFileSync(
        join(
          process.env.OCAIS_BRANCH_TEST_MAILBOX!,
          "staff-" + invitationRequest,
        ),
        "utf8",
      ),
    ).invitation as string;
  }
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
  const setupStatus = member.waitForResponse(response =>
    response.url() === hospital + "/api/branch" && response.request().postDataJSON()?.action === "status");
  await member.getByRole("button", { name: "Verify code" }).click();
  const setupResponse = await setupStatus;
  expect(setupResponse.status()).toBe(200);
  expect((await setupResponse.json()).stage).toBe("setup");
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
  await run(page, "activate");
  expect(
    (
      await post(reviewer, { action: "decide", version, reason: "Incomplete" })
    ).ok(),
  ).toBe(false);
  expect(sql(`select ocais_private.branch_live('${branch}')`)).toBe("f");
  const doctorEmail = randomUUID() + "@example.test";
  const receptionEmail = randomUUID() + "@example.test";
  const doctorInvitation = await registerAndInvite(
    "doctor",
    doctorEmail,
    "Synthetic Doctor",
    "D-7C",
    "General",
  );
  const receptionInvitation = await registerAndInvite(
    "receptionist",
    receptionEmail,
    "Synthetic Receptionist",
    "R-7C",
    "General",
  );
  const doctorBrowser = await browser.newPage();
  const receptionBrowser = await browser.newPage();
  const doctorEnrollment = await staffEnrollment(
    doctorInvitation,
    "74829163",
    doctorBrowser,
  );
  const receptionEnrollment = await staffEnrollment(
    receptionInvitation,
    "74829164",
    receptionBrowser,
  );
  await doctorBrowser.close();
  await receptionBrowser.close();

  const staffListView = await (
    await member.request.post(hospital + "/api/staff", {
      headers: { origin: hospital, "x-ocais-request": "1" },
      data: { request: randomUUID(), contract: "staff", action: "list" },
    })
  ).json();
  const doctorRecord = staffListView.staff.find(
    (item: { officialEmail: string }) => item.officialEmail === doctorEmail,
  );
  const doctorRole = doctorRecord.roles.find(
    (item: { role: string }) => item.role === "doctor",
  );
  await staffCommand(member, "staff", "professional_verify", {
    doctorId: doctorRole.doctorId,
    state: "verified",
    evidence: randomUUID(),
    reason: "Independent synthetic professional verification",
    professional: {
      professionalTitle: "Dr",
      primarySpecialty: "General Medicine",
      qualifications: "MBBS",
      registrationNumber: "SYN-D-7C",
      registrationAuthority: "Synthetic Council",
      experienceYears: 8,
      languages: ["English", "Hindi"],
      additionalSpecialties: [],
      certifications: [],
    },
  });
  const doctorAssignment = await staffCommand(
    member,
    "schedule",
    "assignment_create",
    { grantId: doctorEnrollment.grant, title: "Synthetic doctor duty" },
  );
  const receptionAssignment = await staffCommand(
    member,
    "schedule",
    "assignment_create",
    {
      grantId: receptionEnrollment.grant,
      title: "Synthetic reception duty",
    },
  );
  await staffCommand(member, "schedule", "policy_set", {
    version: 0,
    maxVisits: 30,
    cutoffMinutes: 60,
    walkinPercent: 30,
    openingLeadMinutes: 120,
    durationMinutes: 5,
  });
  for (const assignment of [doctorAssignment, receptionAssignment])
    await staffCommand(member, "schedule", "period_add", {
      assignmentId: assignment.id,
      weekdays: [1, 2, 3, 4, 5, 6, 7],
      startsAt: "08:00",
      endsAt: "18:00",
      effectiveFrom: "2026-01-01",
    });
  await member.goto(hospital + "/dashboard#departments");
  await member.getByLabel("Department name").fill("Synthetic UI Department");
  await member.getByRole("button", { name: "Add department" }).click();
  await expect(member.getByText("Department created", { exact: true })).toBeVisible();
  expect(
    sql(
      `select active from ocais_private.staff_departments where hospital_id='${branch}' and name='Synthetic UI Department'`,
    ),
  ).toBe("t");
  const original = branch;
  const originalVersion = version;
  await Promise.all([maker.ensureRecentSignIn(), reviewerAccount.ensureRecentSignIn()]);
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
  await run(reviewer, "decide");
  await test.step("An active branch authorizes a new independent staff enrollment", async () => {
    expect(sql(`select ocais_private.branch_live('${branch}')`)).toBe("t");
    // Use an ordinary active admin context, because the setup session is fenced on activation.
    const activeAdministrator = await browser.newPage();
    await activeAdministrator.goto(hospital + "/login");
    await activeAdministrator.getByLabel("Setup branch ID").fill(branch);
    await activeAdministrator.getByLabel("Role", { exact: true }).selectOption("admin");
    await activeAdministrator.getByLabel("Staff account ID").fill(account);
    await activeAdministrator.getByLabel("PIN", { exact: true }).fill(pin);
    await activeAdministrator.getByRole("button", { name: "Continue" }).click();
    const codeInput = activeAdministrator.getByLabel("Six-digit code");
    await expect(codeInput).toBeVisible();
    const previousStep = Number(sql(`select coalesce(last_step,-1) from public.auth_factors
      where portal='hospital' and account_id='${account}'`));
    const currentStep = Math.floor(Date.now()/30000);
    const unusedStep = Math.max(currentStep, previousStep+1);
    // If the previous setup sign-in consumed the next code, wait for the native
    // thirty-second verification window to admit the next unused step.
    if (unusedStep > currentStep + 1) {
      const opensAt = (unusedStep - 1) * 30000;
      await new Promise(resolve => setTimeout(resolve, Math.max(0, opensAt - Date.now())));
    }
    expect(unusedStep).toBeLessThanOrEqual(Math.floor(Date.now()/30000)+1);
    await codeInput.fill(otp(seed, unusedStep-Math.floor(Date.now()/30000)));
    await activeAdministrator.getByRole("button", { name: "Verify code" }).click();
    await expect(activeAdministrator).toHaveURL(/\/dashboard/u);
    const enrollmentEmail = randomUUID() + "@example.test";
    const newInvitation = await registerAndInvite("receptionist", enrollmentEmail,
      "Synthetic active branch staff", "R-7L", "General", activeAdministrator);
    const newStaffPage = await browser.newPage();
    try {
      const enrollment = await staffEnrollment(newInvitation, "74829165", newStaffPage);
      expect(enrollment.hospital).toBe(branch);
      expect(sql(`select count(*) from public.staff_memberships where staff_id='${enrollment.account}' and hospital_id='${branch}'`)).toBe("1");
      expect(sql(`select count(*) from public.staff_role_grants where id='${enrollment.grant}' and revoked_at is null`)).toBe("1");
    } finally {
      await newStaffPage.close();
      await activeAdministrator.close();
    }
  });
  const offset = 12 - new Date().getUTCHours();
  const zone = "Etc/GMT" + (offset ? (offset > 0 ? "-" : "+") + Math.abs(offset) : "");
  sql(`update public.hospitals set timezone='${zone}' where id='${branch}'`);
  const workDate = sql(`select (now() at time zone '${zone}')::date`);
  const desk = await browser.newPage();
  await desk.goto(hospital + "/login");
  await desk.getByLabel("Setup branch ID").fill(branch);
  await desk.getByLabel("Role", { exact: true }).selectOption("receptionist");
  await desk.getByLabel("Staff account ID").fill(receptionEnrollment.account);
  await desk.getByLabel("PIN", { exact: true }).fill("74829164");
  await desk.getByRole("button", { name: "Continue" }).click();
  await desk.getByLabel("Six-digit code").fill(otp(receptionEnrollment.seed, 1));
  await desk.getByRole("button", { name: "Verify code" }).click();
  await expect(desk.getByRole("heading", { name: "Reception dashboard" })).toBeVisible();
  await staffCommand(desk, "attendance", "attendance_verify", {
    staffId: doctorEnrollment.account, assignmentId: doctorAssignment.id,
    source: "in_person_review", evidence: randomUUID(), workDate,
  });
  const patientView = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await patientView.goto(patient + "/login");
  await patientView.getByRole("textbox", { name: "Mobile number", exact: true }).fill(
    process.env.CI ? "+15550100125" : "+15550100123",
  );
  await patientView.getByRole("button", { name: "Send code" }).click();
  await patientView.getByLabel("Six-digit code").fill(process.env.CI ? "451392" : "709214");
  await patientView.getByRole("button", { name: "Verify code" }).click();
  await patientView.getByLabel("Full name").fill("Synthetic directory patient");
  await patientView.getByLabel("Age", { exact: true }).fill("34");
  await patientView.getByLabel("Gender").selectOption("PREFER_NOT_TO_SAY");
  await patientView.getByRole("checkbox", { name: "I have read the privacy notice." }).check();
  await patientView.getByRole("button", { name: "Create profile" }).click();
  await expect(patientView.getByRole("heading", { name: "Patient dashboard" })).toBeVisible();
  await patientView.goto(patient + "/dashboard#find");
  await expect(patientView.getByRole("link", { name: "Hospitals", exact: true }).first()).toHaveAttribute("aria-current", "page");
  await expect(patientView.getByRole("heading", { name: profile.name, exact: true })).toBeVisible();
  const chrome = await patientView.context().newCDPSession(patientView);
  const { nodes } = await chrome.send("Accessibility.getFullAXTree");
  expect(nodes.some((node) => node.role?.value === "heading" && node.name?.value === profile.name)).toBe(true);
  await chrome.detach();
  await patientView.getByRole("link", { name: "Doctors", exact: true }).first().click();
  const doctorResult = patientView.getByRole("article").filter({
    has: patientView.getByRole("heading", { name: "Synthetic Doctor", exact: true }),
  });
  await expect(doctorResult).toBeVisible();
  await doctorResult.getByRole("link", { name: "Synthetic Doctor" }).click();
  await expect(patientView).toHaveURL(/#doctor\?id=/u);
  const book = doctorResult.getByRole("link", { name: "Book a visit" });
  await expect(book).toBeVisible();
  await expect(doctorResult.getByText("8 years of experience", { exact: false })).toBeVisible();
  await doctorResult.getByRole("button", { name: "Save favourite" }).click();
  await expect(doctorResult.getByRole("button", { name: "Remove favourite" })).toBeVisible();
  await book.click();
  await expect(patientView.getByRole("heading", { name: "Book a visit" })).toBeVisible();
  // A changed assignment must not retain the previous doctor's actionable quote.
  const quotedUrl = patientView.url();
  await expect(patientView.getByRole("button", { name: "Reserve capacity" })).toBeEnabled();
  const unavailableDoctor = randomUUID();
  const changedUrl = new URL(quotedUrl);
  const changedQuery = new URLSearchParams(changedUrl.hash.split("?")[1]);
  changedQuery.set("doctor", unavailableDoctor);
  changedUrl.hash = "book?" + changedQuery.toString();
  let releaseQuote!: () => void;
  const quoteGate = new Promise<void>((resolve) => { releaseQuote = resolve; });
  await patientView.route("**/api/booking", async (route) => {
    if (route.request().postDataJSON()?.doctorId === unavailableDoctor) await quoteGate;
    await route.continue();
  });
  try {
    const changedRequest = patientView.waitForRequest((request) =>
      request.url().endsWith("/api/booking") && request.postDataJSON()?.doctorId === unavailableDoctor,
    );
    await patientView.goto(changedUrl.toString());
    await changedRequest;
    await expect(patientView.getByRole("button", { name: "Reserve capacity" })).toHaveCount(0);
  } finally {
    releaseQuote();
    await patientView.unrouteAll({ behavior: "wait" });
  }
  await patientView.goto(quotedUrl);
  await expect(patientView.getByRole("button", { name: "Reserve capacity" })).toBeEnabled();
  await patientView.context().setOffline(true);
  await expect(patientView.getByRole("button", { name: "Reserve capacity" })).toHaveCount(0);
  await patientView.context().setOffline(false);
  await patientView.getByRole("button", { name: "Reserve capacity" }).click();
  await expect(patientView.getByRole("heading", { name: "Checkout", exact: true })).toBeVisible();
  await expect(patientView.getByText(/Reserved until/u)).toBeVisible();
  const checkoutUrl = patientView.url();
  const retiredCheckout=await patientView.request.post(patient+"/api/booking",{
    headers:{origin:patient,"x-ocais-request":"1"},
    data:{action:"synthetic_confirm",id:new URL(checkoutUrl).hash.split("reservation=")[1],request:randomUUID()},
  });
  expect(retiredCheckout.status()).toBe(403);
  await patientView.goto(patient + "/dashboard#live");
  await expect(patientView.getByText("No entitled visits are available.")).toBeVisible();
  await patientView.goto(checkoutUrl);
  const paymentStarted=patientView.waitForResponse(response=>response.url().endsWith("/api/payments") &&
    response.request().postDataJSON()?.action==="start");
  await patientView.getByRole("button", { name: "Dynamic UPI QR" }).click();
  const paymentStartResponse=await paymentStarted;
  expect(paymentStartResponse.status(),await paymentStartResponse.text()).toBe(200);
  await expect(patientView.getByRole("img", {name:"Isolated test payment QR"})).toBeVisible();
  const paymentChrome=await patientView.context().newCDPSession(patientView);
  const paymentTree=await paymentChrome.send("Accessibility.getFullAXTree");
  expect(paymentTree.nodes.some(node=>node.role?.value==="image"&&node.name?.value==="Isolated test payment QR")).toBe(true);
  await paymentChrome.detach();
  await patientView.evaluate(() => sessionStorage.clear());
  await patientView.reload();
  await expect(patientView.getByRole("img", {name:"Isolated test payment QR"})).toBeVisible();
  await patientView.context().setOffline(true);
  await expect(patientView.getByRole("button",{name:"Confirm simulated capture"})).toHaveCount(0);
  await patientView.context().setOffline(false);
  await patientView.getByRole("button",{name:"Confirm simulated capture"}).click();
  await expect(patientView.getByRole("heading", { name: "Your visit" })).toBeVisible();
  const confirmedVisitUrl = patientView.url();
  expect(new URL(confirmedVisitUrl).hash).toMatch(/^#confirmation\?reservation=/u);
  const confirmedReservation = new URLSearchParams(new URL(confirmedVisitUrl).hash.split("?")[1]).get("reservation");
  expect(confirmedReservation).toMatch(/^[a-f0-9-]{36}$/u);
  const confirmedToken = () => sql(`select a.token_number from public.appointments a
    join ocais_private.booking_reservations r on r.appointment_id=a.id
    where r.id='${confirmedReservation}' and r.state='confirmed' and a.state='BOOKED'`);
  expect(confirmedToken()).toBe("1");
  await patientView.goto(patient+"/dashboard#notifications");
  await expect(patientView.getByText("Your appointment is confirmed. View your assigned token.")).toBeVisible();
  await expect(patientView.getByText("Payment verified. Your receipt is available.")).toBeVisible();
  await patientView.getByRole("button",{name:"Mark all read"}).click();
  await expect(patientView.getByText("0 unread",{exact:true})).toBeVisible();
  await patientView.locator('select[name="patient-language"]').selectOption("hi");
  await expect(patientView.getByRole("heading",{name:"सूचनाएँ"})).toBeVisible();
  await patientView.locator('select[name="patient-language"]').selectOption("mr");
  await expect(patientView.getByRole("heading",{name:"सूचना"})).toBeVisible();
  await patientView.locator('select[name="patient-language"]').selectOption("en");
  expect(confirmedToken()).toBe("1");
  await patientView.goto(confirmedVisitUrl);
  await expect(patientView.getByRole("heading", { name: "Your visit" })).toBeVisible();
  await expect(patientView.getByText("001", { exact: true })).toBeVisible();
  await patientView.goto(patient + "/dashboard#appointments");
  await patientView.getByRole("button",{name:"Load authorized payments"}).click();
  await expect(patientView.getByRole("heading",{name:"Payment receipt"})).toBeVisible();
  await patientView.goto(patient + "/dashboard#profile");
  const ownerBefore = sql(`select a.patient_id from public.appointments a
    join ocais_private.booking_reservations r on r.appointment_id=a.id where r.id='${confirmedReservation}'`);
  expect(ownerBefore).toMatch(/^[a-f0-9-]{36}$/u);
  await patientView.getByLabel("Full name").fill("Synthetic directory patient updated");
  const profileSaved = patientView.waitForResponse(response => response.url().endsWith("/api/authority") &&
    response.request().postDataJSON()?.action === "profile_save");
  await patientView.getByRole("button", { name: "Save profile" }).click();
  expect((await profileSaved).status()).toBe(200);
  await expect(patientView.getByText("Saved", { exact: true })).toBeVisible();
  expect(sql(`select a.patient_id from public.appointments a
    join ocais_private.booking_reservations r on r.appointment_id=a.id where r.id='${confirmedReservation}'`)).toBe(ownerBefore);
  expect(confirmedToken()).toBe("1");

  // Expire only the synthetic visit owner's session via its native identity.
  const identityResponse = await patientView.request.get(patient+"/api/auth");
  expect(identityResponse.status()).toBe(200);
  const { identity } = (await identityResponse.json()).session;
  expect(identity.patientId).toBe(ownerBefore);
  expect(identity.authUserId).toMatch(/^[a-f0-9-]{36}$/u);
  expect(sql(`with expired as (
    update public.app_sessions s set expires_at=now()-interval '1 second'
    from auth.sessions n where s.auth_session_id=n.id and s.portal='patient'
      and n.user_id='${identity.authUserId}' and s.expires_at>now() returning 1
  ) select count(*) from expired`)).toBe("1");
  expect((await patientView.request.get(patient+"/api/auth")).status()).toBe(401);
  await patientView.goto(confirmedVisitUrl);
  await patientView.reload();
  await expect(patientView).toHaveURL(/\/login\?expired=1/u);
  await patientView.getByRole("textbox", { name: "Mobile number", exact: true }).fill(
    process.env.CI ? "+15550100125" : "+15550100123",
  );
  await patientView.getByRole("button", { name: "Send code" }).click();
  await patientView.getByLabel("Six-digit code").fill(process.env.CI ? "451392" : "709214");
  await patientView.getByRole("button", { name: "Verify code" }).click();
  await expect(patientView).toHaveURL(/\/dashboard/u);
  await patientView.goto(confirmedVisitUrl);
  await expect(patientView.getByText("001", { exact: true })).toBeVisible();
  expect(confirmedToken()).toBe("1");
  await patientView.goto(patient + "/dashboard#profile");
  await patientView.getByRole("link", { name: "Payment history" }).click();
  await expect(patientView.getByRole("heading", { name: "Payment history", level: 1 })).toBeVisible();
  await patientView.getByRole("button", { name: "Load authorized payments" }).click();
  await expect(patientView.getByRole("heading", { name: "Payment receipt" })).toBeVisible();
  const download=patientView.waitForEvent("download",{timeout:20000}).catch(()=>null);
  const pdfResponse=patientView.waitForResponse(response=>response.url().endsWith("/api/payments")
    && response.request().postDataJSON()?.action==="receipt_pdf",{timeout:20000});
  await patientView.getByRole("button",{name:"Download receipt PDF"}).click();
  expect((await pdfResponse).status()).toBe(200);
  expect((await download)?.suggestedFilename()).toMatch(/^ocais-receipt-.*\.pdf$/u);
  const receiptLocale=patientView.locator('select[name="patient-language"]');
  await receiptLocale.selectOption("hi");
  await expect(patientView.getByRole("heading",{name:"भुगतान रसीद"})).toBeVisible();
  await receiptLocale.selectOption("mr");
  await expect(patientView.getByRole("button",{name:"पावतीची PDF डाउनलोड करा"})).toBeVisible();
  await receiptLocale.selectOption("en");
  await patientView.goto(patient + "/dashboard#support");
  await expect(patientView.getByText("Online support requests are unavailable.", { exact: false })).toBeVisible();
  await patientView.getByText("I was charged but have no booking", { exact: true }).click();
  await patientView.getByRole("link", { name: "Payment history", exact: true }).click();
  await expect(patientView.getByRole("heading", { name: "Payment history", level: 1 })).toBeVisible();
  await patientView.locator("main").getByRole("link", { name: "Appointments", exact: true }).click();
  await expect(patientView.getByRole("link", { name: "View visit" })).toBeVisible();
  await patientView.getByRole("link",{name:"View visit"}).click();

  const device = randomUUID();
  const credential = randomBytes(32).toString("hex");
  sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
    select '${device}','${branch}',doctor_id,'SCAN' from public.appointments
      where hospital_id='${branch}' and token_number=1 and booking_reservation_id is not null;
    insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
      select device_id,hospital_id,doctor_id,device_type,'${receptionEnrollment.account}',now(),
        extensions.digest('${credential}','sha256'),now()+interval '20 minutes'
      from public.hospital_devices where device_id='${device}'`);
  await patientView.getByText("Arrival code", { exact: true }).click();
  const identifier = patientView.waitForResponse((response) =>
    response.url().endsWith("/api/reception") && response.request().postDataJSON().action === "arrival_identifier",
  );
  await patientView.getByRole("button", { name: "Generate arrival code" }).click();
  const arrival = await identifier;
  expect(arrival.ok()).toBe(true);
  await expect(patientView.getByRole("img", { name: "Arrival QR" })).toBeVisible();
  await test.step("Phase 7H mobile entitled tracking, manual travel and denied location permission", async () => {
    const confirmationUrl = patientView.url();
    sql(`insert into ocais_private.queue_travel_destinations values('${branch}',18.52,73.86)`);
    await patientView.goto(patient + "/dashboard#live");
    await expect(patientView.getByLabel("Journey minutes")).toBeVisible({ timeout: 15000 });
    const cdp = await patientView.context().newCDPSession(patientView);
    const { targetInfo } = await cdp.send("Target.getTargetInfo");
    await cdp.send("Browser.setPermission", { permission: { name: "geolocation" }, setting: "denied", origin: patient, browserContextId: targetInfo.browserContextId });
    await patientView.getByRole("button", { name: "Share device location" }).click();
    await expect(patientView.getByText("Location permission unavailable. Enter travel duration.")).toBeVisible();
    await patientView.getByLabel("Journey minutes").fill("15");
    await expect(patientView.getByLabel("Arrival buffer minutes")).toHaveValue("20");
    await expect(patientView.getByText(/Recommended departure|Prepare to depart/u)).toBeVisible();
    await patientView.locator('select[name="patient-language"]').selectOption("hi");
    await expect(patientView.getByRole("heading", { name: "वर्चुअल प्रतीक्षा कक्ष" })).toBeVisible();
    await expect(patientView.getByLabel("यात्रा मिनट")).toBeVisible();
    await patientView.locator('select[name="patient-language"]').selectOption("en");
    await expect(patientView.getByRole("heading", { name: "Virtual Waiting Room" })).toBeVisible();
    await cdp.detach();
    await patientView.goto(confirmationUrl);
  });
  const scanner = await browser.newPage();
  await scanner.addInitScript(() => { Object.defineProperty(window, "BarcodeDetector", { value: undefined }); });
  await scanner.goto("http://127.0.0.1:4394/");
  await scanner.getByRole("button", { name: "Use camera" }).click();
  await expect(scanner.getByRole("status")).toContainText("Camera scanning is unavailable");
  await scanner.getByLabel("Station ID").fill(device);
  await scanner.getByLabel("Station credential").fill(credential);
  await scanner.getByLabel("Arrival code").fill((await arrival.json()).identifier);
  await scanner.getByRole("combobox", { name: "Language" }).selectOption("mr");
  await expect(scanner.getByRole("heading", { name: "हजेरी स्कॅन" })).toBeVisible();
  await scanner.getByRole("combobox", { name: "भाषा" }).selectOption("en");
  await scanner.getByRole("button", { name: "Confirm arrival" }).click();
  await expect(scanner.getByRole("status")).toHaveText("Arrival recorded for token 001.");
  await scanner.close();
  const confirmationUrl = patientView.url();
  await patientView.goto(patient + "/dashboard#live");
  await expect(patientView.getByText("Arrival verified", { exact: true })).toBeVisible({ timeout: 15000 });
  await expect(patientView.getByLabel("Journey minutes")).toHaveCount(0);
  await test.step("One paid arrival has consistent Patient, Hospital and Display projections", async () => {
    await expect(patientView.getByText(/Token 001/)).toBeVisible();
    await desk.goto(hospital + "/dashboard#queue");
    const receivedVisit = desk.getByRole("article", { name: "Token 001" });
    await expect(receivedVisit.getByText(/Arrival recorded at/)).toBeVisible();
    const displayDeviceId = randomUUID(), displayCredential = randomBytes(32).toString("hex");
    sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
      select '${displayDeviceId}',hospital_id,doctor_id,'DISPLAY' from public.hospital_devices where device_id='${device}';
      insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
      select device_id,hospital_id,doctor_id,device_type,'${receptionEnrollment.account}',now(),
        extensions.digest('${displayCredential}','sha256'),now()+interval '5 minutes'
      from public.hospital_devices where device_id='${displayDeviceId}'`);
    const display = await browser.newPage();
    try {
      await display.goto("http://127.0.0.1:4393/");
      await display.getByLabel("Station ID").fill(displayDeviceId);
      await display.getByLabel("Station credential").fill(displayCredential);
      await display.getByRole("button", { name: "Connect display" }).click();
      await expect(display.getByRole("region", { name: "Anonymous queue" })).toBeVisible();
      await expect(display.getByText("001", { exact: true })).toBeVisible();
      const displayLanguage = display.locator('select[name="auth-language"]');
      await displayLanguage.selectOption("hi");
      await expect(display.getByRole("heading", { name: "आगामी टोकन" })).toBeVisible();
      await expect(display.getByText("001", { exact: true })).toBeVisible();
      await displayLanguage.selectOption("mr");
      await expect(display.getByRole("heading", { name: "पुढील टोकन" })).toBeVisible();
      await expect(display.getByText("001", { exact: true })).toBeVisible();
      await display.reload();
      await expect(displayLanguage).toHaveValue("mr");
      await displayLanguage.selectOption("en");
      await expect(display.getByText("Synthetic directory patient updated", { exact: false })).toHaveCount(0);
    } finally {
      await display.close();
    }
  });
  await patientView.goto(confirmationUrl);
  await patientView.getByRole("button", { name: "Cancel visit" }).click();
  await expect(patientView.getByText(/Voluntary cancellation and no-show/u)).toBeVisible();
  await patientView.getByRole("button", { name: "Confirm cancellation" }).click();
  await expect(patientView.getByText("Cancelled", { exact: true })).toBeVisible();
  await expect(patientView.getByText("001", { exact: true })).toBeVisible();

  await desk.goto(hospital + "/dashboard#booking");
  desk.setDefaultTimeout(12_000);
  await desk.getByText("Patient lookup or registration", { exact: true }).click();
  await desk.getByLabel("Full name", { exact: true }).fill("Synthetic Browser Desk Patient");
  await desk.getByLabel("Age", { exact: true }).fill("38");
  await desk.getByLabel("Patient consents to desk registration").check();
  await desk.getByRole("button", { name: "Register desk patient" }).click();
  await expect(desk.getByText("Desk patient registered", { exact: true })).toBeVisible();
  const deskDoctor = desk.getByRole("combobox", { name: "Doctor", exact: true });
  await expect(deskDoctor).toBeVisible();
  await deskDoctor.selectOption({ label: "Synthetic Doctor" });
  await desk.getByLabel("Patient is physically present").check();
  await desk.getByRole("button", { name: "Confirm desk booking" }).click();
  await expect(desk.getByRole("status").filter({ hasText: "Visit confirmed · Token 002" })).toBeVisible();
  await desk.goto(hospital + "/dashboard#visits");
  const deskVisit = desk.getByRole("article").filter({ has: desk.getByRole("heading", { name: /Token 002/u }) });
  await expect(deskVisit.getByText("Waiting · Arrival unknown", { exact: true })).toBeVisible();
  await desk.context().setOffline(true);
  await expect(desk.getByRole("status")).toContainText("Checking session. Protected access is paused.");
  await expect(desk.getByText("Record manual arrival", { exact: true })).toHaveCount(0);
  await desk.context().setOffline(false);
  await deskVisit.getByText("Record manual arrival", { exact: true }).click();
  await deskVisit.getByLabel("Verify the correct patient is here").check();
  const arrivalRequests: string[] = [];
  await desk.route("**/api/reception", async (route) => {
    const command = route.request().postDataJSON();
    if (command.action !== "manual_arrival") { await route.continue(); return; }
    arrivalRequests.push(command.request);
    if (arrivalRequests.length === 1) {
      const response = await route.fetch();
      expect(response.ok()).toBe(true);
      await route.abort();
    } else await route.continue();
  });
  await deskVisit.getByRole("button", { name: "Confirm arrival" }).click();
  await expect(desk.getByRole("alert").filter({ hasText: "Response interrupted." })).toBeVisible();
  await deskVisit.getByRole("button", { name: "Confirm arrival" }).click();
  await expect(deskVisit.getByText(/Waiting · Arrived/u)).toBeVisible();
  expect(arrivalRequests).toEqual([arrivalRequests[0], arrivalRequests[0]]);
  await desk.unroute("**/api/reception");
  await deskVisit.getByRole("button", { name: "Prepare token slip" }).click();
  await expect(desk.getByRole("button", { name: "Print token slip" })).toBeVisible();
  const locator = desk.locator("section code");
  await expect(locator).toBeVisible();
  const reference = await locator.innerText();
  await deskVisit.getByRole("combobox").selectOption("80");
  await deskVisit.getByRole("button", { name: "Prepare token slip" }).click();
  await expect(desk.locator('[data-stock="80"] code')).toHaveText(reference);
  await patientView.goto(patient + "/dashboard#link-walk-in");
  await expect(patientView.getByRole("heading", { name: "Link Walk-in Booking" })).toBeVisible();
  const linkage = patientView.locator("form").filter({ has: patientView.getByRole("button", { name: "Request linkage" }) });
  await linkage.getByRole("combobox", { name: "Hospital" }).selectOption(branch);
  await linkage.getByLabel("Visit locator on the token slip").fill(reference);
  await linkage.getByRole("button", { name: "Request linkage" }).click();
  await expect(patientView.getByText("Request submitted. Visit reception for verification.", { exact: true })).toBeVisible();
  await desk.goto(hospital + "/dashboard#activity");
  await expect(desk.getByRole("article").filter({ hasText: "Token 002" }).getByText("Waiting for verification")).toBeVisible();
  await patientView.goto(patient + "/dashboard#favourites");
  await expect(patientView.getByRole("heading", { name: "Synthetic Doctor" })).toBeVisible();
  await patientView.goto(patient + "/dashboard#card");
  await patientView.getByRole("combobox", { name: "Hospitals", exact: true }).selectOption(branch);
  await patientView.getByRole("button", { name: "Generate card" }).click();
  await expect(patientView.getByRole("img", { name: "Digital Patient Card" })).toBeVisible();
  await patientView.getByRole("button", { name: "Revoke card" }).click();
  await expect(patientView.getByRole("img", { name: "Digital Patient Card" })).toHaveCount(0);
  await patientView.goto(patient + "/dashboard#profile");
  await expect(patientView.getByLabel("Gender")).toHaveValue("PREFER_NOT_TO_SAY");
  await patientView.context().setOffline(true);
  await expect(patientView.getByRole("status").filter({ hasText: "Reconnect before continuing." })).toBeVisible();
  await expect(patientView.getByRole("button", { name: "Save profile" })).toHaveCount(0);
  await patientView.context().setOffline(false);
  await expect(patientView.getByRole("button", { name: "Save profile" })).toBeVisible();
  await patientView.goto(patient + "/dashboard#family");
  await patientView.getByText("Add family member", { exact: true }).click();
  await patientView.getByLabel("Full name").fill("Synthetic family member");
  await patientView.getByLabel("Age", { exact: true }).fill("29");
  await patientView.getByLabel("Gender").selectOption("OTHER");
  await patientView.getByLabel("Relationship").selectOption("SIBLING");
  await patientView.getByRole("button", { name: "Save family member" }).click();
  await expect(patientView.getByRole("heading", { name: "Synthetic family member" })).toBeVisible();
  await expect(patientView.getByText("Booking permission unavailable")).toBeVisible();
  const doctorSession = await browser.newPage();
  await doctorSession.goto(hospital + "/login");
  await doctorSession.getByLabel("Setup branch ID").fill(branch);
  await doctorSession.getByLabel("Role", { exact: true }).selectOption("doctor");
  await doctorSession.getByLabel("Staff account ID").fill(doctorEnrollment.account);
  await doctorSession.getByLabel("PIN", { exact: true }).fill("74829163");
  await doctorSession.getByRole("button", { name: "Continue" }).click();
  await doctorSession.getByLabel("Six-digit code").fill(otp(doctorEnrollment.seed, 1));
  await doctorSession.getByRole("button", { name: "Verify code" }).click();
  await expect(
    doctorSession.getByRole("heading", { name: "Doctor dashboard" }),
  ).toBeVisible();
  await doctorSession.goto(hospital + "/dashboard#schedule");
  await expect(
    doctorSession.getByRole("heading", { name: "My schedule" }).first(),
  ).toBeVisible();
  await expect(
    doctorSession.getByRole("cell", { name: "Synthetic doctor duty", exact: true }),
  ).toBeVisible();
  await test.step("Phase 7G shares consultation handover and reconciles an interrupted signed command", async () => {
    const doctorId = doctorRole.doctorId;
    await desk.goto(hospital + "/dashboard#booking");
    await desk.getByText("Patient lookup or registration", { exact: true }).click();
    await desk.getByLabel("Full name", { exact: true }).fill("Synthetic Consultation Successor");
    await desk.getByLabel("Age", { exact: true }).fill("42");
    await desk.getByLabel("Patient consents to desk registration").check();
    await desk.getByRole("button", { name: "Register desk patient" }).click();
    await expect(desk.getByText("Desk patient registered", { exact: true })).toBeVisible();
    await deskDoctor.selectOption({ label: "Synthetic Doctor" });
    await desk.getByLabel("Patient is physically present").check();
    await desk.getByRole("button", { name: "Confirm desk booking" }).click();
    await expect(desk.getByRole("status").filter({ hasText: "Visit confirmed · Token 003" })).toBeVisible();

    await desk.goto(hospital + "/dashboard#queue");
    await test.step("Staff session revalidation preserves the selected queue", async () => {
      await desk.route("**/api/live", route => route.fulfill({ status: 403 }), { times: 1 });
      const denied = desk.waitForResponse(response => response.url().endsWith("/api/live") && response.status() === 403);
      await desk.reload();
      await denied;
      await expect(desk.getByRole("button", { name: "Refresh queue" })).toBeVisible();
      await expect(desk).toHaveURL(hospital + "/dashboard#queue");
    });
    const first = desk.getByRole("article", { name: "Token 002" });
    const second = desk.getByRole("article", { name: "Token 003" });
    const verifyEntry = async (visit: ReturnType<Page["getByRole"]>, token: string) => {
      await visit.getByRole("button", { name: "Confirm entry", exact: true }).click();
      await visit.getByRole("checkbox", { name: /verified the patient and saw them enter/u }).check();
      await visit.getByRole("button", { name: "Confirm entry for token " + token }).click();
    };
    await verifyEntry(first, "002");
    await expect(first.getByRole("heading", { name: "Token 002 · consulting" })).toBeVisible();
    await second.getByRole("button", { name: "Call patient" }).click();
    await expect(second.getByRole("heading", { name: "Token 003 · called" })).toBeVisible();
    await expect(first.getByRole("heading", { name: "Token 002 · consulting" })).toBeVisible();
    await expect(second.getByText(/Arrival recorded/u)).toHaveCount(0);

    await doctorSession.goto(hospital + "/dashboard#assigned");
    const current = doctorSession.getByRole("article", { name: "Token 002" });
    const next = doctorSession.getByRole("article", { name: "Token 003" });
    await expect(current.getByRole("heading", { name: "Token 002 · consulting" })).toBeVisible();
    const cdp = await doctorSession.context().newCDPSession(doctorSession);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    expect(nodes.some((node) => node.role?.value === "button" && node.name?.value === "Confirm entry")).toBe(true);
    await cdp.detach();

    const displayDevice = randomUUID(), displayKey = randomBytes(32).toString("hex");
    sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type)
      values('${displayDevice}','${branch}','${doctorId}','DISPLAY');
      insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
      values('${displayDevice}','${branch}','${doctorId}','DISPLAY','${receptionEnrollment.account}',now(),extensions.digest('${displayKey}','sha256'),now()+interval '10 minutes')`);
    const displayBoard = await browser.newPage();
    // Drop the initial stream and prove recovery through the real authorized fallback snapshot.
    let streamInterrupted = false;
    await displayBoard.route("**/api/station?live=1", async route => {
      if (!streamInterrupted) { streamInterrupted = true; await route.abort(); }
      else await route.continue();
    });
    await displayBoard.goto("http://127.0.0.1:4393/");
    await displayBoard.getByLabel("Station ID").fill(displayDevice);
    await displayBoard.getByLabel("Station credential").fill(displayKey);
    await displayBoard.getByRole("button", { name: "Connect display" }).click();
    await expect(displayBoard.getByRole("region", {name:"Anonymous queue"})).toBeVisible({timeout:15000});
    expect(streamInterrupted).toBe(true);
    await expect(displayBoard.getByText("002",{exact:true})).toBeVisible();
    await expect(displayBoard.getByText("003",{exact:true})).toBeVisible();
    await test.step("Phase 7H direct Hold and verified return synchronize across signed roles", async () => {
      await second.getByRole("button", { name: "Hold visit", exact: true }).click();
      await second.getByRole("checkbox", { name: /verified the absence/u }).check();
      await second.getByRole("button", { name: "Hold visit for token 003" }).click();
      await expect(next.getByRole("heading", { name: "Token 003 · held" })).toBeVisible({ timeout: 15000 });
      await expect(current.getByRole("heading", { name: "Token 002 · consulting" })).toBeVisible();
      await expect(displayBoard.getByText("003",{exact:true})).toHaveCount(0,{timeout:15000});
      await next.getByRole("button", { name: "Verify and return", exact: true }).click();
      await next.getByRole("checkbox", { name: /verified the patient has returned/u }).check();
      await next.getByRole("button", { name: "Verify and return for token 003" }).click();
      await expect(second.getByRole("heading", { name: "Token 003 · waiting" })).toBeVisible({ timeout: 15000 });
      await expect(next.getByText("Next eligible", {exact:true})).toBeVisible();
      await expect(displayBoard.getByText("003",{exact:true})).toBeVisible({timeout:15000});
      await displayBoard.close();
    });
    await doctorSession.route("**/api/consultation", async (route) => {
      if (route.request().method() !== "POST") { await route.continue(); return; }
      const command = route.request().postDataJSON();
      if (command.action === "entry") {
        const response = await route.fetch();
        expect(response.ok()).toBe(true);
        await route.abort();
      } else if (command.action === "reconcile") await route.abort();
      else await route.continue();
    });
    await verifyEntry(next, "003");
    await expect(doctorSession.getByRole("status").filter({ hasText: "The previous action is still unconfirmed." })).toBeVisible();
    await doctorSession.unroute("**/api/consultation");
    await doctorSession.reload();
    await expect(doctorSession.getByRole("status").filter({ hasText: "Consultation started." })).toBeVisible();
    await expect(current.getByRole("heading", { name: "Token 002 · completed" })).toBeVisible();
    await expect(next.getByRole("heading", { name: "Token 003 · consulting" })).toBeVisible();
    await expect(next.getByText(/Arrival recorded/u)).toBeVisible();

    await doctorSession.context().setOffline(true);
    await expect(doctorSession.getByRole("button", { name: "Finish consultation" })).toHaveCount(0);
    await doctorSession.context().setOffline(false);
    await next.getByRole("button", { name: "Finish consultation" }).click();
    await expect(next.getByText("Documentation pending", { exact: true })).toBeVisible();
    await next.getByRole("button", { name: "Consultation note" }).click();
    await next.getByLabel("Short consultation note").fill("Synthetic confidential consultation note");
    await next.getByRole("button", { name: "Finalize note" }).click();
    await expect(next.getByText("Documented", { exact: true })).toBeVisible();

    try {
      await desk.getByRole("button", { name: "Refresh queue" }).click();
    } catch (error) {
      const queue=await desk.evaluate(()=>({
        route:location.pathname+location.hash.split("?")[0],
        online:navigator.onLine,
        heading:document.querySelector("main h1")?.textContent?.trim().slice(0,80),
      })).catch(()=>({pageUnavailable:true}));
      console.info("Reception queue refresh diagnostics",queue);
      throw error;
    }
    await expect(second.getByText("Documented", { exact: true })).toBeVisible();
    await expect(second.getByRole("button", { name: "Consultation note" })).toHaveCount(0);
    await expect(second.getByText("Synthetic confidential consultation note")).toHaveCount(0);
    const refreshed = await desk.request.post(hospital + "/api/consultation", {
      headers: { Origin: hospital, "X-OCAIS-Request": "1" }, data: { action: "read", doctorId },
    });
    expect(refreshed.ok()).toBe(true);
    const { rows } = await refreshed.json();
    const denied = await desk.request.post(hospital + "/api/consultation", {
      headers: { Origin: hospital, "X-OCAIS-Request": "1" },
      data: { action: "note_read", doctorId, visitId: rows.find((row: { token: number }) => row.token === 3).id },
    });
    expect(denied.status()).toBe(409);
  });
  await test.step("Phase 7I.1 signed cash and independently reviewed remittance recover interrupted commands", async () => {
    const [financeMaker,financeReviewer]=await Promise.all([browser.newPage(),browser.newPage()]);
    financeMaker.setDefaultTimeout(20000);
    financeReviewer.setDefaultTimeout(20000);
    const name="श्री क्षेत्र रुग्णालय";
    sql(`update public.hospitals set name='${name}' where id='${branch}';
      insert into ocais_private.desk_cash_hospitals(hospital_id,expires_at)
      values('${branch}',now()+interval '30 minutes');
      insert into ocais_private.desk_cash_collectors(hospital_id,actor,expires_at)
      values('${branch}','${receptionEnrollment.account}',now()+interval '30 minutes')`);
    try {
      await desk.goto(hospital+"/dashboard#booking");
      await desk.getByText("Patient lookup or registration",{exact:true}).click();
      await desk.getByLabel("Full name",{exact:true}).fill("Synthetic Cash Patient");
      await desk.getByLabel("Age",{exact:true}).fill("42");
      await desk.getByLabel("Patient consents to desk registration").check();
      await desk.getByRole("button",{name:"Register desk patient"}).click();
      await expect(desk.getByText("Desk patient registered",{exact:true})).toBeVisible();
      await desk.getByLabel("Doctor",{exact:true}).selectOption({label:"Synthetic Doctor"});
      await desk.getByLabel("Patient is physically present").check();
      await desk.getByLabel("Service fee").selectOption("paid");
      // The live stream intentionally rotates every 24 seconds. A valid lease
      // must retain this in-progress booking form while a new stream opens.
      await desk.waitForRequest(request => request.url().endsWith("/api/live"), { timeout: 35000 });
      await expect(desk.getByLabel("Service fee")).toHaveValue("paid");
      await expect(desk.getByLabel("Patient is physically present")).toBeChecked();
      await desk.getByRole("button",{name:"Confirm desk booking"}).click();
      const collectCash=desk.getByRole("button",{name:"Collect cash"});
      await expect(collectCash).toBeEnabled();
      const reservation=sql(`select id from ocais_private.booking_reservations where hospital_id='${branch}'
        and amount_paise=2000 and state='reserved' order by created_at desc limit 1`);
      expect(reservation).toMatch(/^[a-f0-9-]{36}$/u);
      const denied=await desk.request.post(hospital+"/api/reception",{
        headers:{origin:hospital,"x-ocais-request":"1"},
        data:{action:"cash_confirm",reservationId:reservation,request:randomUUID(),cashReceived:true},
      });
      expect(denied.status()).toBe(403);
      await collectCash.click();
      await desk.getByRole("checkbox",{name:"I received exactly INR 20 in this isolated test."}).check();
      await desk.getByRole("button",{name:"Confirm test cash receipt"}).click();
      await expect(desk.getByRole("heading",{name:"Payment receipt"})).toBeVisible();
      await expect(desk.getByText("Hospital: "+name,{exact:true})).toBeVisible();
      const receipt=desk.waitForEvent("download",{timeout:20000});
      await desk.getByRole("button",{name:"Download receipt PDF"}).click();
      const file=await receipt;
      expect(readFileSync(await file.path()).subarray(0,5).toString()).toBe("%PDF-");
      const capture=sql(`select c.payment_ref from ocais_private.payment_captures c
        join ocais_private.payment_fulfilments f on f.capture_id=c.id
        join ocais_private.payment_intents i on i.id=f.intent_id where i.reservation_id='${reservation}'`);

      await Promise.all([
        operator(financeMaker,["finance_read","finance_request"]),
        operator(financeReviewer,["finance_read","finance_review","notice_publish","report_read"]),
      ]);
      async function openFinancialReview(target:Page) {
        const [result]=await Promise.all([
          target.waitForResponse(response=>response.url().endsWith("/api/payments") &&
            response.request().postDataJSON()?.action==="read"),
          target.getByRole("button",{name:"Load financial reconciliation"}).click(),
        ]);
        expect(result.status()).toBe(200);
      }
      await openFinancialReview(financeMaker);
      const record=financeMaker.getByRole("row").filter({hasText:capture});
      await record.getByRole("button",{name:"Submit proposal"}).click();
      await financeMaker.getByLabel("Amount in paise").fill("2000");
      const reference="synthetic-remittance-"+randomUUID();
      await financeMaker.getByLabel("Bank or provider reference").fill(reference);
      await financeMaker.getByLabel("Evidence reference").fill("Verified synthetic bank evidence");
      await financeMaker.getByRole("checkbox",{name:"I reviewed the evidence and confirm this command."}).check();

      async function interruptOnce(target:Page,action:string) {
        await target.route("**/api/payments",async route=>{
          if (route.request().postDataJSON()?.action!==action) {await route.continue();return;}
          const committed=await route.fetch();
          expect(committed.status()).toBe(200);
          await route.abort();
        },{times:1});
      }
      await interruptOnce(financeMaker,"propose");
      await financeMaker.getByRole("button",{name:"Confirm command"}).click();
      await expect(financeMaker.getByRole("alert").filter({hasText:"The outcome is unconfirmed."})).toBeVisible();
      await financeMaker.reload();
      await openFinancialReview(financeMaker);
      await financeMaker.getByRole("button",{name:"Recover pending command"}).click();
      await expect(financeMaker.getByRole("status").filter({hasText:"Financial command recorded."})).toBeVisible();
      const own=financeMaker.getByRole("row").filter({hasText:reference});
      await expect(own.getByText("Pending",{exact:true})).toBeVisible();
      await expect(own.getByRole("button",{name:"Approve independently"})).toHaveCount(0);

      await financeReviewer.goto(admin+"/dashboard");
      await openFinancialReview(financeReviewer);
      const independent=financeReviewer.getByRole("row").filter({hasText:reference});
      await independent.getByRole("button",{name:"Approve independently"}).click();
      await financeReviewer.getByRole("checkbox",{name:"I reviewed the evidence and confirm this command."}).check();
      await interruptOnce(financeReviewer,"approve");
      await financeReviewer.getByRole("button",{name:"Confirm command"}).click();
      await expect(financeReviewer.getByRole("alert").filter({hasText:"The outcome is unconfirmed."})).toBeVisible();
      await financeReviewer.getByRole("button",{name:"Recover pending command"}).click();
      await expect(independent.getByText("Approved",{exact:true})).toBeVisible();
      expect(sql(`select count(*) from ocais_private.finance_journals j join ocais_private.finance_proposals p
        on p.id=j.source_id where p.reference='${reference}' and j.purpose='remittance'`)).toBe("1");
      await test.step("Phase 7K signed authority, localized exports and audience-scoped notices", async () => {
        const dashboard=financeReviewer.getByRole("region",{name:"Reports and analytics"});
        await dashboard.getByRole("button",{name:"Load report"}).click();
        await expect(dashboard.getByRole("heading",{name:"Booking revenue"})).toBeVisible();
        await expect(dashboard.locator("dt").filter({hasText:"Gross cash collections"})).toBeVisible();

        sql("insert into ocais_private.reporting_policy(singleton,minimum_cohort,export_lifetime,environment) values(true,2,interval '5 minutes','synthetic')");
        try {
          await desk.goto(hospital+"/dashboard#activity");
          const reports=desk.getByRole("region",{name:"Reports and analytics"});
          await reports.getByLabel("Report",{exact:true}).selectOption("finance");
          await reports.getByRole("button",{name:"Load report"}).click();
          await expect(reports.locator("dt").filter({hasText:"Gross cash collections"})).toBeVisible();
          await expect(reports.getByText(/₹\s*20\.00/u)).toBeVisible();
          const xlsx=desk.waitForEvent("download");
          await reports.getByRole("button",{name:"Export XLSX"}).click();
          expect(readFileSync(await (await xlsx).path()).subarray(0,2).toString()).toBe("PK");

          await desk.getByRole("combobox",{name:"Language"}).selectOption("hi");
          const hindi=desk.getByRole("region",{name:"रिपोर्ट और विश्लेषण"});
          const csvDownload=desk.waitForEvent("download");
          await hindi.getByRole("button",{name:"निर्यात CSV"}).click();
          const csv=readFileSync(await (await csvDownload).path(),"utf8");
          expect(csv).toContain("कुल नकद संग्रह");
          expect(csv).toContain(",2000");
          const hindiPdf=desk.waitForEvent("download");
          await hindi.getByRole("button",{name:"निर्यात PDF"}).click();
          const hindiBytes=readFileSync(await (await hindiPdf).path());
          expect(hindiBytes.subarray(0,5).toString()).toBe("%PDF-");
          const hindiStreams=[...hindiBytes.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/gu)]
            .map(match=>{try{return inflateSync(Buffer.from(match[1],"latin1")).toString("latin1");}catch{return match[1];}}).join("\n");
          expect(hindiStreams).toContain("/ActualText");
          const hindiEscapes:Record<string,string>={t:"\t",r:"\r",n:"\n",b:"\b",f:"\f"};
          const hindiDecoded=hindiStreams.replace(/\\([\\()])/gu,"$1").replace(/\\([trnbf])/gu,(_,key:string)=>hindiEscapes[key]);
          expect(hindiDecoded.includes(Buffer.from("कुल नकद संग्रह","utf16le").swap16().toString("latin1"))).toBe(true);
          const viewport=desk.viewportSize()!;
          await desk.setViewportSize({width:390,height:844});
          expect(await hindi.evaluate(element=>element.scrollWidth<=element.clientWidth+2)).toBe(true);
          await desk.setViewportSize(viewport);

          await desk.getByRole("combobox",{name:"भाषा"}).selectOption("mr");
          const localized=desk.getByRole("region",{name:"अहवाल आणि विश्लेषण"});
          const pdf=desk.waitForEvent("download");
          await localized.getByRole("button",{name:"निर्यात PDF"}).click();
          const file=readFileSync(await (await pdf).path());
          expect(file.subarray(0,5).toString()).toBe("%PDF-");
          const streams=[...file.toString("latin1").matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/gu)]
            .map(match=>{try{return inflateSync(Buffer.from(match[1],"latin1")).toString("latin1");}catch{return match[1];}}).join("\n");
          expect(streams).toContain("/ActualText");
          const escapes:Record<string,string>={t:"\t",r:"\r",n:"\n",b:"\b",f:"\f"};
          const decoded=streams.replace(/\\([\\()])/gu,"$1").replace(/\\([trnbf])/gu,(_,key:string)=>escapes[key]);
          expect(decoded.includes(Buffer.from("एकूण रोख संकलन","utf16le").swap16().toString("latin1"))).toBe(true);
          const inspector=await desk.context().newCDPSession(desk);
          const {nodes}=await inspector.send("Accessibility.getFullAXTree");
          expect(nodes.some(node=>node.role?.value==="button" && node.name?.value==="निर्यात PDF")).toBe(true);
          await inspector.detach();
          await desk.getByRole("combobox",{name:"भाषा"}).selectOption("en");
        } finally {
          sql("delete from ocais_private.reporting_policy");
        }

        const editor=financeReviewer.getByRole("region",{name:"Maintenance announcements"});
        await editor.getByRole("button",{name:"Manage announcements"}).click();
        await editor.getByLabel("English",{exact:true}).fill("Synthetic scheduled hospital maintenance");
        await editor.getByLabel("हिन्दी",{exact:true}).fill("अस्पताल की परीक्षण रखरखाव सूचना");
        await editor.getByLabel("मराठी",{exact:true}).fill("रुग्णालयाची चाचणी देखभाल सूचना");
        await editor.getByLabel("hospital",{exact:true}).check();
        await editor.getByLabel("display",{exact:true}).check();
        await editor.getByLabel("Hospital ID for a hospital-only notice").fill(branch);
        const dates=await financeReviewer.evaluate(()=>{
          const date=(shift:number)=>new Date(Date.now()+shift-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
          return [date(-60000),date(5*60000)];
        });
        await editor.getByLabel("Start (device local time)").fill(dates[0]);
        await editor.getByLabel("Expiry (device local time)").fill(dates[1]);
        await editor.getByRole("button",{name:"Save draft"}).click();
        await expect(editor.getByRole("heading",{name:"Announcement preview"})).toBeVisible();
        await editor.getByRole("button",{name:"Publish",exact:true}).click();
        await expect(editor.getByText("Published",{exact:true})).toBeVisible();
        await desk.reload();
        await expect(desk.getByText("Synthetic scheduled hospital maintenance",{exact:true})).toBeVisible();
        const noticeDevice=randomUUID(),noticeKey=randomBytes(32).toString("hex");
        const noticeDoctor=sql(`select id from public.doctors where hospital_id='${branch}' and full_name='Synthetic Doctor'`);
        expect(noticeDoctor).toMatch(/^[a-f0-9-]{36}$/u);
        sql(`insert into public.hospital_devices(device_id,hospital_id,doctor_id,device_type) values('${noticeDevice}','${branch}','${noticeDoctor}','DISPLAY');
          insert into ocais_private.station_leases(device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
          values('${noticeDevice}','${branch}','${noticeDoctor}','DISPLAY','${receptionEnrollment.account}',now(),extensions.digest('${noticeKey}','sha256'),now()+interval '10 minutes')`);
        const noticeDisplay=await browser.newPage();
        try {
          await noticeDisplay.goto("http://127.0.0.1:4393/");
          await expect(noticeDisplay.getByText("Synthetic scheduled hospital maintenance",{exact:true})).toHaveCount(0);
          await noticeDisplay.getByLabel("Station ID").fill(noticeDevice);
          await noticeDisplay.getByLabel("Station credential").fill(noticeKey);
          await noticeDisplay.getByRole("button",{name:"Connect display"}).click();
          await expect(noticeDisplay.getByText("Synthetic scheduled hospital maintenance",{exact:true})).toBeVisible();
          await noticeDisplay.getByRole("button",{name:"Disconnect display"}).click();
          await expect(noticeDisplay.getByText("Synthetic scheduled hospital maintenance",{exact:true})).toHaveCount(0);
        } finally { await noticeDisplay.close(); }
        await editor.getByRole("button",{name:"Withdraw",exact:true}).click();
        await expect(editor.getByText("Withdrawn",{exact:true})).toBeVisible();
        await desk.reload();
        await expect(desk.getByText("Synthetic scheduled hospital maintenance",{exact:true})).toHaveCount(0);
      });
    } finally {
      sql(`update public.hospitals set name='Synthetic Branch' where id='${branch}'`);
      await Promise.allSettled([financeMaker.close(),financeReviewer.close()]);
    }
  });
  await test.step("One synthetic patient completes a new paid visit and reporting after onboarding", async () => {
    await doctorSession.goto(hospital + "/dashboard#assigned");
    const previousCashVisit = doctorSession.getByRole("article", { name: "Token 004" });
    await previousCashVisit.getByRole("button", { name: "Confirm entry", exact: true }).click();
    await previousCashVisit.getByRole("checkbox", { name: /verified the patient and saw them enter/u }).check();
    await previousCashVisit.getByRole("button", { name: "Confirm entry for token 004" }).click();
    await previousCashVisit.getByRole("button", { name: "Finish consultation" }).click();
    await expect(previousCashVisit.getByRole("heading", { name: "Token 004 · completed" })).toBeVisible();

    const operations = async () => {
      const response = await doctorSession.request.post(hospital + "/api/reports", {
        headers: { Origin: hospital, "X-OCAIS-Request": "1" },
        data: { action: "read", kind: "operations", period: "daily", anchor: workDate },
      });
      expect(response.status()).toBe(200);
      const report = await response.json();
      expect(report.scope.role).toBe("doctor");
      expect(typeof report.data.totals.completed).toBe("number");
      return report.data.totals.completed as number;
    };
    const completedBefore = await operations();
    await patientView.goto(quotedUrl);
    await patientView.getByRole("button", { name: "Reserve capacity" }).click();
    await expect(patientView.getByRole("heading", { name: "Checkout", exact: true })).toBeVisible();
    await patientView.getByRole("button", { name: "Dynamic UPI QR" }).click();
    await expect(patientView.getByRole("img", { name: "Isolated test payment QR" })).toBeVisible();
    await patientView.getByRole("button", { name: "Confirm simulated capture" }).click();
    await expect(patientView.getByRole("heading", { name: "Your visit" })).toBeVisible();
    await expect(patientView.getByText("005", { exact: true })).toBeVisible();
    const newVisitUrl = patientView.url();
    const reservation = new URLSearchParams(new URL(newVisitUrl).hash.split("?")[1]).get("reservation");
    expect(reservation).toMatch(/^[a-f0-9-]{36}$/u);
    await desk.goto(hospital + "/dashboard#queue");
    const arrivalVisit = desk.getByRole("article", { name: "Token 005" });
    await arrivalVisit.getByRole("button", { name: "Record arrival", exact: true }).click();
    await arrivalVisit.getByRole("checkbox", { name: /verified the patient is physically present/u }).check();
    await arrivalVisit.getByRole("button", { name: "Record arrival for token 005" }).click();
    await patientView.goto(patient + "/dashboard#live");
    const trackedVisit = patientView.getByRole("article").filter({ hasText: /Token 005\b/u });
    await expect(trackedVisit).toHaveCount(1);
    await expect(trackedVisit.getByText("Arrival verified", { exact: true })).toBeVisible();
    await doctorSession.goto(hospital + "/dashboard#assigned");
    const consultVisit = doctorSession.getByRole("article", { name: "Token 005" });
    await consultVisit.getByRole("button", { name: "Confirm entry", exact: true }).click();
    await consultVisit.getByRole("checkbox", { name: /verified the patient and saw them enter/u }).check();
    await consultVisit.getByRole("button", { name: "Confirm entry for token 005" }).click();
    await expect(consultVisit.getByRole("heading", { name: "Token 005 · consulting" })).toBeVisible();
    await consultVisit.getByRole("button", { name: "Finish consultation" }).click();
    await expect(consultVisit.getByRole("heading", { name: "Token 005 · completed" })).toBeVisible();
    await patientView.goto(newVisitUrl);
    await expect(patientView.getByText("Completed", { exact: true })).toBeVisible();
    expect(sql(`select a.patient_id||':'||a.token_number||':'||a.state
       from public.appointments a join ocais_private.booking_reservations r on r.appointment_id=a.id where r.id='${reservation}'`))
      .toBe(ownerBefore + ":5:COMPLETED");
    await patientView.goto(patient + "/dashboard#payments");
    await patientView.getByRole("button", { name: "Load authorized payments" }).click();
    await expect(patientView.getByText("Token: 005", { exact: true })).toBeVisible();
    await patientView.goto(patient + "/dashboard#notifications");
    await expect(patientView.getByText("Your appointment is confirmed. View your assigned token.")).not.toHaveCount(0);
    await expect(patientView.getByText("Payment verified. Your receipt is available.")).not.toHaveCount(0);
    expect(await operations()).toBe(completedBefore+1);
  });
  await desk.goto(hospital+"/dashboard#activity");
  await desk.getByRole("button",{name:"Load delivery status"}).click();
  await expect(desk.getByText(/Essential failures/)).toBeVisible();
  await page.goto(admin+"/dashboard");
  await page.getByRole("button",{name:"Load delivery status"}).click();
  await expect(page.getByText(/Synthetic expense/)).toBeVisible();
  await desk.close();
  expect((await post(member, { action: "status" }, hospital)).ok()).toBe(false);
  expect(sql(`select version from ocais_private.branch_cases where id='${branch}'`)).toBe(String(version));
  // The patient, queue, finance and reporting journey can outlive recent MFA.
  await Promise.all([maker.ensureRecentSignIn(), reviewerAccount.ensureRecentSignIn()]);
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
  await run(page, "reactivate");
  await run(reviewer, "decide");
  const proposer = await browser.newPage();
  await operator(proposer, ["staff_review"]);
  await reviewerAccount.ensureRecentSignIn();
  const proposal = await staffCommand(proposer, "staff", "protected_propose", {
    hospitalId: branch,
    targetStaffId: doctorEnrollment.account,
    operation: "credential_reset",
    reason: "Synthetic credential incident",
  }, admin);
  const decision = {
    action: "protected_decide", hospitalId: branch, id: proposal.id, version: proposal.version,
    decision: "approve", reason: "Independently verified synthetic incident",
  };
  expect((await staffPost(proposer, decision, admin)).status()).toBe(403);
  expect((await staffPost(reviewer, decision, admin)).status()).toBe(200);
  expect((await staffPost(doctorSession, { action: "list" })).status()).toBe(403);
  await patientView.goto(patient + "/dashboard#doctors");
  await expect(patientView.getByRole("status").filter({ hasText: "Checked" })).toBeVisible();
  await expect(patientView.getByRole("heading", { name: "Synthetic Doctor", exact: true })).toHaveCount(0);
  await patientView.close();
  await doctorSession.close();
  await proposer.close();
  sql(`update ocais_private.privileged_delegations set revoked_at=now() where operator_mapping in
    (select id from ocais_private.verified_operators where operator_id='${makerId}')`);
  expect((await post(page, { action: "read" })).ok()).toBe(false);
  await member.close();
  await reviewer.close();
});

test("branch revision requires fresh authentication without losing optimistic concurrency", async ({ page }) => {
  const maker = await operator(page, ["request"]);
  const branchId = randomUUID();
  const save = (version: number) => page.request.post(admin + "/api/branch", {
    headers: { origin: admin, "x-ocais-request": "1" },
    data: { request: randomUUID(), branch: branchId, action: "save", version, profile: { name: "Synthetic revision" } },
  });
  expect((await save(0)).status()).toBe(200);
  const age = sql(`update public.app_sessions s set created_at=least(s.created_at,clock_timestamp()-interval '121 seconds')
    from auth.sessions n join public.platform_operators o on o.auth_user_id=n.user_id
    where s.auth_session_id=n.id and s.portal='admin' and o.id='${maker.id}' returning s.assurance`);
  expect(age).toBe("mfa");
  expect((await save(1)).status()).toBe(409);
  expect(sql(`select version from ocais_private.branch_cases where id='${branchId}'`)).toBe("1");
  await maker.ensureRecentSignIn();
  expect((await save(1)).status()).toBe(200);
  expect((await save(1)).status()).toBe(409);
  expect(sql(`select version from ocais_private.branch_cases where id='${branchId}'`)).toBe("2");
});
