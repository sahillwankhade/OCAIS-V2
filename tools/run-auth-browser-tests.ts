import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync, unlinkSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { syntheticAuthSql } from './synthetic-platform';

const resolveCli = createRequire(resolve('package.json'));
let url = process.env.OCAIS_TEST_SUPABASE_URL;
let publicKey = process.env.OCAIS_TEST_ANON_KEY;
let serviceKey = process.env.OCAIS_TEST_SERVICE_KEY;
if (!url || !publicKey || !serviceKey) {
  const local = JSON.parse(execFileSync('supabase', ['status', '-o', 'json'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  }));
  url = local.API_URL;
  publicKey = local.ANON_KEY;
  serviceKey = local.SERVICE_ROLE_KEY;
}
if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/u.test(url) || !publicKey || !serviceKey) {
  throw new Error('Authentication browser tests require isolated local Supabase');
}

const mailbox = mkdtempSync(join(tmpdir(), 'ocais-branch-test-'));
const blocklist = join(tmpdir(), 'ocais-synthetic-blocklist-' + randomUUID());
writeFileSync(blocklist, createHash('sha1').update('Password1234567').digest('hex') + '\n', { flag: 'wx' });
const fixture = randomBytes(32).toString('hex');
const fixtureDigest = createHash('sha256').update(fixture).digest('hex');
let registered = false;
try {
  syntheticAuthSql(url, `insert into ocais_private.booking_synthetic_keys values(decode('${fixtureDigest}','hex'),now()+interval '30 minutes')`);
  registered = true;
  const result = spawnSync(process.execPath, [resolveCli.resolve('@playwright/test/cli'), 'test', '--config', 'tools/playwright.auth.config.ts', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, OCAIS_BRANCH_TEST_MAILBOX: mailbox, PLAYWRIGHT_NO_COPY_PROMPT: '1', OCAIS_AUTH_KEY_ID: 'v1',
    OCAIS_AUTH_FALLBACK_KEY_ID: '', OCAIS_AUTH_FALLBACK_TOKEN_KEY: '', OCAIS_AUTH_FALLBACK_TOTP_KEY: '', OCAIS_AUTH_FALLBACK_RATE_KEY: '', OCAIS_AUTH_REWRAP_PROVIDER_STATE: 'false',
    NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey, OCAIS_PASSWORD_BLOCKLIST: blocklist,
    OCAIS_7E_SYNTHETIC_KEY: fixture,
    OCAIS_AUTH_RATE_KEY: randomBytes(32).toString('base64url'),
    OCAIS_AUTH_TOKEN_KEY: randomBytes(32).toString('base64url'), OCAIS_AUTH_TOTP_KEY: randomBytes(32).toString('base64url'),
    OCAIS_PATIENT_ORIGIN: 'http://127.0.0.1:4390', OCAIS_HOSPITAL_ORIGIN: 'http://127.0.0.1:4391',
    OCAIS_ADMIN_ORIGIN: 'http://127.0.0.1:4392' },
  });
  process.exitCode = result.status ?? 1;
} finally {
  unlinkSync(blocklist);
  rmSync(mailbox, { recursive: true, force: true });
  if (registered) syntheticAuthSql(url, `delete from ocais_private.booking_synthetic_keys where digest=decode('${fixtureDigest}','hex')`);
}
