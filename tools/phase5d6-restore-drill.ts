import { spawnSync } from 'node:child_process';
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, resolve } from 'node:path';
import { createAuthService } from '../packages/auth/src/service';
import { createPortalSessionStore } from '../packages/auth/src/portal-session';
import { createTotp, decryptTotp, encryptTotp, rewrapTotp } from '../packages/auth/src/totp';
import { hashPin } from '../packages/auth/src/credentials';
import { hashToken } from '../packages/auth/src/sessions';
import { createIsolatedAuthClient, getServerClient } from '../packages/database/src';
import { fixtureLiteral as q, seedSyntheticHospitalFactor, seedSyntheticHospitalStaff } from './synthetic-platform';

const requireAuth = createRequire(resolve('packages/auth/package.json'));
const { TOTP, Secret } = requireAuth('otpauth') as typeof import('otpauth');
const source = 'supabase_db_ocais-phase5d6-5be311c';
const target = 'ocais-phase5d6-restore-5be311c';
const local = 'http://127.0.0.1:59521';
const targetDb = 'phase5d6_restore_' + randomBytes(5).toString('hex');
const originalDb = 'postgres';

function check(condition: unknown, step: string): asserts condition {
  if (!condition) throw new Error(step);
}
function docker(step: string, args: string[], input?: Buffer) {
  const result = spawnSync('docker', args, { input, maxBuffer: 32 * 1024 * 1024 });
  if (result.status !== 0) {
    // Do not echo database statements, data, provider responses, or child stderr.
    const kind = result.stderr?.toString('utf8').match(/(does not exist|already exists|permission denied|must be owner|could not extend|violates|not allowed|cannot drop|connection refused)/iu)?.[1];
    throw new Error(step + (kind ? ' (' + kind.toLowerCase() + ')' : ' (child operation failed)'));
  }
  return result.stdout;
}
function sql(container: string, catalog: string, statement: string) {
  return docker('Fixture SQL check', ['exec', '-i', container, 'psql', '-XqAtw', '-U', 'supabase_admin',
    '-d', catalog, '-v', 'ON_ERROR_STOP=1'], Buffer.from(statement)).toString('utf8').trim();
}
function hash(value: Buffer | string) {
  return createHash('sha256').update(value).digest('hex');
}
function seal(value: Buffer, key: Buffer, purpose: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from('OCAIS:5d6:synthetic:v1:' + purpose));
  const encrypted = Buffer.concat([cipher.update(value), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
}
function open(value: Buffer, key: Buffer, purpose: string) {
  if (value.length < 29) return null;
  try {
    const cipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, 12));
    cipher.setAAD(Buffer.from('OCAIS:5d6:synthetic:v1:' + purpose));
    cipher.setAuthTag(value.subarray(12, 28));
    return Buffer.concat([cipher.update(value.subarray(28)), cipher.final()]);
  } catch {
    return null;
  }
}

function catalog(container: string, database: string) {
  return sql(container, database, `
    SELECT jsonb_build_object(
      'versions',(SELECT jsonb_agg(version ORDER BY version) FROM supabase_migrations.schema_migrations),
      'relations',(SELECT jsonb_agg(jsonb_build_array(nspname,relname,relowner::regrole::text,relrowsecurity,
          ARRAY(SELECT acl::text FROM unnest(coalesce(relacl,acldefault(
            (CASE WHEN relkind='S' THEN 's' ELSE 'r' END)::"char", relowner))) acl ORDER BY acl::text))
          ORDER BY nspname,relname) FROM pg_class JOIN pg_namespace ON relnamespace=pg_namespace.oid
          WHERE nspname IN ('public','ocais_private') AND relkind IN ('r','v','S')),
      'policies',(SELECT jsonb_agg(to_jsonb(p) ORDER BY schemaname,tablename,policyname) FROM pg_policies p
          WHERE schemaname IN ('public','ocais_private')),
      'functions',(SELECT jsonb_agg(jsonb_build_array(nspname,proname,pg_get_function_identity_arguments(pg_proc.oid),proacl,prosecdef,proconfig)
          ORDER BY nspname,proname,pg_get_function_identity_arguments(pg_proc.oid)) FROM pg_proc
          JOIN pg_namespace ON pronamespace=pg_namespace.oid WHERE nspname IN ('public','ocais_private')),
      'roles',(SELECT jsonb_agg(jsonb_build_array(rolname,rolsuper,rolcanlogin,rolinherit,rolbypassrls) ORDER BY rolname)
          FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','authenticator','service_role','supabase_auth_admin'))
    );
  `);
}

