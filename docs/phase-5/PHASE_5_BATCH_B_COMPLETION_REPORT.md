# Phase 5 Batch B progress report

**Status:** local acceptance passed. See the final section and draft PR #3 for exact-commit CI and owner review.

## Checkpoint

- Repository root is C:/Users/Sahil/OCAIS-V2. Batch B changes are in C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2.
- Branch is codex/phase-5-authentication-security. Local HEAD and open draft PR #3 still point to the approved Batch A commit 839f8f1b57f8196ece7097c5165d80ed422055a3.
- The thirteen baseline migration files are unchanged. The worktree adds 20261209075634_portal_authentication_state.sql. Hosted Supabase still has twelve applied migrations, ending at 20261209061051.

## Implemented in the worktree

| Area | Work present |
| --- | --- |
| Patient | SMS OTP request and verification, onboarding and historical-phone ownership checks, Remember Me, optional native authenticator settings and subsequent MFA challenge. |
| Hospital | Hospital and role-scoped PIN login for doctor, receptionist and administrator, mandatory TOTP, first-login invitation enrollment and guarded same-hospital PIN or MFA reset. |
| Platform | Separate password and TOTP login, a local-only bootstrap and recovery command, offline password blocklist support and reserved Auth principal safeguards. |
| Sessions and HTTP | Encrypted server-side provider tokens, a database refresh lease, portal cookies, exact Origin checks, body limits, guarded dashboards and logout. |
| Delivery | Six Batch B reports, seven browser scenarios and isolated Auth browser verification wired into CI. |

## Verification evidence

- Lint and workspace TypeScript checks passed after the last application changes. The last unit run passed 22 tests, comprising 19 baseline and 3 new tests.
- The isolated migration chain applied. The first combined database run passed 54 tests and skipped three signed Auth tests after a reserved-principal fixture setup error. After adjusting the guard to check Auth metadata at transaction commit, the three signed Auth tests passed in a targeted rerun. A single final run of all 57 tests and fresh generated-type comparison is pending.
- The browser test for protected-page redirects, foreign Origin denial, direct MFA completion denial and public reserved-signup denial passed during the earlier run. Patient and staff browser cases hit selector issues. The selectors were corrected and the updated suite has yet to run to completion.
- The high-severity dependency audit reported no known vulnerabilities. Impeccable’s detector returned no findings for the reviewed UI files.

## Remaining

1. Run all seven browser scenarios with the corrected selectors. Verify patient registration and historical collision denial, signed login and logout for every role, first-login invitation enrollment and actual refresh rotation.
2. Expand and finish security regression coverage for patient MFA enrollment and removal, enrolled-patient MFA enforcement, PIN and MFA recovery and tenant denial, refresh interruption and revoked or expired sessions. Verify remaining negative OTP and provisioning cases.
3. Apply the final migration chain on the isolated stack, regenerate and compare public types, and run the complete database, unit, five-portal build and existing smoke suites.
4. Review the staged diff for scope, grants and secrets. Commit and push to the existing branch, update draft PR #3 and verify CI for the exact pushed Batch B commit.
5. Before hosted rollout, confirm SMS provider abuse controls, the reserved-identity safeguards and revocation behavior against hosted Auth, trusted ingress, key custody, and verified human recovery channels. Platform provisioning remains local-only. The OCAIS V2 UI currently uses English. Hindi and Marathi are still pending.

Batch C has not started.
## Resumed verification checkpoint — 9 December 2026

Status remains PARTIAL. No Batch B commit or push occurred during this resumed pass. HEAD remains 839f8f1b57f8196ece7097c5165d80ed422055a3 on codex/phase-5-authentication-security in C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2.

The identified disposable stack is ocais-batch-a-identity-proof-01. Its configuration is at $env:TEMP/ocais-batch-a-identity-proof-01/supabase/config.jsonc, with API port 56321 and PostgreSQL port 56322. Only that stack was started. Its synthetic database was reset after identifying residual fixtures from the interrupted run. The current fourteen-file migration chain applied successfully.

Fresh results from this resumed pass

| Check | Result |
| --- | --- |
| Complete database and signed Auth suite | 57 passed, zero failed or skipped |
| Unit suite | 22 passed, zero failed or skipped |
| Authentication browser suite after fixes | 7 passed, zero failed or skipped |
| Existing portal smoke suite | 5 passed |
| Five portal builds | 5 successful, including 2 unchanged cached build outputs |
| Lint and workspace type checking | Passed |
| Generated public database types | Fresh local generation matched |
| High-severity dependency audit | No known vulnerabilities reported |

The initial resumed browser attempt encountered residual synthetic fixtures. A clean local-chain run subsequently exposed logout clicks before React hydration and an ambiguous error selector matching Next.js's announcer. The logout control now stays disabled until its client handler is mounted. The historical-record assertion now targets the application error paragraph. All original assertions remain.

