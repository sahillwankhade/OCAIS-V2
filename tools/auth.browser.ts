import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { createIsolatedAuthClient, getServerClient } from '../packages/database/src';
import { provisionOperator } from '../packages/auth/src/operator-provision';
import { createTotp, encryptTotp } from '../packages/auth/src/totp';
import { hashToken, issueOpaqueToken } from '../packages/auth/src/sessions';
import { deliverPlatformInvitation } from '../packages/auth/src/platform-enrollment';
import { deliverPatientRecoveryInvitation } from '../packages/auth/src/patient-recovery';
import { openEnvelope, sealEnvelope } from '../packages/auth/src/token-storage';
import { hashPassword } from '../packages/auth/src/credentials';
import {
  fixtureLiteral, removeSyntheticHospitalFactor, removeSyntheticPlatformOperator, seedSyntheticHospitalFactor,
  syntheticAuthSql, syntheticPlatformOperator,
} from './synthetic-platform';

const patient = 'http://127.0.0.1:4390';
const hospital = 'http://127.0.0.1:4391';
const admin = 'http://127.0.0.1:4392';
const display = 'http://127.0.0.1:4393';
const database = getServerClient();
const browserApi = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const hospitalId = randomUUID();
const foreignHospitalId = randomUUID();
const foreignStaffId = randomUUID();
const doctorId = randomUUID();
const adminId = randomUUID();
const credential = '58293741';
const password = 'saffron comes from small violet flowers';
const phone = '+15550100123';
const blockedPhone = '+15550100124';
const staff = [
  { role: 'doctor', id: randomUUID(), heading: 'Doctor dashboard' },
  { role: 'receptionist', id: randomUUID(), heading: 'Reception dashboard' },
  { role: 'admin', id: randomUUID(), heading: 'Hospital administration' },
] as const;

const secrets = new Map<string, string>();
const invitations = new Map<string, string>();
const users = new Map<string, string>();

async function ok(result: PromiseLike<{ error: unknown }>) {
  expect((await result).error).toBeNull();
}

async function openLive(url: string, headers: Record<string, string>) {
  const abort = new AbortController();
  const result = await fetch(url, { headers: { ...headers, 'X-OCAIS-Request': '1' },
    signal: AbortSignal.any([abort.signal, AbortSignal.timeout(20_000)]) });
  expect(result.status).toBe(200);
  expect(result.headers.get('cache-control')).toContain('no-store');
  const reader = result.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  return {
    async next() {
      while (!buffer.includes('\n')) {
        const chunk = await reader.read();
        if (chunk.done) throw new Error('Live response closed without a frame');
        buffer += chunk.value;
      }
      const end = buffer.indexOf('\n');
      const event = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      return event;
    },
    close: () => abort.abort(),
  };
}

async function expectLiveCutoff(stream: Awaited<ReturnType<typeof openLive>>) {
  const acknowledgedAt = Date.now();
  let frame = await stream.next();
  while (frame.type === 'snapshot') {
    // The transport may already have authorized and queued a frame before the
    // mutation returned. A new protected frame after that cutoff is a failure.
    expect(frame.checkedAt).toBeLessThanOrEqual(acknowledgedAt);
    frame = await stream.next();
  }
  expect(frame).toEqual({ type: 'unavailable' });
}

function syntheticBrowserSql(command: string) {
  return syntheticAuthSql(browserApi, command);
}

function expireSyntheticDisplay(device: string) {
  if (!/^[a-f0-9-]{36}$/u.test(device)) throw new Error('Invalid fixture station identity');
  syntheticBrowserSql("UPDATE ocais_private.station_leases SET expires_at = now() - interval '1 second' WHERE device_id = '" + device + "'");
}