async function drill() {
  const backupPath = process.argv[2];
  check(backupPath && isAbsolute(backupPath) &&
      /^D:[\\/]+OCAIS-Backups[\\/]+PHASE-5D-6-5be311c-\d{8}-\d{6}$/iu.test(realpathSync(dirname(backupPath))) &&
      /[\\/]synthetic-postgres-[a-z0-9-]+\.aesgcm$/u.test(backupPath), 'Expected a new synthetic Phase 5D.6 backup path');
  check(process.env.OCAIS_TEST_SUPABASE_URL === local && process.env.OCAIS_TEST_PSQL_CONTAINER === source &&
      process.env.OCAIS_TEST_ANON_KEY && process.env.OCAIS_TEST_SERVICE_KEY,
    'Expected the dedicated loopback fixture');
  const labels = JSON.parse(docker('Source inspection', ['inspect', source, '--format', '{{json .Config.Labels}}']).toString());
  const destination = JSON.parse(docker('Restore target inspection', ['inspect', target]).toString())[0];
  check(labels['com.supabase.cli.project'] === 'ocais-phase5d6-5be311c' &&
      typeof labels['com.supabase.cli.workdir'] === 'string' && /[\\/]phase5d6-5be311c$/u.test(labels['com.supabase.cli.workdir']),
    'Source label mismatch');
  check(destination.Config.Labels['ocais.phase5d6'] === 'restore-only' && destination.State.Running &&
      destination.HostConfig.NetworkMode === 'none' && !Object.keys(destination.HostConfig.PortBindings ?? {}).length &&
      destination.Mounts.every((mount: { Type: string }) => mount.Type === 'volume'),
    'Restore target must have no application ingress or host mounts');
  check(sql(source, originalDb, 'SELECT count(*) FROM supabase_migrations.schema_migrations;') === '28',
    'Unexpected source schema version');
  process.env.NEXT_PUBLIC_SUPABASE_URL = local;
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = process.env.OCAIS_TEST_ANON_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = process.env.OCAIS_TEST_SERVICE_KEY;

  const service = getServerClient();
  const openAuth = () => createIsolatedAuthClient();
  const beforeFactorKey = randomBytes(32);
  const afterFactorKey = randomBytes(32);
  const factorKeys = { before: beforeFactorKey, after: afterFactorKey };
  const sessionKey = randomBytes(32);
  const rateKey = randomBytes(32);
  const backupKey = randomBytes(32);
  const journalKey = randomBytes(32);
  check(new Set([beforeFactorKey, afterFactorKey, sessionKey, rateKey, backupKey, journalKey].map(hash)).size === 6,
    'Synthetic key purposes must be independent');
  const owner = randomUUID();
  const factor = randomUUID();
  const affectedStation = randomUUID();
  const controlStation = randomUUID();
  const review = randomUUID();
  const approval = randomUUID();
  const actor = randomUUID();
  const operation = randomUUID();
  const inviteHash = randomBytes(32).toString('hex');
  const scope = JSON.parse(sql(source, originalDb, `
    SELECT json_build_object('hospital',a.hospital_id,'doctor',a.doctor_id,'patient',a.patient_id)
    FROM public.appointments a WHERE NOT EXISTS (SELECT 1 FROM ocais_private.patient_recovery_cases c
      WHERE c.patient_id=a.patient_id AND c.holds)
    ORDER BY a.id LIMIT 1;
  `));
  const register = await service.auth.admin.createUser({
    email: 'hospital-' + owner + '@staff.ocais.invalid', password: randomBytes(32).toString('base64url'),
    email_confirm: true, app_metadata: { ocais_reserved: 'v1' },
  });
  check(!register.error && register.data.user, 'Synthetic native user fixture failed');
  const pin = '58293741';
  seedSyntheticHospitalStaff(local, { id: owner, hospital_id: scope.hospital, role: 'admin',
    full_name: 'Synthetic restore drill', pin_hash: await hashPin(pin), auth_user_id: register.data.user.id });
  const seed = createTotp('Synthetic restore drill').secret;
  const firstCiphertext = encryptTotp(seed, factor, 'before', beforeFactorKey);
  seedSyntheticHospitalFactor(local, owner, factor, firstCiphertext);
  const authOptions = { service, issuer: local + '/auth/v1', createAuthClient: openAuth };
  const auth = createAuthService({ ...authOptions, rateLimitKey: rateKey, totpKeys: factorKeys });
  const store = createPortalSessionStore({ ...authOptions, keyId: 'before', keys: { before: sessionKey } }, auth);
  const ip = '192.0.2.117';
  const challenge = await auth.beginOperatorChallenge('hospital', owner, pin, ip);
  check(challenge, 'Synthetic PIN authorization failed');
  const code = new TOTP({ period: 30, secret: Secret.fromHex(seed) }).generate();
  const signed = await auth.completeOperatorChallenge('hospital', challenge, code, ip);
  check(signed && await store.save(signed.token, 'hospital',
    { accessToken: signed.accessToken, refreshToken: signed.refreshToken }), 'Synthetic signed session failed');
  const digest = hashToken(signed.token)!;
  const native = sql(source, originalDb, 'SELECT auth_session_id FROM public.app_sessions WHERE token_hash=' + q(digest) + ';');
  const inventory = await service.from('hospital_devices').insert([affectedStation, controlStation].map((device) => ({
    device_id: device, hospital_id: scope.hospital, doctor_id: scope.doctor, device_type: 'DISPLAY',
  })));
  check(!inventory.error, 'Synthetic device inventory failed');
  const operator = createIsolatedAuthClient(signed.accessToken);
  for (const id of [affectedStation, controlStation]) {
    const got = await operator.rpc('manage_station_lease', { p_device_id: id, p_action: 'enroll' });
    check(!got.error && got.data?.deviceId === id, 'Synthetic station enrollment failed');
  }
  sql(source, originalDb, `
    BEGIN;
    INSERT INTO public.auth_operator_invitations(token_hash,portal,account_id,account_version,expires_at)
        SELECT ${q(inviteHash)},'hospital',id,credential_version,clock_timestamp()+interval '10 minutes'
        FROM public.staff_accounts WHERE id=${q(owner)};
    INSERT INTO ocais_private.patient_recovery_cases(id,intake_hash,state,action,patient_id,evidence_ref,corroboration_ref)
        VALUES(${q(review)},${q(randomBytes(32).toString('hex'))},'approved','replace_factor',
          ${q(scope.patient)},gen_random_uuid(),gen_random_uuid());
    INSERT INTO ocais_private.patient_recovery_audit(case_id,event,revision) VALUES(${q(review)},'drill_approved',0);
    INSERT INTO ocais_private.verified_operators(id,person_id,staff_id) VALUES(${q(actor)},gen_random_uuid(),${q(owner)});
    INSERT INTO ocais_private.privileged_suspensions(id,subject_id,reason_code,evidence_ref,subject_proof,requester_session,
        requester_proof,reviewer_session,reviewer_proof,state,review_until,decided_at,approved_until)
      VALUES(${q(approval)},${q(actor)},'authorized_suspension',gen_random_uuid(),ARRAY[gen_random_uuid()],
        gen_random_uuid(),ARRAY[gen_random_uuid()],gen_random_uuid(),ARRAY[gen_random_uuid()],
        'approved',clock_timestamp()+interval '72 hours',clock_timestamp(),clock_timestamp()+interval '15 minutes');
    COMMIT;
  `);
  const state = (container: string, database: string) => JSON.parse(sql(container, database, `
    SELECT jsonb_build_object(
      'applicationSession',EXISTS(SELECT 1 FROM public.app_sessions WHERE token_hash=${q(digest)}),
      'providerEnvelope',EXISTS(SELECT 1 FROM public.auth_provider_state WHERE token_hash=${q(digest)}),
      'nativeSession',EXISTS(SELECT 1 FROM auth.sessions WHERE id=${q(native)}),
      'boundUser',EXISTS(SELECT 1 FROM auth.users WHERE id=${q(register.data.user.id)}),
      'invitation',EXISTS(SELECT 1 FROM public.auth_operator_invitations WHERE token_hash=${q(inviteHash)}),
      'operator',(SELECT to_jsonb(s) FROM (SELECT credential_version,disabled_at FROM public.staff_accounts WHERE id=${q(owner)}) s),
      'approval',(SELECT to_jsonb(s) FROM (SELECT state,execution_id,executed_at FROM ocais_private.privileged_suspensions WHERE id=${q(approval)}) s),
      'review',(SELECT to_jsonb(s) FROM (SELECT state,holds,revoked_sessions_at,evidence_ref,corroboration_ref
            FROM ocais_private.patient_recovery_cases WHERE id=${q(review)}) s),
      'factor',(SELECT to_jsonb(s) FROM (SELECT id,last_step,encrypted_secret FROM public.auth_factors WHERE id=${q(factor)}) s),
      'stationRevocation',(SELECT revoked_at FROM ocais_private.station_leases WHERE device_id=${q(affectedStation)}),
      'liveControl',EXISTS (SELECT 1 FROM ocais_private.station_leases WHERE device_id=${q(controlStation)} AND revoked_at IS NULL),
      'appointments',(SELECT count(*) FROM public.appointments),
      'audits',(SELECT jsonb_agg(event ORDER BY id) FROM ocais_private.patient_recovery_audit WHERE case_id=${q(review)})
    );
  `));
  const before = state(source, originalDb);
  check(before.boundUser && before.applicationSession && before.providerEnvelope && before.nativeSession &&
      before.invitation && before.approval.state === 'approved' && !before.review.holds &&
      before.review.evidence_ref && !before.stationRevocation && before.liveControl && before.appointments > 0,
    'Representative stale authority was not present before backup');
  const fingerprint = hash(catalog(source, originalDb));
  const dump = docker('Source PostgreSQL custom backup', ['exec', source, 'pg_dump', '-w', '-Fc', '-U', 'supabase_admin', originalDb]);
  check(dump.subarray(0, 5).toString() === 'PGDMP', 'Invalid PostgreSQL archive format');
  const artifact = seal(dump, backupKey, 'postgres-custom');
  writeFileSync(backupPath, artifact, { flag: 'wx', mode: 0o600 });
  const persisted = readFileSync(backupPath);
  const checksum = hash(persisted);
  const altered = Buffer.from(persisted);
  altered[altered.length - 1] ^= 1;
  check(hash(artifact) === checksum && !open(persisted, randomBytes(32), 'postgres-custom') &&
      !open(altered, backupKey, 'postgres-custom') && !open(persisted, backupKey, 'journal'), 'Backup integrity negative checks failed');
  const restored = open(persisted, backupKey, 'postgres-custom');
  check(restored && restored.equals(dump), 'Backup did not authenticate exactly');
  console.log(JSON.stringify({ backupPath, bytes: persisted.length, checksum, dumpBytes: dump.length, phases: 'sealed; wrong key and corruption rejected' }));

  const revoked = await operator.rpc('manage_station_lease', { p_device_id: affectedStation, p_action: 'revoke' });
  check(!revoked.error && revoked.data?.revoked, 'Station cutoff was not recorded');
  check(await auth.revokeSession(signed.token, 'hospital'), 'Original session cutoff failed');
  const nextCiphertext = rewrapTotp(firstCiphertext, factor, 'after', factorKeys);
  check(nextCiphertext, 'Synthetic factor rotation failed');
  sql(source, originalDb, `
    BEGIN;
    UPDATE public.staff_accounts SET disabled_at=clock_timestamp() WHERE id=${q(owner)};
    DELETE FROM public.auth_operator_invitations WHERE token_hash=${q(inviteHash)};
    UPDATE ocais_private.privileged_suspensions SET state='consumed',execution_id=${q(operation)},executed_at=clock_timestamp()
      WHERE id=${q(approval)} AND state='approved';
    UPDATE ocais_private.patient_recovery_cases SET state='held', holds=true, revoked_sessions_at=clock_timestamp(),
      evidence_ref=NULL,corroboration_ref=NULL WHERE id=${q(review)} AND state='approved';
    INSERT INTO ocais_private.patient_recovery_audit(case_id,event,revision) VALUES(${q(review)},'drill_hold_and_tombstone',0);
    UPDATE public.auth_factors SET encrypted_secret=${q(nextCiphertext)}, last_step=last_step+1 WHERE id=${q(factor)};
    COMMIT;
  `);
  const latest = state(source, originalDb);
  check(!latest.nativeSession && !latest.applicationSession && !latest.providerEnvelope && !latest.invitation &&
    latest.operator.disabled_at && latest.operator.credential_version !== before.operator.credential_version &&
    latest.approval.state === 'consumed' && latest.approval.execution_id === operation &&
    latest.review.holds && latest.review.evidence_ref === null && latest.review.corroboration_ref === null &&
    latest.stationRevocation && latest.liveControl && latest.factor.last_step === before.factor.last_step + 1,
    'Independent source cutoff was not fully recorded');
  const journal = seal(Buffer.from(JSON.stringify({ checksum, latest })), journalKey, 'journal');
  const admitJournal = (candidate: Buffer | null) => {
    const verified = candidate && open(candidate, journalKey, 'journal');
    if (!verified) return null;
    const record = JSON.parse(verified.toString());
    return record.checksum === checksum ? record.latest : null;
  };
  const unrelatedJournal = seal(Buffer.from(JSON.stringify({ checksum: hash('different snapshot'), latest })), journalKey, 'journal');
  const alteredJournal = Buffer.from(journal);
  alteredJournal[alteredJournal.length - 1] ^= 1;
  check(!admitJournal(null) && !admitJournal(persisted) && !admitJournal(alteredJournal) && !admitJournal(unrelatedJournal),
    'Missing, corrupted or unrelated journal must not authorize reconciliation');

  // Two provider roles are mentioned by the database dump but are absent from
  // this standalone image's initial roles. Do not restore login credentials.
  sql(target, originalDb, `
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_functions_admin') THEN
        CREATE ROLE supabase_functions_admin NOLOGIN;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='supabase_realtime_admin') THEN
        CREATE ROLE supabase_realtime_admin NOLOGIN;
      END IF;
    END $$;
  `);
  docker('Create isolated restore database', ['exec', target, 'createdb', '-w', '-U', 'supabase_admin', '-T', 'template0', targetDb]);
  docker('Restore authenticated archive with no ingress', ['exec', '-i', target, 'pg_restore', '-w', '-U', 'supabase_admin',
    '--exit-on-error', '--single-transaction', '-d', targetDb], restored);
  check(hash(catalog(target, targetDb)) === fingerprint, 'Restored public/private schema, grants or RLS did not match');
  check(JSON.stringify(state(target, targetDb)) === JSON.stringify(before), 'Restore did not reproduce the pre-cutoff snapshot');
  const authorized = admitJournal(journal);
  check(authorized && authorized.approval.execution_id === operation && authorized.review.holds &&
      authorized.review.evidence_ref === null && authorized.stationRevocation && !authorized.invitation,
    'Independent authenticated journal required; target remains closed');
  sql(target, targetDb, `
    BEGIN;
    DELETE FROM public.app_sessions WHERE token_hash=${q(digest)} AND auth_session_id=${q(native)};
    DELETE FROM public.auth_operator_invitations WHERE token_hash=${q(inviteHash)} AND account_id=${q(owner)};
    UPDATE public.staff_accounts SET disabled_at=${q(authorized.operator.disabled_at)} WHERE id=${q(owner)};
    UPDATE public.staff_accounts SET credential_version=${q(authorized.operator.credential_version)} WHERE id=${q(owner)};
    UPDATE ocais_private.privileged_suspensions SET state='consumed',execution_id=${q(authorized.approval.execution_id)},
      executed_at=${q(authorized.approval.executed_at)} WHERE id=${q(approval)} AND state='approved';
    UPDATE ocais_private.patient_recovery_cases SET state='held',holds=true,revoked_sessions_at=${q(authorized.review.revoked_sessions_at)},
      evidence_ref=NULL,corroboration_ref=NULL WHERE id=${q(review)};
    INSERT INTO ocais_private.patient_recovery_audit(case_id,event,revision) VALUES(${q(review)},'drill_hold_and_tombstone',0);
    UPDATE public.auth_factors SET encrypted_secret=${q(authorized.factor.encrypted_secret)},last_step=${Number(authorized.factor.last_step)}
      WHERE id=${q(factor)} AND last_step=${Number(before.factor.last_step)};
    UPDATE ocais_private.station_leases SET credential_hash=NULL,revoked_at=${q(authorized.stationRevocation)}
      WHERE device_id=${q(affectedStation)} AND revoked_at IS NULL;
    COMMIT;
  `);
  const reconciled = state(target, targetDb);
  check(reconciled.nativeSession, 'Expected visible raw Auth-state limitation');
  check(JSON.stringify({ ...reconciled, nativeSession: false }) === JSON.stringify(latest) &&
      decryptTotp(reconciled.factor.encrypted_secret, factor, { after: afterFactorKey }) === seed &&
      !decryptTotp(reconciled.factor.encrypted_secret, factor, { before: beforeFactorKey }),
    'Application recovery reconciliation or factor integrity failed');
  check(sql(target, targetDb, `
    SELECT NOT has_table_privilege('authenticated','ocais_private.patient_recovery_cases','SELECT')
      AND NOT has_table_privilege('anon','ocais_private.patient_recovery_cases','SELECT')
      AND NOT has_table_privilege('service_role','ocais_private.patient_recovery_audit','DELETE');
  `) === 't', 'Restored evidence or audit access bypassed');
  console.log(JSON.stringify({ targetDb, migrations: 28, structuralDigest: fingerprint, appointments: before.appointments,
    verified: ['archive integrity', 'schema, role and RLS parity', 'pre-cutoff snapshot', 'absent journal denial',
      'app session and envelope cutoff', 'operator suspension and epoch', 'consumed approval', 'revoked invitation',
      'patient hold', 'tombstone and audit event', 'confirmed factor and replay state', 'revoked and unaffected stations'],
    release: 'denied; raw restored Auth-managed session rows remain and target has no ingress' }));
  backupKey.fill(0);
  journalKey.fill(0);
}
drill().catch((error: unknown) => {
  // Locally constructed check messages are safe. Never surface unexpected client errors.
  process.stderr.write('Synthetic drill stopped; restore ingress remains disabled.\n');
  if (error instanceof Error && error.stack?.includes('at check (')) process.stderr.write(error.message + '\n');
  if (error instanceof Error && error.stack?.includes('at docker (')) process.stderr.write(error.message + '\n');
  process.exitCode = 1;
});