The successful browser run covered patient registration and Remember Me, provider refresh coordinated across concurrent requests, historical ownership claim denial, all three hospital staff roles with mandatory TOTP, doctor first-login enrollment, platform password and MFA login, portal isolation, logout, protected route denial, invalid Origin denial, direct MFA completion denial and public reserved principal signup denial.

Remaining completion gates are expanded negative security coverage, native patient MFA enrollment/removal and returning-factor enforcement, authorized and denied recovery verification, interrupted refresh and lease fencing verification, English/Hindi/Marathi localization, final review and secret scanning, complete final-checkpoint rerun, commit, push, PR update and exact-final-head CI. The seven successful browser scenarios do not prove these additional cases.

Both named source and offline disk backups were present during preflight. They were not modified or restored. Hosted services were not modified. Batch C has not started.

Safe continuation commands from the dedicated worktree

~~~powershell
Set-Location 'C:\Users\Sahil\.codex\worktrees\phase-5-authentication-security\OCAIS-V2'
git status --short --branch
git rev-parse HEAD
$batchTestRoot = Join-Path $env:TEMP 'ocais-batch-a-identity-proof-01'
$batchTestConfig = Get-Content -Raw (Join-Path $batchTestRoot 'supabase/config.jsonc')
if ($batchTestConfig -notmatch '"project_id": "ocais-batch-a-identity-proof-01"' -or $batchTestConfig -notmatch '"port": 56321') { throw 'Unexpected local test target' }
$batchTestKeys = supabase status -o json --workdir $batchTestRoot 2>$null | Out-String | ConvertFrom-Json
$env:OCAIS_TEST_SUPABASE_URL = 'http://127.0.0.1:56321'
$env:OCAIS_TEST_ANON_KEY = $batchTestKeys.ANON_KEY
$env:OCAIS_TEST_SERVICE_KEY = $batchTestKeys.SERVICE_ROLE_KEY
$env:OCAIS_TEST_PSQL_CONTAINER = 'supabase_db_ocais-batch-a-identity-proof-01'
pnpm run test:auth-browser --reporter=line
pnpm exec vitest run packages/database/tests/database.test.ts packages/database/tests/database-security.test.ts packages/database/tests/auth-integration.test.ts
pnpm run test:unit
~~~

Inspect the complete modified and untracked inventory with git status before staging any paths. The new migration remains untracked and every previously committed migration retains its content. All Batch B changes remain local for further implementation and verification.

## Patient MFA compatibility checkpoint

The expanded browser suite passed six scenarios and failed one, with zero skips. The new patient enrollment regression reached the real Supabase Auth endpoint, which returned HTTP 500 with AccountName must be set. The provider constructs the TOTP account label from the native user's email. Adding the friendlyName parameter reproduced the error, so that trial change was removed. The approved contract and both applicable migrations require phone-only identity with a null email. Keep the failing enrollment regression as closure evidence. A provider-supported phone-only enrollment path or an explicitly approved identity contract revision is needed.

The doctor and receptionist cases passed the new PIN-reset denial assertions. The hospital administrator case passed authorized receptionist PIN reset, rejection of the old PIN, and acceptance of the replacement PIN to start the MFA challenge. These tests do not cover cross-hospital reset or complete MFA recovery.

The dedicated worktree remains at 839f8f1b57f8196ece7097c5165d80ed422055a3 with local changes. No commit or push occurred. The 57 database tests, 22 unit tests, five builds and five smoke tests are prior checkpoint evidence. The commands above remain the safe restart procedure. Localization, refresh failure coverage, additional recovery cases, security review and final exact-commit CI are open. Hosted Supabase and backups were untouched, and Batch C has not started.

## Compatibility investigation and independent gate checkpoint — 9 December 2026

**Status: PARTIAL.** See `PHASE_5_BATCH_B_PATIENT_MFA_DECISION.md` for the exact installed Auth version, digest, sanitized reproduction, upstream issue and Options A/B/C. Local GoTrue v2.199.0 still fails phone-only TOTP enrollment because it uses the empty user email as the TOTP account name. Upstream issue #2872 and PR #2873 confirm the defect; the PR remains unmerged. Upstream issue #2882 and PR #2890 leave the provider-level one-time TOTP replay gate unverified. No architecture alternative was implemented.

The new browser suite has eight scenarios. At the latest complete local run after all new recovery assertions, **7 passed and 1 failed**, with zero skips. The sole failure is the retained patient authenticator enrollment assertion. The added passing tests cover Hindi/Marathi language switch and reload, cross-hospital recovery denial, stale administrator-session denial, old native session and refresh-token revocation, old factor and pending-challenge invalidation, new factor enrollment and invitation single use, refresh lease fencing, stale lease revocation, provider refresh failure, revoked-session non-resurrection and response token confidentiality. The complete eight-case run includes the old-session and stale-session assertions.