function fromBase32(value: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0;
  let carry = 0;
  const bytes = [];
  for (const letter of value.toUpperCase().replace(/=+$/u, '')) {
    carry = (carry << 5) | alphabet.indexOf(letter);
    bits += 5;
    if (bits >= 8) {
      bytes.push((carry >> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes).toString('hex');
}

function code(secret: string, timestamp = Date.now()) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(timestamp / 30_000)));
  const mac = createHmac('sha1', Buffer.from(secret, 'hex')).update(counter).digest();
  return String((mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function confirm(page: Page, secret: string) {
  await page.getByLabel('Six-digit code').fill(code(secret));
  await page.getByRole('button', { name: 'Verify code' }).click();
}

async function beginPatient(page: Page, number: string, otp: string, remember = false) {
  await page.goto(patient + '/login');
  await page.getByRole('textbox', { name: 'Mobile number', exact: true }).fill(number);
  if (remember) await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Send code' }).click();
  await page.getByLabel('Six-digit code').fill(otp);
  await page.getByRole('button', { name: 'Verify code' }).click();
}

test.beforeAll(async () => {
  await ok(database.from('hospitals').insert({
    id: hospitalId, name: 'Batch B synthetic hospital', address: 'Fixture', city: 'Pune', state: 'Maharashtra',
    pincode: '000000', phone: '0000000000', email: 'fixture@example.test',
  }));
  await ok(database.from('hospitals').insert({
    id: foreignHospitalId, name: 'Other synthetic hospital', address: 'Fixture', city: 'Pune', state: 'Maharashtra',
    pincode: '000000', phone: '0000000000', email: 'other-fixture@example.test',
  }));
  await ok(database.from('staff_accounts').insert({
    id: foreignStaffId, hospital_id: foreignHospitalId, full_name: 'Other synthetic operator',
    role: 'receptionist', pin_hash: 'pending_phase_5',
  }));
  await ok(database.from('doctors').insert({
    id: doctorId, hospital_id: hospitalId, full_name: 'Synthetic doctor', specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'B-01',
  }));
  for (const account of staff) {
    await ok(database.from('staff_accounts').insert({
      id: account.id, hospital_id: hospitalId, full_name: 'Synthetic operator', role: account.role,
      doctor_id: account.role === 'doctor' ? doctorId : null, pin_hash: 'pending_phase_5',
    }));
    const result = await provisionOperator(database, { accountId: account.id, portal: 'hospital', hospitalId, credential, operatorReference: randomUUID() });
    invitations.set(account.id, result.invitation);
  }
  for (const account of [staff[1].id, staff[2].id, adminId]) {
    const factorId = randomUUID();
    const { secret } = createTotp('Synthetic');
    secrets.set(account, secret);
    const encrypted = encryptTotp(secret, factorId, 'v1', Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url'));
    if (account === adminId) {
      await syntheticPlatformOperator(database, browserApi, account, await hashPassword(password, async () => false),
        { id: factorId, encrypted });
    } else {
      seedSyntheticHospitalFactor(browserApi, account, factorId, encrypted);
    }
  }
  for (const account of [...staff.map((record) => record.id), adminId]) {
    const { data } = await database.rpc('lookup_reserved_principal', { p_account_id: account, p_portal: account === adminId ? 'admin' : 'hospital' });
    users.set(account, data);
  }
  await ok(database.from('patients').insert({ phone: ' +1 555-010-0124 ', prn: randomUUID(), full_name: 'Synthetic historical record', age: 30 }));
});

test.afterAll(async () => {
  for (const [account, user] of users) {
    const portal = account === adminId ? 'admin' : 'hospital';
    await database.rpc('invalidate_operator_sessions', { p_account_id: account, p_portal: portal, p_reset_mfa: false });
    await database.from('auth_operator_invitations').delete().eq('account_id', account);
    if (portal === 'admin') removeSyntheticPlatformOperator(browserApi, account);
    else {
      removeSyntheticHospitalFactor(browserApi, account);
      syntheticAuthSql(browserApi, "DELETE FROM public.staff_accounts WHERE id='" + account + "'");
    }
    if (user) await database.auth.admin.deleteUser(user);
  }
  await database.from('doctors').delete().eq('id', doctorId);
  await database.from('staff_accounts').delete().eq('id', foreignStaffId);
  await database.from('hospitals').delete().eq('id', foreignHospitalId);
  await database.from('hospitals').delete().eq('id', hospitalId);
  // A retained canonical recovery record must not roll back cleanup of the separate historical fixture.
  await ok(database.from('patients').delete().eq('phone', ' +1 555-010-0124 '));
  syntheticAuthSql(browserApi, `DELETE FROM ocais_private.patient_profiles WHERE patient_id IN
    (SELECT id FROM public.patients WHERE phone=${fixtureLiteral(phone)})`);
  const { error: retainedPatient } = await database.from('patients').delete().eq('phone', phone);
  const authUsers = await database.auth.admin.listUsers({ page: 1, perPage: 100 });
  for (const user of authUsers.data?.users ?? []) {
    const mobile = '+' + user.phone?.replace(/^\+/u, '');
    if (mobile === blockedPhone || (mobile === phone && !retainedPatient))
      await database.auth.admin.deleteUser(user.id);
  }
});

test('protects all dashboards and rejects a foreign Origin and unbound MFA completion', async ({ page, request }) => {
  for (const origin of [patient, hospital, admin]) {
    await page.goto(origin + '/dashboard');
    await expect(page).toHaveURL(origin + '/login?expired=1');
    const foreign = await request.post(origin + '/api/auth', {
      headers: { Origin: 'https://foreign.example.test', 'X-OCAIS-Request': '1' }, data: { action: 'logout' },
    });
    expect(foreign.status()).toBe(403);
    expect(foreign.headers()['cache-control']).toContain('no-store');
    const completion = await request.post(origin + '/api/auth', {
      headers: { Origin: origin, 'X-OCAIS-Request': '1' }, data: { action: 'verify-mfa', code: '101301' },
    });
    expect(completion.status()).toBe(401);
  }
  await page.goto(patient + '/login');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('hi');
  await expect(page.getByRole('heading', { name: 'मोबाइल नंबर से साइन इन करें' })).toBeVisible();
  await page.getByRole('combobox', { name: 'भाषा' }).selectOption('mr');
  await expect(page.getByRole('heading', { name: 'मोबाईल क्रमांकाने साइन इन करा' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'मोबाईल क्रमांकाने साइन इन करा' })).toBeVisible();
  await page.getByRole('combobox', { name: 'भाषा' }).selectOption('en');
  const result = await createIsolatedAuthClient().auth.signUp({
    email: 'hospital-' + randomUUID() + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'),
    options: { data: { ocais_reserved: 'v1' } },
  });
  expect(result.data.session).toBeNull();
  expect(result.error).not.toBeNull();
});

test('registers a patient using SMS, refreshes once across requests and clears the session on logout', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await beginPatient(page, phone, '709214', true);
  const firstOtpStarted = Date.now();
  await expect(page.getByRole('heading', { name: 'Set up your patient profile' })).toBeVisible();
  await page.getByLabel('Full name').fill('Synthetic portal patient');
  await page.getByLabel('Age', { exact: true }).fill('28');
  await page.getByLabel('Gender').selectOption('OTHER');
  await page.getByRole('checkbox', { name: 'I have read the privacy notice.' }).check();
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page.getByRole('heading', { name: 'Patient dashboard' })).toBeVisible();
  await expect(page.locator('.demo-label, .specialties, .today-visit')).toHaveCount(0);
  await expect(page.locator('main')).not.toContainText('Hospital A');
  const status = await page.request.get(patient + '/api/auth');
  const session = (await status.json()).session;
  expect(session.identity.role).toBe('patient');
  expect(session.expiresAt - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);

  const { data } = await database.from('app_sessions').select('token_hash').eq('portal', 'patient').single();
  const hash = data!.token_hash;
  const before = await database.from('auth_provider_state').select('encrypted_state').eq('token_hash', hash).single();
  await ok(database.from('auth_provider_state').update({ access_expires_at: new Date(0).toISOString() }).eq('token_hash', hash));
  const refreshes = await Promise.all([page.request.get(patient + '/api/auth'), page.request.get(patient + '/api/auth')]);
  const statuses = refreshes.map((item) => item.status());
  expect(statuses).toContain(200);
  expect(statuses.every((value) => value === 200 || value === 503)).toBe(true);
  const after = await database.from('auth_provider_state').select('encrypted_state,refresh_lease').eq('token_hash', hash).single();
  expect(Boolean(after.data?.encrypted_state && before.data?.encrypted_state !== after.data.encrypted_state)).toBe(true);
  expect(after.data?.refresh_lease).toBeNull();

  await page.getByRole('combobox', { name: 'Language' }).selectOption('hi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.getByRole('region', { name: 'प्रमाणक', exact: true })).toBeVisible();
  await page.getByRole('combobox', { name: 'भाषा' }).selectOption('mr');
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr');
  await expect(page.getByRole('region', { name: 'प्रमाणक', exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('combobox', { name: 'भाषा' }).selectOption('en');
  await expect(page.getByRole('region', { name: 'Authenticator', exact: true })).toBeVisible();

  const enrollment = page.waitForResponse((response) => response.url() === patient + '/api/auth' &&
    response.request().method() === 'POST' && response.request().postDataJSON()?.action === 'enroll-factor');
  const setupButton = page.getByRole('button', { name: 'Set up authenticator' });
  await setupButton.focus();
  await expect(setupButton).toBeFocused();
  await setupButton.press('Enter');
  expect((await enrollment).status()).toBe(200);
  const authenticator = page.getByRole('region', { name: 'Authenticator' });
  const manualKey = authenticator.locator('code');
  await expect(manualKey).toBeVisible();
  await expect(authenticator.getByRole('img', { name: 'Scan in your authenticator app' })).toBeVisible();
  const patientSecret = fromBase32((await manualKey.textContent()) ?? '');
  const factorCode = authenticator.getByLabel('Six-digit authenticator code');
  const enable = authenticator.getByRole('button', { name: 'Verify and enable' });
  const currentCode = code(patientSecret);
  await factorCode.fill(currentCode === '000000' ? '999999' : '000000');
  await enable.click();
  await expect(authenticator.getByRole('status')).toBeVisible();
  await expect(enable).toBeEnabled();
  await factorCode.fill(code(patientSecret, Date.now() - 30_000));
  await enable.click();
  await expect(authenticator.getByRole('status')).toHaveText('Authenticator enabled.');
  await expect(authenticator.getByRole('button', { name: 'Remove authenticator and sign out' })).toBeVisible();

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page).toHaveURL(patient + '/login');
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  // Wait only for the configured SMS cooldown, measured from the original request.
  await new Promise((resolve) => setTimeout(resolve, Math.max(0, firstOtpStarted + 31_000 - Date.now())));
  await beginPatient(page, phone, '709214');
  await expect(page.getByRole('heading', { name: 'Enter your authenticator code' })).toBeVisible();
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  const authCode = page.getByLabel('Six-digit code');
  const verifyMfa = page.getByRole('button', { name: 'Verify code' });
  const invalidLoginCode = [code(patientSecret, Date.now() - 30_000), code(patientSecret), code(patientSecret, Date.now() + 30_000)]
    .includes('000000') ? '999999' : '000000';
  await authCode.fill(invalidLoginCode);
  await verifyMfa.click();
  await expect(page.locator('p[role="alert"]')).toBeVisible();
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);

  // Enrollment consumed the previous step; verify with the current step.
  const loginStep = Math.floor(Date.now() / 30_000);
  const loginCode = code(patientSecret, loginStep * 30_000);
  await authCode.fill(loginCode);
  await verifyMfa.click();
  await expect(page.getByRole('heading', { name: 'Patient dashboard' })).toBeVisible();

  const remove = authenticator.getByRole('button', { name: 'Remove authenticator and sign out' });
  await factorCode.fill(loginCode);
  await remove.click();
  await expect(authenticator.getByRole('status')).toBeVisible();
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(200);
  await expect(remove).toBeEnabled();

  await factorCode.fill(code(patientSecret, (loginStep + 1) * 30_000));
  await remove.click();
  await expect(page).toHaveURL(patient + '/login');
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  const removed = await database.from('auth_factors').select('id').eq('portal', 'patient');
  expect(removed.error).toBeNull();
  expect(removed.data).toEqual([]);
});

test('fences patient refresh leases and revokes failed provider refresh without exposing tokens', async ({ page }) => {
  test.setTimeout(150_000);
  async function signIn() {
    // The portal deliberately suppresses another SMS request during its 30-second cooldown.
    await new Promise((resolve) => setTimeout(resolve, 31_000));
    await beginPatient(page, phone, '709214');
    await expect(page.getByRole('heading', { name: /^(Set up your patient profile|Patient dashboard)$/u })).toBeVisible();
    if (await page.getByRole('heading', { name: 'Set up your patient profile' }).isVisible()) {
      await page.getByLabel('Full name').fill('Synthetic portal patient');
      await page.getByLabel('Age', { exact: true }).fill('28');
      await page.getByLabel('Gender').selectOption('OTHER');
      await page.getByRole('checkbox', { name: 'I have read the privacy notice.' }).check();
      await page.getByRole('button', { name: 'Create profile' }).click();
    }
    await expect(page.getByRole('heading', { name: 'Patient dashboard' })).toBeVisible();
    const cookie = (await page.context().cookies(patient)).find((item) => item.name === 'ocais-local-patient');
    const digest = hashToken(cookie?.value);
    expect(digest).not.toBeNull();
    return digest!;
  }
  const digest = await signIn();
  await ok(database.from('auth_provider_state').update({
    access_expires_at: new Date(0).toISOString(), refresh_lease: randomUUID(),
    refresh_started_at: new Date().toISOString(),
  }).eq('token_hash', digest));
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(503);
  await ok(database.from('auth_provider_state').update({
    refresh_started_at: new Date(Date.now() - 61_000).toISOString(),
  }).eq('token_hash', digest));
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  const oldSession = await database.from('app_sessions').select('token_hash').eq('token_hash', digest).maybeSingle();
  expect(oldSession.data).toBeNull();

  const nextDigest = await signIn();
  const state = await database.from('auth_provider_state').select('encrypted_state').eq('token_hash', nextDigest).single();
  expect(state.error).toBeNull();
  const key = Buffer.from(process.env.OCAIS_AUTH_TOKEN_KEY!, 'base64url');
  const tokens = openEnvelope(state.data!.encrypted_state, 'patient:' + nextDigest, { v1: key }) as
    { accessToken: string; refreshToken: string } | null;
  expect(tokens?.accessToken).toBeTruthy();
  const invalidRefreshToken = 'invalid-' + randomUUID();
  await ok(database.from('auth_provider_state').update({
    encrypted_state: sealEnvelope({ accessToken: tokens!.accessToken, refreshToken: invalidRefreshToken },
      'patient:' + nextDigest, 'v1', key),
    access_expires_at: new Date(0).toISOString(),
  }).eq('token_hash', nextDigest));
  const failed = await page.request.get(patient + '/api/auth');
  expect(failed.status()).toBe(401);
  expect(await failed.text()).not.toContain(invalidRefreshToken);
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
  const revoked = await database.from('app_sessions').select('token_hash').eq('token_hash', nextDigest).maybeSingle();
  expect(revoked.data).toBeNull();
});

test('denies automatic claims of a historical patient record with the same canonical mobile number', async ({ page }) => {
  await beginPatient(page, blockedPhone, '968214');
  await page.getByLabel('Full name').fill('Synthetic unlinked applicant');
  await page.getByLabel('Age', { exact: true }).fill('28');
  await page.getByLabel('Gender').selectOption('OTHER');
  await page.getByRole('checkbox', { name: 'I have read the privacy notice.' }).check();
  await page.getByRole('button', { name: 'Create profile' }).click();
  await expect(page.locator('p[role=alert]')).toContainText('existing record');
  const { data } = await database.from('patients').select('user_id').eq('phone', ' +1 555-010-0124 ').single();
  expect(data?.user_id).toBeNull();
  expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
});

for (const account of staff) {
  test(account.role + ' signs in through the hospital role and mandatory authenticator challenge', async ({ page }) => {
    await page.goto(hospital + '/login');
    await page.getByRole('combobox', { name: 'Hospital', exact: true }).selectOption(hospitalId);
    await page.getByRole('combobox', { name: 'Role', exact: true }).selectOption(account.role);
    await page.getByLabel('Staff account ID').fill(account.id);
    await page.getByLabel('PIN', { exact: true }).fill(credential);
    let secret = secrets.get(account.id);
    if (account.role === 'doctor') {
      await page.getByText('Setting up this account for the first time?').click();
      await page.getByLabel('Enrollment invitation').fill(invitations.get(account.id)!);
    }
    await page.getByRole('button', { name: 'Continue' }).click();
    if (account.role === 'doctor') {
      await expect(page.getByRole('heading', { name: 'Set up your authenticator' })).toBeVisible();
      await expect(page.getByRole('img', { name: 'QR code for authenticator setup' })).toBeVisible();
      secret = fromBase32((await page.locator('code').textContent()) ?? '');
    }
    await confirm(page, secret!);
    await expect(page.getByRole('heading', { name: account.heading })).toBeVisible();
    await expect(page.locator('.staff-context')).toContainText('Batch B synthetic hospital');
    await expect(page.locator('.sample-tools,.metrics,a[href="#collections"]')).toHaveCount(0);
    if (account.role === 'receptionist') {
      await expect(page.getByText('Patient lookup or registration', { exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('heading', { name: 'Hospital authority' })).toBeVisible();
      await expect(page.getByText('Booking, queue and financial operations remain closed', { exact: false })).toBeVisible();
    }
    expect((await page.request.get(admin + '/api/auth')).status()).toBe(401);
    const headers = { Origin: hospital, 'X-OCAIS-Request': '1' };
    const recovery = { action: 'reset-pin', target: staff[1].id, confirmation: credential, newPin: '63819527' };
    if (account.role === 'doctor') {
      expect((await page.request.post(hospital + '/api/auth', { headers, data: recovery })).status()).toBe(401);
      expect((await page.request.post(hospital + '/api/auth', {
        headers, data: { action: 'begin', account: account.id, credential, role: account.role,
          hospital: hospitalId, invitation: invitations.get(account.id) },
      })).status()).toBe(401);
      const cookie = (await page.context().cookies(hospital)).find((item) => item.name === 'ocais-local-hospital')!;
      const hash = hashToken(cookie.value)!;
      const clocks = async () => (await database.from('app_sessions').select('created_at,expires_at,last_active_at')
        .eq('token_hash', hash).single()).data;
      const before = await clocks();
      const stream = await openLive(hospital + '/api/live', { Cookie: cookie.name + '=' + cookie.value });
      try {
        expect(await stream.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
        expect(await stream.next()).toMatchObject({ type: 'snapshot', sequence: 2 });
        expect(await clocks()).toEqual(before);
        await page.context().setOffline(true);
        await expect(page.getByRole('heading', { name: account.heading })).toHaveCount(0);
        await page.context().setOffline(false);
        await expect(page.getByRole('heading', { name: account.heading })).toBeVisible();
        expect(await clocks()).toEqual(before);
        expect((await page.request.post(hospital + '/api/auth', {
          headers: { ...headers, Origin: 'https://wrong.example' }, data: { action: 'record-activity' },
        })).status()).toBe(403);
        await page.getByRole('button', { name: 'Keep session active' }).click();
        await expect.poll(async () => (await clocks())?.last_active_at).not.toBe(before?.last_active_at);
        expect((await clocks())?.expires_at).toBe(before?.expires_at);
        const tab = await page.context().newPage();
        await tab.goto(hospital + '/dashboard');
        await tab.bringToFront();
        await expect(tab.getByRole('heading', { name: account.heading })).toBeVisible();
        await page.bringToFront();
        await page.getByRole('button', { name: 'Lock session' }).click();
        await expectLiveCutoff(stream);
        await expect(page).toHaveURL(hospital + '/login?expired=1');
        await tab.bringToFront();
        await expect(tab).toHaveURL(hospital + '/login?expired=1');
        expect((await page.request.get(hospital + '/api/auth')).status()).toBe(401);
      } finally {
        stream.close();
      }
      return;
    }
    if (account.role === 'admin') {
      const device = randomUUID();
      const otherDevice = randomUUID();
      await ok(database.from('hospital_devices').insert([
        { device_id: device, hospital_id: hospitalId, doctor_id: doctorId, device_type: 'DISPLAY' },
        { device_id: otherDevice, hospital_id: hospitalId, doctor_id: doctorId, device_type: 'SCAN' },
      ]));
      const station = async (operation: string) => {
        const result = await page.request.post(hospital + '/api/auth', {
          headers, data: { action: 'manage-station', resource: device, operation },
        });
        expect(result.status()).toBe(200);
        return (await result.json()).result;
      };
      const liveUrl = display + '/api/station?live=1';
      const enrolled = await station('enroll');
      const stationHeaders = { Authorization: 'Bearer ' + enrolled.credential, 'X-OCAIS-Device': device };
      expect((await page.request.get(liveUrl)).status()).toBe(403);
      expect((await page.request.get(liveUrl, { headers: { ...stationHeaders, 'X-OCAIS-Device': otherDevice } })).status()).toBe(403);
      const old = await openLive(liveUrl, stationHeaders);
      try {
        expect(await old.next()).toMatchObject({ type: 'snapshot', sequence: 1, data: {
          doctorName: 'Synthetic doctor', cabin: 'B-01', currentToken: null, upcomingTokens: [], delayMinutes: 0, breakState: 'none', calledToken: null, missedToken: null, recalledToken: null,
        } });
        const renewed = await station('renew');
        await expectLiveCutoff(old);
        expect((await page.request.get(liveUrl, { headers: stationHeaders })).status()).toBe(403);
        const current = await openLive(liveUrl, { ...stationHeaders, Authorization: 'Bearer ' + renewed.credential });
        try {
          const active = await current.next();
          expect(Object.keys(active.data).sort()).toEqual(['breakState', 'cabin', 'calledToken', 'currentToken', 'delayMinutes', 'doctorName', 'missedToken', 'recalledToken', 'upcomingTokens']);
          expireSyntheticDisplay(device);
          await expectLiveCutoff(current);
        } finally {
          current.close();
        }
        const rekeyed = await station('renew');
        const revocable = await openLive(liveUrl, { ...stationHeaders, Authorization: 'Bearer ' + rekeyed.credential });
        try {
          expect(await revocable.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
          await station('revoke');
          await expectLiveCutoff(revocable);
        } finally {
          revocable.close();
        }
      } finally {
        old.close();
        syntheticBrowserSql(`
          DELETE FROM ocais_private.station_leases WHERE device_id='${device}';
          DELETE FROM public.hospital_devices WHERE device_id IN ('${device}','${otherDevice}');
        `);
      }
      const target = staff[1].id;
      const before = await database.from('staff_accounts').select('credential_version').eq('id', target).single();
      const factor = await database.from('auth_factors').select('id')
        .eq('portal', 'hospital').eq('account_id', target).single();
      expect(before.error).toBeNull();
      expect(factor.error).toBeNull();
      for (const id of [target, staff[2].id, foreignStaffId]) {
        for (const action of ['reset-pin', 'reset-mfa']) {
          const result = await page.request.post(hospital + '/api/auth', {
            headers, data: { ...recovery, action, target: id },
          });
          expect(result.status()).toBe(401);
          expect(Object.keys(await result.json())).toEqual(['error']);
        }
      }
      const after = await database.from('staff_accounts').select('credential_version').eq('id', target).single();
      expect(after.data?.credential_version).toBe(before.data?.credential_version);
      expect((await database.from('auth_factors').select('id')
        .eq('portal', 'hospital').eq('account_id', target).single()).data?.id).toBe(factor.data?.id);
      const login = { action: 'begin', account: target, role: 'receptionist', hospital: hospitalId };
      expect((await page.request.post(hospital + '/api/auth', {
        headers, data: { ...login, credential: recovery.newPin },
      })).status()).toBe(401);
      const ordinary = await page.request.post(hospital + '/api/auth', { headers, data: { ...login, credential } });
      expect(ordinary.status()).toBe(200);
      expect(await ordinary.json()).toEqual({ next: 'mfa' });
      expect((await page.request.post(hospital + '/api/auth', {
        headers, data: { ...login, credential, invitation: invitations.get(target) },
      })).status()).toBe(401);
    } else {
      expect((await page.request.post(hospital + '/api/auth', { headers, data: recovery })).status()).toBe(401);
    }
    const cookie = (await page.context().cookies(hospital)).find((item) => item.name === 'ocais-local-hospital')!;
    const liveHeaders = { Cookie: cookie.name + '=' + cookie.value };
    const live = await openLive(hospital + '/api/live', liveHeaders);
    try {
      expect(await live.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
      if (account.role === 'receptionist') {
        const clocks = () => database.from('app_sessions').select('last_active_at, expires_at, created_at')
          .eq('token_hash', hashToken(cookie.value)).single();
        const before = await clocks();
        expect(before.error).toBeNull();
        const peers = await Promise.allSettled([
          openLive(hospital + '/api/live', liveHeaders),
          openLive(hospital + '/api/live', liveHeaders),
        ]);
        const opened = peers.flatMap((result) => result.status === 'fulfilled' ? [result.value] : []);
        try {
          expect(opened).toHaveLength(2);
          for (const peer of opened) expect(await peer.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
          const [disconnecting, surviving] = opened;
          disconnecting!.close();
          await expect(disconnecting!.next()).rejects.toThrow();
          expect(await surviving!.next()).toMatchObject({ type: 'snapshot', sequence: 2 });
          expect(await live.next()).toMatchObject({ type: 'snapshot', sequence: 2 });
          const after = await clocks();
          expect(after.error).toBeNull();
          expect(after.data).toEqual(before.data);
        } finally {
          for (const peer of opened) peer.close();
        }
      }
      await page.getByRole('button', { name: 'Sign out', exact: true }).click();
      await expect(page).toHaveURL(/^http:\/\/127\.0\.0\.1:4391\/login(?:\?expired=1)?$/u);
      expect((await page.request.get(hospital + '/api/auth')).status()).toBe(401);
      await expectLiveCutoff(live);
    } finally {
      live.close();
    }
  });
}


test('switches the approved hospital context across browser tabs without restoring the old cookie', async ({ page, context, request }) => {
  const id = randomUUID();
  const factorId = randomUUID();
  const { secret } = createTotp('Synthetic shared staff');
  const patientId = randomUUID();
  const appointment = randomUUID();
  let foreignGrant: string | undefined;
  const assignment = randomUUID();
  const doctorGrant = randomUUID();
  async function evidence(action: string, entityId: string, branch: string) {
    const auditId = randomUUID();
    await ok(database.from('audit_logs').insert({ id: auditId, user_id: adminId, role: 'superadmin',
      action, entity_type: 'authentication', entity_id: entityId, hospital_id: branch }));
    return auditId;
  }
  try {
    await ok(database.from('patients').insert({
      id: patientId, full_name: 'Synthetic live patient', age: 30, phone: 'fixture-' + patientId, prn: patientId,
    }));
    await ok(database.from('appointments').insert({
      id: appointment, hospital_id: hospitalId, doctor_id: doctorId, patient_id: patientId, token_number: 901,
      slot_date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()),
      slot_start_time: '23:00', slot_end_time: '23:15', notes: 'Not permitted in a live projection',
    }));
    await ok(database.from('staff_accounts').insert({ id, hospital_id: hospitalId, full_name: 'Synthetic shared staff',
      role: 'receptionist', pin_hash: 'pending_phase_5' }));
    await provisionOperator(database, { accountId: id, portal: 'hospital', hospitalId, credential, operatorReference: randomUUID() });
    seedSyntheticHospitalFactor(browserApi, id, factorId,
      encryptTotp(secret, factorId, 'v1', Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')));
    await ok(database.from('staff_identities').insert({ staff_id: id,
      verified_audit_id: await evidence('staff_identity_verified', id, hospitalId) }));
    await ok(database.from('doctors').insert({
      id: assignment, hospital_id: hospitalId, full_name: 'Synthetic shared staff',
      specialization: 'Fixture', qualifications: 'Fixture', cabin_number: 'B-02',
    }));
    syntheticAuthSql(browserApi, `
      INSERT INTO ocais_private.staff_professional_verifications
        (doctor_id,hospital_id,staff_id,version,state,professional,evidence_hash,maker_text,checker_text,decided_at)
      VALUES ('${assignment}','${hospitalId}','${id}',1,'verified',
        '{"professionalTitle":"Dr","primarySpecialty":"Fixture","qualifications":"MBBS","registrationNumber":"SYN-BROWSER","registrationAuthority":"Synthetic Council","experienceYears":0,"languages":["English"]}',
        repeat('a',64),'fixture:maker','fixture:reviewer',clock_timestamp());
    `);
    for (const [branch, role] of [[hospitalId, 'receptionist'], [foreignHospitalId, 'admin']]) {
      const membership = randomUUID();
      const grant = randomUUID();
      if (branch === foreignHospitalId) foreignGrant = grant;
      await ok(database.from('staff_memberships').insert({ id: membership, staff_id: id, hospital_id: branch,
        employee_id: 'SYN-' + id, approval_audit_id: await evidence('staff_membership_approved', membership, branch!) }));
      await ok(database.from('staff_role_grants').insert({ id: grant, membership_id: membership, hospital_id: branch,
        role, approval_audit_id: await evidence('staff_role_approved', grant, branch!) }));
      if (branch === hospitalId) {
        for (const extra of ['doctor', 'admin'] as const) {
          const grantId = extra === 'doctor' ? doctorGrant : randomUUID();
          await ok(database.from('staff_role_grants').insert({
            id: grantId, membership_id: membership, hospital_id: hospitalId, role: extra,
            doctor_id: extra === 'doctor' ? assignment : null,
            approval_audit_id: await evidence('staff_role_approved', grantId, hospitalId),
          }));
        }
      }
    }
    await page.goto(hospital + '/login');
    await page.getByRole('combobox', { name: 'Hospital', exact: true }).selectOption(hospitalId);
    await page.getByRole('combobox', { name: 'Role', exact: true }).selectOption('receptionist');
    await page.getByLabel('Staff account ID').fill(id);
    await page.getByLabel('PIN', { exact: true }).fill(credential);
    await page.getByRole('button', { name: 'Continue' }).click();
    await confirm(page, secret);
    await expect(page.getByRole('heading', { name: 'Reception dashboard' })).toBeVisible();
    await page.evaluate(() => { location.hash = 'staff'; });
    await expect(page).toHaveURL(/#staff$/);
    await expect(page.locator('nav a[aria-current]')).toHaveAttribute('href', '#overview');
    await expect(page.locator('nav a[href="#staff"], nav a[href="#collections"]')).toHaveCount(0);
    await expect(page.locator('.staff-context')).toContainText('Batch B synthetic hospital');
    const session = async () => (await (await page.request.get(hospital + '/api/auth')).json()).session;
    const initial = await session();
    const deniedSwitch = async (branch: string) => {
      const response = await page.request.post(hospital + '/api/auth', {
        headers: { Origin: hospital, 'X-OCAIS-Request': '1' },
        data: { action: 'switch-context', hospital: branch, role: 'doctor' },
      });
      expect(response.status()).toBe(401);
    };
    await deniedSwitch(foreignHospitalId);
    for (const [role, heading, destination] of [
      ['doctor', 'Doctor dashboard', 'consultation'],
      ['admin', 'Hospital administration', 'staff'],
      ['receptionist', 'Reception dashboard', 'booking'],
    ] as const) {
      const prior = (await context.cookies(hospital)).find(item => item.name === 'ocais-local-hospital')!;
      await page.getByRole('combobox', { name: 'Hospital and role', exact: true }).selectOption(hospitalId + ':' + role);
      await page.getByRole('button', { name: 'Switch context' }).click();
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      const current = await session();
      expect(current.identity).toMatchObject({ hospitalId, role, staffId: id });
      if (role === 'doctor') expect(current.identity.doctorId).toBe(assignment);
      else expect(current.identity.doctorId).toBeFalsy();
      expect(current.authenticatedAt).toBe(initial.authenticatedAt);
      expect(current.expiresAt).toBe(initial.expiresAt);
      expect((await request.get(hospital + '/api/auth', { headers: { Cookie: prior.name + '=' + prior.value } })).status()).toBe(401);
      for (const path of ['consultation', 'staff', 'booking', 'collections'])
        await expect(page.locator('nav a[href="#' + path + '"]')).toHaveCount(path === destination ? 1 : 0);
      if (role === 'admin') {
        await ok(database.from('staff_role_grants').update({
          revoked_at: new Date().toISOString(),
          revocation_audit_id: await evidence('staff_role_revoked', doctorGrant, hospitalId),
        }).eq('id', doctorGrant));
        await deniedSwitch(hospitalId);
        expect((await session()).identity.role).toBe('admin');
      }
    }
    const oldCookie = (await context.cookies(hospital)).find((item) => item.httpOnly);
    expect(oldCookie).toBeTruthy();
    const otherTab = await context.newPage();
    await otherTab.goto(hospital + '/dashboard');
    await expect(otherTab.getByRole('heading', { name: 'Reception dashboard' })).toBeVisible();
    const original = await page.request.get(hospital + '/api/auth').then((result) => result.json());
    const oldHeaders = { Cookie: oldCookie!.name + '=' + oldCookie!.value };
    const appointmentLive = hospital + '/api/live?appointment=' + appointment;
    expect((await request.get(appointmentLive, { headers: { 'X-OCAIS-Request': '1' } })).status()).toBe(403);
    const oldLive = await openLive(appointmentLive, oldHeaders);
    try {
      const first = await oldLive.next();
      expect(first).toMatchObject({ type: 'snapshot', sequence: 1, data: { id: appointment, tokenNumber: 901, manualArrivalEligible: true } });
      expect(Object.keys(first.data).sort()).toEqual(['doctorId', 'id', 'manualArrivalEligible', 'slotDate', 'state', 'tokenNumber']);
      await page.bringToFront();
      await page.getByRole('combobox', { name: 'Hospital and role', exact: true }).selectOption(foreignHospitalId + ':admin');
      await page.getByRole('button', { name: 'Switch context' }).click();
      for (const tab of [page, otherTab]) {
        await tab.bringToFront();
        await expect(tab.getByRole('heading', { name: 'Hospital administration' })).toBeVisible();
        await expect(tab.locator('.staff-context')).toContainText('Other synthetic hospital');
        await expect(tab.locator('.staff-context')).not.toContainText('Batch B');
        await expect(tab.locator('nav a[href="#booking"], nav a[href="#collections"], nav a[href="#consultation"]')).toHaveCount(0);
      }
      const active = await page.request.get(hospital + '/api/auth').then((result) => result.json());
      expect(active.session.identity).toMatchObject({ hospitalId: foreignHospitalId, role: 'admin', staffId: id });
      expect(active.session.authenticatedAt).toBe(original.session.authenticatedAt);
      expect(active.session.expiresAt).toBe(original.session.expiresAt);
      expect((await request.get(hospital + '/api/auth', { headers: oldHeaders })).status()).toBe(401);
      expect((await request.get(hospital + '/api/live', { headers: { ...oldHeaders, 'X-OCAIS-Request': '1' } })).status()).toBe(403);
      await expectLiveCutoff(oldLive);
      const newCookie = (await context.cookies(hospital)).find((item) => item.name === 'ocais-local-hospital')!;
      const newHeaders = { Cookie: newCookie.name + '=' + newCookie.value, 'X-OCAIS-Request': '1' };
      expect((await request.get(appointmentLive, { headers: newHeaders })).status()).toBe(403);
      const newLive = await openLive(hospital + '/api/live', newHeaders);
      try {
        expect(await newLive.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
        const revocation = await evidence('staff_role_revoked', foreignGrant!, foreignHospitalId);
        syntheticAuthSql(browserApi, `UPDATE public.staff_role_grants
          SET revoked_at=clock_timestamp(), revocation_audit_id='${revocation}' WHERE id='${foreignGrant}'`);
        await expectLiveCutoff(newLive);
      } finally {
        newLive.close();
      }
      const logout = await request.post(hospital + '/api/auth', {
        headers: { ...oldHeaders, Origin: hospital, 'X-OCAIS-Request': '1' }, data: { action: 'logout' },
      });
      expect(logout.ok()).toBe(true);
      expect((await page.request.get(hospital + '/api/auth')).status()).toBe(401);
    } finally {
      oldLive.close();
    }
  } finally {
    await database.from('appointments').delete().eq('id', appointment);
    await database.from('patients').delete().eq('id', patientId);
    syntheticAuthSql(browserApi, `UPDATE public.staff_identities
      SET revoked_at=clock_timestamp() WHERE staff_id='${id}' AND revoked_at IS NULL`);
    await database.rpc('invalidate_operator_sessions', { p_account_id: id, p_portal: 'hospital', p_reset_mfa: false });
    removeSyntheticHospitalFactor(browserApi, id);
  }
});

for (const reason of ['account', 'membership', 'expiration', 'authorized containment'] as const) {
  test('closes a live Hospital stream after ' + reason, async ({ context }) => {
    const id = randomUUID();
    const membership = randomUUID();
    const grant = randomUUID();
    const factorId = randomUUID();
    const { secret } = createTotp('Synthetic live revocation');
    const responder = randomUUID();
    const responderMapping = randomUUID();
    const subjectMapping = randomUUID();
    const stationId = randomUUID();
    let displayStream: Awaited<ReturnType<typeof openLive>> | undefined;
    async function approval(action: string, entityId: string) {
      const auditId = randomUUID();
      await ok(database.from('audit_logs').insert({
        id: auditId, user_id: adminId, role: 'superadmin', action,
        entity_type: 'authentication', entity_id: entityId, hospital_id: hospitalId,
      }));
      return auditId;
    }
    try {
      await ok(database.from('staff_accounts').insert({ id, hospital_id: hospitalId, full_name: 'Synthetic revocation',
        role: 'receptionist', pin_hash: 'pending_phase_5' }));
      await provisionOperator(database, { accountId: id, portal: 'hospital', hospitalId, credential, operatorReference: randomUUID() });
      seedSyntheticHospitalFactor(browserApi, id, factorId,
        encryptTotp(secret, factorId, 'v1', Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')));
      await ok(database.from('staff_identities').insert({ staff_id: id,
        verified_audit_id: await approval('staff_identity_verified', id) }));
      await ok(database.from('staff_memberships').insert({ id: membership, staff_id: id, hospital_id: hospitalId,
        employee_id: 'SYN-' + id, approval_audit_id: await approval('staff_membership_approved', membership) }));
      await ok(database.from('staff_role_grants').insert({ id: grant, membership_id: membership, hospital_id: hospitalId,
        role: 'receptionist', approval_audit_id: await approval('staff_role_approved', grant) }));
      const headers = { Origin: hospital, 'X-OCAIS-Request': '1' };
      expect((await context.request.post(hospital + '/api/auth', {
        headers, data: { action: 'begin', account: id, credential, role: 'receptionist', hospital: hospitalId },
      })).status()).toBe(200);
      expect((await context.request.post(hospital + '/api/auth', {
        headers, data: { action: 'verify-mfa', code: code(secret) },
      })).status()).toBe(200);
      const cookie = (await context.cookies(hospital)).find((item) => item.name === 'ocais-local-hospital')!;
      let responderHash: string | null = null;
      if (reason === 'authorized containment') {
        const responderFactor = randomUUID();
        const responderSecret = createTotp('Synthetic incident authority').secret;
        await syntheticPlatformOperator(database, browserApi, responder, await hashPassword(password, async () => false), {
          id: responderFactor, encrypted: encryptTotp(responderSecret, responderFactor, 'v1',
            Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')),
        });
        syntheticBrowserSql(`
          INSERT INTO ocais_private.verified_operators(id,person_id,staff_id,operator_id) VALUES
            ('${responderMapping}',gen_random_uuid(),NULL,'${responder}'),
            ('${subjectMapping}',gen_random_uuid(),'${id}',NULL);
          INSERT INTO ocais_private.privileged_delegations(operator_mapping,hospital_id,capability)
            VALUES ('${responderMapping}','${hospitalId}','contain');
        `);
        const adminHeaders = { Origin: admin, 'X-OCAIS-Request': '1' };
        expect((await context.request.post(admin + '/api/auth', { headers: adminHeaders,
          data: { action: 'begin', account: responder, credential: password } })).status()).toBe(200);
        expect((await context.request.post(admin + '/api/auth', { headers: adminHeaders,
          data: { action: 'verify-mfa', code: code(responderSecret) } })).status()).toBe(200);
        const credentialCookie = (await context.cookies(admin)).find(item => item.name === 'ocais-local-admin');
        expect(credentialCookie).toBeDefined();
        responderHash = hashToken(credentialCookie!.value);

        const station = randomBytes(32).toString('hex');
        const stationHash = createHash('sha256').update(station).digest('hex');
        await ok(database.from('hospital_devices').insert({
          device_id: stationId, hospital_id: hospitalId, doctor_id: doctorId, device_type: 'DISPLAY',
        }));
        syntheticBrowserSql(`
          INSERT INTO ocais_private.station_leases
            (device_id,hospital_id,doctor_id,device_type,enrolled_by,enrolled_at,credential_hash,expires_at)
          VALUES ('${stationId}','${hospitalId}','${doctorId}','DISPLAY','${staff[2].id}',now(),
            decode('${stationHash}','hex'),now()+interval '1 hour');
        `);
        displayStream = await openLive(display + '/api/station?live=1', {
          Authorization: 'Bearer ' + station, 'X-OCAIS-Device': stationId,
        });
        expect(await displayStream.next()).toMatchObject({ type: 'snapshot', sequence: 1 });
      }
      const liveHeaders = { ...headers, Cookie: cookie.name + '=' + cookie.value };
      const stream = await openLive(hospital + '/api/live', liveHeaders);
      try {
        const admitted = await stream.next();
        expect(admitted).toMatchObject({ type: 'snapshot', sequence: 1 });
        const now = new Date().toISOString();
        if (reason === 'account') {
          syntheticAuthSql(browserApi, `UPDATE public.staff_identities SET revoked_at=clock_timestamp() WHERE staff_id='${id}'`);
        } else if (reason === 'membership') {
          await ok(database.from('staff_memberships').update({ revoked_at: now }).eq('id', membership));
        } else if (reason === 'expiration') {
          await ok(database.from('app_sessions').update({ expires_at: now }).eq('token_hash', hashToken(cookie.value)));
        } else {
          const containment = await database.rpc('contain_compromised_operator', {
            p_actor_hash: responderHash, p_subject: subjectMapping,
            p_hospital: hospitalId, p_evidence: randomUUID(),
          });
          expect(containment.error).toBeNull();
          expect(containment.data).toBe(true);
        }
        const cutoverAt = Date.now();
        await expectLiveCutoff(stream);
        if (displayStream) {
          let frame = await displayStream.next();
          while (frame.type === 'snapshot' && frame.checkedAt < cutoverAt) frame = await displayStream.next();
          expect(frame).toMatchObject({ type: 'snapshot' });
        }
        expect((await context.request.get(hospital + '/api/live', { headers: liveHeaders })).status()).toBe(403);
        expect((await context.request.post(hospital + '/api/auth', {
          headers, data: { action: 'record-activity', context: admitted.data.context },
        })).status()).toBe(401);
      } finally {
        stream.close();
      }
    } finally {
      if (reason === 'authorized containment') {
        displayStream?.close();
        syntheticBrowserSql(`
          DELETE FROM ocais_private.station_leases WHERE device_id='${stationId}';
          DELETE FROM public.hospital_devices WHERE device_id='${stationId}';
          DELETE FROM ocais_private.privileged_suspensions WHERE subject_id='${subjectMapping}';
          DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping='${responderMapping}';
          DELETE FROM ocais_private.verified_operators WHERE id IN ('${responderMapping}','${subjectMapping}');
        `);
        await database.rpc('invalidate_operator_sessions', { p_account_id: responder, p_portal: 'admin', p_reset_mfa: false });
        await database.from('auth_operator_invitations').delete().eq('account_id', responder);
        const actor = await database.from('platform_operators').select('auth_user_id').eq('id', responder).maybeSingle();
        removeSyntheticPlatformOperator(browserApi, responder);
        if (actor.data?.auth_user_id) await database.auth.admin.deleteUser(actor.data.auth_user_id);
      }
      syntheticAuthSql(browserApi, `UPDATE public.staff_identities
      SET revoked_at=clock_timestamp() WHERE staff_id='${id}' AND revoked_at IS NULL`);
      await database.rpc('invalidate_operator_sessions', { p_account_id: id, p_portal: 'hospital', p_reset_mfa: false });
      removeSyntheticHospitalFactor(browserApi, id);
    }
  });
}

test('platform operator signs in with password and mandatory MFA', async ({ page }) => {
  await page.goto(admin + '/login');
  await page.getByLabel('Administrator account ID').fill(adminId);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
  await confirm(page, secrets.get(adminId)!);
  await expect(page.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
  expect((await page.request.get(hospital + '/api/auth')).status()).toBe(401);
  const logout = page.waitForResponse(response => response.url() === admin + '/api/auth' &&
    response.request().method() === 'POST' && response.request().postDataJSON()?.action === 'logout');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  expect((await logout).status()).toBe(200);
  await expect(page).toHaveURL(admin + '/login');
  expect((await page.request.get(admin + '/api/auth')).status()).toBe(401);
});

test('independently appoints a platform operator and requires a fresh password and TOTP login', async ({ page, browser }) => {
  const reviewer = randomUUID();
  const nominee = randomUUID();
  const email = 'prospective-operator@example.test';
  const personalPassword = 'synthetic reeds sway beside the quiet river';
  const contact = issueOpaqueToken();
  const reviewerFactor = { id: randomUUID(), ...createTotp('Synthetic reviewer') };
  const reviewerPage = await browser.newPage();
  const nomineePage = await browser.newPage();
  let reviewerUser: string | undefined;
  let conflictingUser: string | undefined;
  let sponsorCookie = '';
  let sponsorHash: string | undefined;

  async function signIn(actor: Page, id: string, credential: string, secret: string, offset = 0) {
    await actor.goto(admin + '/login');
    await actor.getByLabel('Administrator account ID').fill(id);
    await actor.getByLabel('Password', { exact: true }).fill(credential);
    await actor.getByRole('button', { name: 'Continue' }).click();
    await actor.getByLabel('Six-digit code').fill(code(secret, Date.now() + offset));
    await actor.getByRole('button', { name: 'Verify code' }).click();
    await expect(actor.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
  }
  const post = (actor: Page, data: Record<string, unknown>) => actor.request.post(admin + '/api/auth', {
    headers: { origin: admin, 'x-ocais-request': '1' }, data,
  });
  const review = (appointment: string, revision = 1, actor = reviewerPage) =>
    post(actor, { action: 'review-appointment', appointment, revision, approve: true });
  const request = () => post(page, { action: 'request-appointment', nominee, evidence: randomUUID() });
  async function approvedCase() {
    const result = await request();
    expect(result.status()).toBe(200);
    const { appointment } = await result.json();
    expect((await review(appointment)).status()).toBe(200);
    return appointment as string;
  }
  async function issue(appointment: string) {
    let value = '';
    expect(await deliverPlatformInvitation(database, sponsorCookie, appointment, async delivery => {
      expect(delivery.email).toBe(email);
      value = delivery.invitation;
    })).toBe(true);
    return value;
  }
  const prepare = (appointment: string, invitation: string, account = nominee, contactProof = contact.value) =>
    post(nomineePage, { action: 'prepare-appointment-enrollment', appointment, account, invitation, contactProof, password: personalPassword });

  try {
    reviewerUser = await syntheticPlatformOperator(database, browserApi, reviewer, await hashPassword(password, async () => false),
      { id: reviewerFactor.id, encrypted: encryptTotp(reviewerFactor.secret, reviewerFactor.id, 'v1',
        Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')) });
    await signIn(page, adminId, password, secrets.get(adminId)!, 30_000);
    await signIn(reviewerPage, reviewer, password, reviewerFactor.secret);
    sponsorCookie = (await page.context().cookies(admin)).find(item => item.name === 'ocais-local-admin')!.value;
    sponsorHash = hashToken(sponsorCookie) ?? undefined;
    syntheticBrowserSql(`
      WITH actors AS (
        INSERT INTO ocais_private.verified_operators(person_id,operator_id,ready_at)
        VALUES (gen_random_uuid(),'${adminId}',clock_timestamp()),(gen_random_uuid(),'${reviewer}',clock_timestamp())
        RETURNING id,operator_id
      ) INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability)
        SELECT id,CASE WHEN operator_id='${adminId}' THEN 'appoint_request' ELSE 'appoint_review' END FROM actors
        UNION ALL SELECT id,'contain' FROM actors WHERE operator_id='${adminId}';
    `);
    expect((await request()).status()).toBe(401);
    syntheticBrowserSql(`
      INSERT INTO ocais_private.platform_nominees(id,person_id,full_name,official_email,designation,joining_date,
        identity_evidence,contact_evidence,contact_hash,verified_at,contact_verified_at)
      VALUES ('${nominee}',gen_random_uuid(),'Synthetic nominee','${email}','Synthetic owner',current_date,
        gen_random_uuid(),gen_random_uuid(),'${contact.hash}',clock_timestamp(),clock_timestamp());
    `);

    const expired = await approvedCase();
    syntheticBrowserSql("UPDATE ocais_private.platform_appointments SET approved_until=clock_timestamp()-interval '1 second' WHERE id='" + expired + "'");
    const noDelivery = async () => { throw new Error('Invalid appointment reached the delivery boundary'); };
    expect(await deliverPlatformInvitation(database, sponsorCookie, expired, noDelivery)).toBe(false);

    const staleReviewer = await approvedCase();
    syntheticBrowserSql(`
      UPDATE ocais_private.privileged_delegations SET revoked_at=clock_timestamp()
      WHERE capability='appoint_review' AND operator_mapping IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id='${reviewer}');
    `);
    expect(await deliverPlatformInvitation(database, sponsorCookie, staleReviewer, noDelivery)).toBe(false);
    syntheticBrowserSql(`
      UPDATE ocais_private.privileged_delegations SET revoked_at=NULL
      WHERE capability='appoint_review' AND operator_mapping IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id='${reviewer}');
    `);
    expect(await deliverPlatformInvitation(database, sponsorCookie, staleReviewer, noDelivery)).toBe(false);

    const revoked = await approvedCase();
    const superseded = await issue(revoked);
    expect((await post(page, { action: 'revise-appointment', appointment: revoked, evidence: randomUUID() })).status()).toBe(200);
    expect((await prepare(revoked, superseded)).status()).toBe(401);
    expect((await review(revoked)).status()).toBe(401);
    expect((await review(revoked, 2)).status()).toBe(200);
    const contested = await issue(revoked);
    const claims = await Promise.all([prepare(revoked, contested), prepare(revoked, contested)]);
    expect(claims.map(claim => claim.status()).sort()).toEqual([200, 401]);
    const interrupted = claims.find(claim => claim.ok())!;
    const interruptedEnrollment = await interrupted.json();
    const reservedEmail = 'admin-' + nominee + '@staff.ocais.invalid';
    const unmarked = await database.auth.admin.createUser({
      email: reservedEmail, email_confirm: true, password: randomBytes(32).toString('base64url'),
    });
    expect(unmarked.error).not.toBeNull();
    const conflict = await database.auth.admin.createUser({
      email: reservedEmail, email_confirm: true, password: randomBytes(32).toString('base64url'),
      app_metadata: { ocais_reserved: 'v1', ocais_appointment: randomUUID() },
    });
    expect(conflict.error).toBeNull();
    conflictingUser = conflict.data.user!.id;
    expect((await post(nomineePage, { action: 'confirm-appointment-enrollment', appointment: revoked,
      enrollment: interruptedEnrollment.enrollment, code: code(fromBase32(interruptedEnrollment.secret)) })).status()).toBe(409);
    expect(syntheticBrowserSql("SELECT reconciliation_at IS NOT NULL FROM ocais_private.platform_appointments WHERE id='" + revoked + "'")).toBe('t');
    expect((await post(page, { action: 'revise-appointment', appointment: revoked, evidence: null })).status()).toBe(200);
    expect((await post(nomineePage, { action: 'confirm-appointment-enrollment', appointment: revoked,
      enrollment: interruptedEnrollment.enrollment, code: code(fromBase32(interruptedEnrollment.secret)) })).status()).toBe(401);
    await ok(database.auth.admin.deleteUser(conflictingUser));
    conflictingUser = undefined;

    const exhausted = await approvedCase();
    const limited = await issue(exhausted);
    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await prepare(exhausted, limited, nominee, issueOpaqueToken().value)).status()).toBe(401);
    }
    expect(syntheticBrowserSql("SELECT attempts FROM ocais_private.platform_appointments WHERE id='" + exhausted + "'")).toBe('5');
    expect(await deliverPlatformInvitation(database, sponsorCookie, exhausted, noDelivery)).toBe(false);

    const result = await request();
    expect(result.status()).toBe(200);
    const { appointment } = await result.json();
    expect((await review(appointment, 1, page)).status()).toBe(401);
    expect((await review(appointment)).status()).toBe(200);
    const first = await issue(appointment);
    syntheticBrowserSql("UPDATE ocais_private.platform_appointments SET invitation_until=clock_timestamp()-interval '1 second' WHERE id='" + appointment + "'");
    expect((await prepare(appointment, first)).status()).toBe(401);
    const previous = await issue(appointment);
    await issue(appointment);
    const invite = await issue(appointment);
    expect(await deliverPlatformInvitation(database, sponsorCookie, appointment, noDelivery)).toBe(false);
    expect((await prepare(appointment, previous)).status()).toBe(401);
    expect((await prepare(appointment, invite, randomUUID())).status()).toBe(401);
    expect((await prepare(appointment, invite, nominee, issueOpaqueToken().value)).status()).toBe(401);

    const nextAuthResponse = () => nomineePage.waitForResponse(res => res.url() === admin + '/api/auth' && res.request().method() === 'POST');
    await nomineePage.goto(admin + '/login');
    await nomineePage.getByRole('button', { name: 'Set up an approved account' }).click();
    await nomineePage.getByLabel('Administrator account ID').fill(nominee);
    await nomineePage.getByLabel('Password', { exact: true }).fill(personalPassword);
    await nomineePage.getByLabel('Appointment case ID').fill(appointment);
    await nomineePage.getByLabel('Enrollment invitation').fill(invite);
    await nomineePage.getByLabel('Contact verification code').fill(contact.value);
    const prepared = nextAuthResponse();
    await nomineePage.getByRole('button', { name: 'Continue' }).click();
    const enrollment = await (await prepared).json();
    await expect(nomineePage.getByRole('img', { name: 'QR code for authenticator setup' })).toBeVisible();
    const enrolledSecret = fromBase32(enrollment.secret);
    expect((await prepare(appointment, invite)).status()).toBe(401);
    expect((await nomineePage.request.get(admin + '/api/auth')).status()).toBe(401);
    const login = await post(nomineePage, { action: 'begin', account: nominee, credential: personalPassword });
    expect(login.status()).toBe(401);
    const confirmation = nextAuthResponse();
    await confirm(nomineePage, enrolledSecret);
    const activated = await confirmation;
    expect(activated.status()).toBe(200);
    expect(Boolean((await activated.allHeaders())['set-cookie'])).toBe(false);
    await expect(nomineePage.getByRole('heading', { name: 'Sign in to your portal' })).toBeVisible();
    expect((await post(nomineePage, { action: 'confirm-appointment-enrollment', appointment,
      enrollment: enrollment.enrollment, code: code(enrolledSecret) })).status()).toBe(401);
    expect((await nomineePage.request.get(admin + '/api/auth')).status()).toBe(401);
    await signIn(nomineePage, nominee, personalPassword, enrolledSecret, 30_000);
  } finally {
    if (sponsorHash) {
      const contain = async (account: string) => {
        const subject = syntheticBrowserSql("SELECT id FROM ocais_private.verified_operators WHERE operator_id='" + account + "'");
        if (subject) expect((await database.rpc('contain_compromised_operator', {
          p_actor_hash: sponsorHash, p_subject: subject, p_hospital: null, p_evidence: randomUUID(),
        })).data).toBe(true);
      };
      await contain(nominee);
      syntheticBrowserSql("UPDATE ocais_private.verified_operators SET ready_at=NULL WHERE operator_id='" + adminId + "'");
      await contain(reviewer);
    }
    syntheticBrowserSql(`
      DELETE FROM ocais_private.platform_appointments WHERE operator_id='${nominee}';
      DELETE FROM ocais_private.platform_nominees WHERE id='${nominee}';
      DELETE FROM ocais_private.privileged_suspensions WHERE subject_id IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN ('${adminId}','${reviewer}','${nominee}'));
      DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN ('${adminId}','${reviewer}','${nominee}'));
      DELETE FROM ocais_private.verified_operators WHERE operator_id IN ('${adminId}','${reviewer}','${nominee}');
    `);
    const { data: nomineeUser } = await database.rpc('lookup_reserved_principal', { p_account_id: nominee, p_portal: 'admin' });
    for (const id of [reviewer, nominee]) removeSyntheticPlatformOperator(browserApi, id);
    for (const user of [reviewerUser, nomineeUser, conflictingUser]) if (user) await database.auth.admin.deleteUser(user);
    await reviewerPage.close();
    await nomineePage.close();
  }
});


test('replaces a patient authenticator only after a staffed case, then requires ordinary OTP and the new factor', async ({ page, browser }) => {
  test.setTimeout(110_000);
  const requester = randomUUID();
  const reviewer = randomUUID();
  const claimant = await browser.newPage();
  const requesterPage = await browser.newPage();
  const reviewerPage = await browser.newPage();
  const operatorUsers: string[] = [];
  let patientId = '';
  let receiptHash = '';
  const headers = (origin: string) => ({ origin, 'x-ocais-request': '1' });
  const post = (actor: Page, origin: string, data: Record<string, unknown>) =>
    actor.request.post(origin + '/api/auth', { headers: headers(origin), data });
  async function signInOperator(page: Page, id: string) {
    const factor = createTotp('Synthetic recovery reviewer');
    const factorId = randomUUID();
    operatorUsers.push(await syntheticPlatformOperator(database, browserApi, id, await hashPassword(password, async () => false),
      { id: factorId, encrypted: encryptTotp(factor.secret, factorId, 'v1', Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')) }));
    await page.goto(admin + '/login');
    await page.getByLabel('Administrator account ID').fill(id);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Continue' }).click();
    await confirm(page, factor.secret);
    await expect(page.getByRole('heading', { name: 'Platform administration' })).toBeVisible();
  }

  try {
    await signInOperator(requesterPage, requester);
    await signInOperator(reviewerPage, reviewer);
    const profile = await database.from('patients').select('id').eq('phone', phone).maybeSingle();
    expect(profile.error).toBeNull();
    patientId = profile.data?.id ?? randomUUID();
    if (!profile.data) {
      const owner = await database.auth.admin.createUser({ phone, phone_confirm: true });
      expect(owner.error).toBeNull();
      await ok(database.from('patients').insert({
        id: patientId, user_id: owner.data.user!.id, phone, prn: randomUUID(), full_name: 'Synthetic recovery patient', age: 32,
      }));
    }
    // Ordinary enrollment is covered above and its account limit persists across tests.
    const oldFactor = randomUUID();
    const { secret: oldSecret } = createTotp('Synthetic already-enrolled patient');
    await ok(database.from('auth_factors').insert({
      id: oldFactor, portal: 'patient', patient_id: patientId,
      encrypted_secret: encryptTotp(oldSecret, oldFactor, 'v1', Buffer.from(process.env.OCAIS_AUTH_TOTP_KEY!, 'base64url')),
    }));
    const firstSend = Date.now();
    await beginPatient(page, phone, '709214');
    await expect(page.getByRole('heading', { name: 'Enter your authenticator code' })).toBeVisible();
    await confirm(page, oldSecret);
    const dashboard = page.getByRole('heading', { name: 'Patient dashboard' });
    await expect(dashboard).toBeVisible();
    const identity = await (await page.request.get(patient + '/api/auth')).json();
    expect(identity.session.identity.patientId).toBe(patientId);

    await claimant.goto(patient + '/login');
    await claimant.getByRole('button', { name: 'Get help recovering your account' }).click();
    await claimant.getByRole('button', { name: 'Create recovery reference' }).click();
    const referenceInput = claimant.getByLabel('Recovery reference');
    await expect(referenceInput).toHaveValue(/^[A-Za-z0-9_-]{43}$/u);
    const reference = await referenceInput.inputValue();
    receiptHash = hashToken(reference)!;
    const unknown = issueOpaqueToken().value;
    for (const action of ['recovery-status','recovery-appeal']) {
      const responses = await Promise.all([reference, unknown].map(ref => post(claimant, patient, { action, reference: ref })));
      expect(responses.map(result => result.status())).toEqual([202,202]);
      for (const result of responses) expect(await result.json()).toEqual({ received: true });
    }
    expect((await page.request.get(patient + '/api/auth')).status()).toBe(200);

    syntheticBrowserSql(`
      INSERT INTO ocais_private.patient_recovery_people(patient_id,person_id,verification_ref)
      VALUES ('${patientId}',gen_random_uuid(),gen_random_uuid());
      INSERT INTO ocais_private.verified_operators(person_id,operator_id)
      VALUES (gen_random_uuid(),'${requester}'),(gen_random_uuid(),'${reviewer}');
      INSERT INTO ocais_private.privileged_delegations(operator_mapping,capability)
      SELECT id,CASE WHEN operator_id='${requester}' THEN 'patient_recovery_request' ELSE 'patient_recovery_review' END
      FROM ocais_private.verified_operators WHERE operator_id IN ('${requester}','${reviewer}');
    `);
    const requested = await post(requesterPage, admin, {
      action: 'request-patient-recovery', reference, patient: patientId, operation: 'replace_factor',
      method: 'attended', evidence: randomUUID(), corroboration: randomUUID(),
    });
    expect(requested.status()).toBe(200);
    const { caseId } = await requested.json();
    expect((await post(reviewerPage, admin, {
      action: 'review-patient-recovery', caseId, decision: 'approve', revision: 1,
    })).status()).toBe(200);
    expect((await post(requesterPage, admin, {
      action: 'execute-patient-recovery', caseId, execution: randomUUID(),
    })).status()).toBe(200);
    expect((await page.request.get(patient + '/api/auth')).status()).toBe(401);
    await page.goto(patient + '/dashboard');
    await expect(page).toHaveURL(new RegExp(patient + '/login'));

    const cookie = (await requesterPage.context().cookies(admin)).find(item => item.name === 'ocais-local-admin');
    let invitation = '';
    expect(await deliverPatientRecoveryInvitation(database, cookie!.value, caseId, async delivery => {
      expect(delivery.phone === phone).toBe(true);
      invitation = delivery.invitation;
    })).toBe(true);
    const wait = firstSend + 5_300 - Date.now();
    if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    await claimant.getByLabel('Enrollment invitation').fill(invitation);
    await claimant.getByRole('button', { name: 'Send code' }).click();
    await claimant.getByLabel('Six-digit code').fill('709214');
    await claimant.getByRole('button', { name: 'Verify code' }).click();
    await expect(claimant.getByRole('img', { name: 'QR code for authenticator setup' })).toBeVisible();
    expect((await claimant.request.get(patient + '/api/auth')).status()).toBe(401);
    const key = fromBase32((await claimant.locator('code').textContent())!.trim());
    await confirm(claimant, key);
    await expect(claimant.getByRole('heading', { name: 'Sign in with your mobile number' })).toBeVisible();
    expect((await claimant.request.get(patient + '/api/auth')).status()).toBe(401);

    const ordinaryCooldown = firstSend + 30_500 - Date.now();
    if (ordinaryCooldown > 0) await new Promise(resolve => setTimeout(resolve, ordinaryCooldown));
    await beginPatient(claimant, phone, '709214');
    await expect(claimant.getByRole('heading', { name: 'Enter your authenticator code' })).toBeVisible();
    expect((await claimant.request.get(patient + '/api/auth')).status()).toBe(401);
    await claimant.getByLabel('Six-digit code').fill(code(key, Date.now() + 30_000));
    await claimant.getByRole('button', { name: 'Verify code' }).click();
    await expect(claimant.getByRole('heading', { name: 'Patient dashboard' })).toBeVisible();
  } finally {
    if (receiptHash) syntheticBrowserSql("DELETE FROM ocais_private.patient_recovery_audit WHERE case_id IN (SELECT id FROM " +
      "ocais_private.patient_recovery_cases WHERE intake_hash='" + receiptHash + "');" +
      "DELETE FROM ocais_private.patient_recovery_cases WHERE intake_hash='" + receiptHash + "';");
    if (patientId) syntheticBrowserSql("DELETE FROM ocais_private.patient_recovery_people WHERE patient_id='" + patientId + "'");
    syntheticBrowserSql(`
      DELETE FROM ocais_private.privileged_delegations WHERE operator_mapping IN
        (SELECT id FROM ocais_private.verified_operators WHERE operator_id IN ('${requester}','${reviewer}'));
      DELETE FROM ocais_private.verified_operators WHERE operator_id IN ('${requester}','${reviewer}');
    `);
    for (const actor of [requester, reviewer]) removeSyntheticPlatformOperator(browserApi, actor);
    for (const user of operatorUsers) await database.auth.admin.deleteUser(user);
    await claimant.close();
    await requesterPage.close();
    await reviewerPage.close();
  }
});
