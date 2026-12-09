# Phase 5 Batch B completion report

**Status: engineering accepted by the owner. Hosted rollout and release prerequisites remain open.** See [formal closure](#formal-batch-b-closure--9-december-2026).

## Historical starting checkpoint

- Repository root is C:/Users/Sahil/OCAIS-V2. Batch B changes are in C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2.
- Branch is codex/phase-5-authentication-security. At this starting checkpoint, local HEAD and draft PR #3 pointed to the approved Batch A commit 839f8f1b57f8196ece7097c5165d80ed422055a3.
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

No hosted changes, real patients, live SMS, public deployment or Batch C work were performed. At that checkpoint, owner recovery-policy direction and human reviews were still pending.

## Formal Batch B closure — 9 December 2026

**Engineering accepted by the owner.** Acceptance applies to implementation commit `8529cc61f96c195253d898ad608065d32a08b453` on `codex/phase-5-authentication-security`. It does not authorize hosted rollout, real patient onboarding, a PR merge, or closure of Phase 5 as a whole. The sections above retain the engineering history; this section governs current status.

[Engineering CI run 48360187480](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48360187480) passed on that exact implementation commit:

| CI job | Result |
| --- | --- |
| Lint & Typecheck | Passed |
| Unit Tests | Passed |
| Database Integration Tests | Passed, including signed Auth and authentication Playwright |
| Build All Portals | Passed, including five builds and five smoke tests |
| Dependency Review | Passed |
| Secret Scan | Passed |

The verified total was **94 passed, 0 failed, 0 skipped, 0 not run**: 59 database and signed Auth (54 database and 5 signed/integration), 22 unit, 8 authentication browser, and 5 portal smoke tests. All 15 migrations applied in isolated CI, generated database types matched, and all previously approved Batch A migrations were unchanged.

Phone-only patients use **application-managed TOTP**. Supabase remains responsible for phone OTP and issuing and validating the native session; patient application assurance is bound to the verified native session and active factor version. A valid OTP-only bearer cannot read protected patient data while TOTP is enabled. The application does not claim native Supabase AAL2. This resolves the earlier phone-only provider enrollment incompatibility without depending on native provider TOTP enrollment or an upstream fix. See the [patient MFA decision](./PHASE_5_BATCH_B_PATIENT_MFA_DECISION.md) and [security review](./PHASE_5_BATCH_B_SECURITY_REVIEW.md).

The owner approved human-assisted patient recovery without an SMS-only MFA bypass, hospital-assisted historical record ownership verification, same-hospital administration for staff recovery, platform oversight for hospital administrator recovery, and controlled offline platform operator recovery. All recovery requires identity verification, authorization, an audit record, old-session invalidation, and secure re-enrollment. The [recovery procedures](./V2_MFA_ENROLLMENT_AND_RECOVERY.md) distinguish approved principles from proposed controls and unresolved implementation requirements. No recovery endpoint was authorized by this decision.

Backup integrity is verified, not restoration: the earlier archive passed gzip and inventory checks (293 entries) and was preserved. The closure source archive `Phase5B-20261209-224544-verified-source.tar.gz` matched all 208 source files byte for byte; SHA-256: `aafe42c1d65741e3156699c884f742cbd9927c6545afe4beb65f788af6b8ac36`. A successful, documented restore remains a Phase 5E release gate.

Repository hygiene: the single newly reported trailing-whitespace finding is a 20-space blank line at line 152 of the generated database types. Official Supabase CLI 3.5.0 reproduced it on the isolated schema and matched the committed output exactly after newline serialization. Its output has seven nonempty whitespace-only lines in total. The generated file, generation command, and exact CI diff check were left unchanged; trimming the line by hand would break parity, and introducing a normalization pipeline just for this cosmetic finding is out of scope.

The [security review](./PHASE_5_BATCH_B_SECURITY_REVIEW.md#outstanding-release-and-human-review-requirements) assigns the remaining work to **Phase 5D** (recovery safeguards and procedures, operational security, and key management), **Phase 5E** (hosted verification, backup restoration, and recovery readiness before real onboarding), and **Phase 6** (language and accessibility review). Draft [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) remains open and unmerged; engineering evidence above is separate from CI for the documentation-only PR-head update. Batch B is ready to hand off to the separate **OCAIS V2 Requirements and Roadmap Revision** checkpoint. That checkpoint has not started here.