Other fresh local results: 57 database/signed Auth tests passed; 22 unit tests passed; all five portal builds succeeded (two unchanged cache hits); five smoke tests passed; lint and all 14 TypeScript package checks passed; freshly generated public types matched the isolated schema; the high-severity dependency audit found no known vulnerabilities; Impeccable returned no mechanical findings. Hindi and Marathi each have 102 paired keys with matching interpolation placeholders. A pattern scan of 52 changed/untracked files found no literal credential patterns, but `gitleaks` is unavailable. These checks were run on the isolated synthetic stack only.

Security findings and remaining proof are in `PHASE_5_BATCH_B_SECURITY_REVIEW.md`. Independent work remains for network interruption, after-provider-before-persistence failure, cross-worker logout/refresh races, credential/key rotation, recovery partial-failure retries, native-speaker and validation-message localization, and production ingress/secret-scanner review. Patient enrollment, subsequent MFA, removal, replay and AAL2/RLS lifecycle remain blocked by the provider/architecture decision. Do not declare Batch B PASS or publish it as complete.

The dedicated worktree remains uncommitted at HEAD `839f8f1b57f8196ece7097c5165d80ed422055a3` on `codex/phase-5-authentication-security`. No Batch B push or exact-final-head CI occurred. Hosted Supabase and verified backups were not modified; original V2 and V1 were not changed. Batch C, Phase 6 and Phase 7 were not started.

## Final local acceptance

The dedicated worktree and branch matched the approved starting commit `839f8f1b57f8196ece7097c5165d80ed422055a3`. The original checkout and V1 were not modified. This section supersedes the earlier progress and compatibility snapshots above.

### Browser and Supabase blocker

- The original regression reproduced at 7 passed, 1 failed. Settings GET returned 200; the enrollment POST returned 401. PostgREST returned 404 / `PGRST202` for the absent enrollment RPC and PostgreSQL did not have the patient challenge column. A rollback-only run of the pending draft also failed in the enrollment RPC with `column "status" does not exist`. This was not a selector or timeout problem. In the repaired run the enrollment POST returned 200 and React rendered the QR alternative text and manual key in the heading-labelled Authenticator region. No secret material was collected as a diagnostic.
- The Windows test fallback `execFileSync('supabase', ['status', '-o', 'json'])` failed with `ENOENT spawnSync supabase`: Node does not execute the npm Windows command shim as an executable. A bare PowerShell `supabase` selected a blocked `supabase.ps1` under the Windows execution policy. In the sandbox, the explicit `supabase.cmd status -o json` additionally failed with `PermissionDenied: FileSystem.writeFile (...\.supabase\telemetry.json.tmp.<id>)` / `EPERM: operation not permitted, open ...`. The approved `supabase.cmd status -o json --workdir <synthetic-project>` resolved the original local stack without changing CLI 3.5.0 or any pinned dependency. Passed its loopback URL and keys in process only.
- The original count was 54 ordinary database checks plus 3 genuine Supabase-signed Auth integration checks, not 57 ordinary database checks. The final run added a signed patient TOTP/RLS race check and real refresh, fault and key-rotation coverage: 54 ordinary + 5 signed/integration = 59.
- All 15 migration IDs matched the approved local stack at port 56322, and each migration file matched its staged local copy. Pinned type generation matched the checked-in public schema types. No committed baseline migration was changed.

### Final local counts

| Suite | Passed | Failed | Skipped | Not run |
| --- | ---: | ---: | ---: | ---: |
| Database and signed Auth | 59 | 0 | 0 | 0 |
| Unit | 22 | 0 | 0 | 0 |
| Authentication Playwright | 8 | 0 | 0 | 0 |
| Production-build portal smoke | 5 | 0 | 0 | 0 |
| **Total** | **94** | **0** | **0** | **0** |

All five portal builds ran uncached and passed. Lint and all 14 TypeScript tasks passed. The npm high-severity dependency audit reported no known vulnerabilities. The named authentication and smoke suites are the browser coverage; the generic Turbo e2e alias has no package task. See [security review](./PHASE_5_BATCH_B_SECURITY_REVIEW.md) for RLS, fault, recovery, AES-256-GCM and key-rotation evidence.

The earlier offline archive had a valid gzip checksum and 293 tar entries, but predates the patient-factor migration. Existing backups were preserved. The source-only closure archive is tracked with the final delivery evidence. Draft PR [#3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) is the record for the exact implementation commit and CI results; do not merge without owner approval.

No hosted changes, real patients, live SMS, public deployment or Batch C work were performed. Human recovery-policy approval, native-speaker review and assistive-technology review remain open for rollout.
