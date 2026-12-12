# Phase 5D.4 completion and 5D.5 handoff

**Status: PARTIAL.** Staffed unchanged-number patient recovery and historical disposition-only handling are implemented locally. Changed-number and combined changed-number/TOTP recovery are disabled because supported pre-change contact verification did not pass. See the [security review](./PHASE_5D_4_SECURITY_REVIEW.md) and [patient contract](./V2_PATIENT_AUTHENTICATION.md#staffed-recovery). This is not production or hosted acceptance.

**5D.4R follow-up:** See the [corrective verification report](./PHASE_5D_4R_CORRECTIVE_REPORT.md) for the signed-Auth CI fixture correction and rerun. The [contact capability report](./V2_PATIENT_CONTACT_RECOVERY_CAPABILITY_REPORT.md) distinguishes signed-in Supabase phone change from lost-channel recovery and recommends a separate MSG91 capability check. Neither contact-changing path was enabled; the status remains **PARTIAL**.

## Checkpoint and backup

- Verified the registered authorized worktree, `codex/phase-5-authentication-security`, origin/upstream, and clean starting commit `530fdfe3d17f88e9ecd7888021aed5876806e576`. Verified ancestry of `6e7c4e259ae4fe52e01e96b106d5dcc64ab4a3c6` and `56b8ac61ad4ac176eb2052cc42f5b2bf4873e8c5`. [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) was open, draft and unmerged. The [starting exact-head run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48535006506) completed with six successful jobs.
- Preserved `D:/OCAIS-Backups/Phase-5D.4-530fdfe-20261210/OCAIS-V2-530fdfe-source.zip`: 256 files, 662,263 bytes, SHA-256 `e8795dacafd716d891dc1d13759b4bef3e4646dcdff55a424248102c9421720d`. The adjacent `manifest.json` records the starting commit and every entry's path, size and hash. Inventory matched the Git tree and all entries were streamed. This is a source backup, not a database backup or restore test.

## Delivered

- Account-free intake and non-enumerating status, OTP-delivery and appeal responses. The staffed path requires distinct verified people with separate request/review delegations and current bound sessions. The request ties exact subject, evidence, factor and verified contact versions to the existing canonical account.
- Independently authorized stolen-device/same-number session containment without a contact or factor change. Application-factor replacement keeps a locked hold, checks registered contact control with genuine provider OTP and a case-bound one-use invite, then replaces only the approved factor. It requires fresh ordinary login. The user-facing path offers staffed alternatives and does not issue an authenticated session.
- Exact, tenant-bound ownership disposition for a historical appointment without access or association changes. Conflicts, adult-family records and unrelated hospital requests get no link or reader authority. Pending/rejected/disputed cases cannot execute a change; eligible appeals are recorded privately.
- Private action and audit storage. Revocation and timeout never release a hold. A fresh independently approved case can supersede a stalled hold without an access gap. No supported patient recovery action modifies provider contact; an uncertain OTP/exchange is contained rather than treated as success.

## Migrations and generated types

The [single additive migration](../../supabase/migrations/20261210173500_patient_recovery.sql) preserves all 25 earlier migrations. Fresh PostgreSQL replay applied 26; the populated replay upgraded from 25 to 26 without changing the existing canonical and historical patient records, family record, patient factor, hospital or staff rows. Both verified RLS on public and newly private recovery tables, no published application tables, empty new recovery rosters and no authenticated direct recovery RPC. Generated public types from both fixtures matched the [worktree types](../../packages/database/src/generated/types.ts) byte-for-byte, SHA-256 `ce8c2d19c5dbccb37bb5be9ad25fbe2ef1f06c24a8fe4fe5ecd44ab85eca56e4`.

## Automated verification

| Local suite | Passed | Failed | Skipped | Not run |
| --- | ---: | ---: | ---: | ---: |
| Database, security and genuine Supabase-signed Auth | 74 | 0 | 0 | 0 |
| Unit | 23 | 0 | 0 | 0 |
| Authentication browser and active transport | 15 | 0 | 0 | 0 |
| Production portal smoke | 5 | 0 | 0 | 0 |
| **Total distinct cases** | **117** | **0** | **0** | **0** |

The accepted 113 cases were retained. The catalogue case went red against 25 migrations, then green. The [signed cases](../../packages/database/tests/auth-integration.test.ts) exercise exact independent request/review, evidence and authority invalidation, audit refusal rollback, one-winner execution, OTP-only denial under the hold, old cookie/bearer/refresh and MFA challenge invalidation, bounded reissue/attempts, fresh case takeover, provider/application mismatch, and history/family isolation. The [browser case](../../tools/auth.browser.ts) proves neutral intake and actual recovery authorized by delegated staff through the patient login page with no intermediate session. Its rerun isolated the setup from the already exercised ordinary factor-settings rate limit. All 14 existing browser cases passed in the full run on the same application code; the new case passed the focused rerun. Neither targeted repeats nor the provider capability probe are included twice. Changed-number and combined workflows are deliberately not runnable.

Lint, 14 uncached typechecks, the dependency audit, all five uncached production builds, documentation links/anchors, Git whitespace and redacted changed-content secret scanning passed. The builds retained the existing Next.js ESLint plugin warning. The six CI-OPT-001 jobs and the master product, registration and feature registers remain unchanged; final acceptance requires the exact new CI run.

## Verification resources and tools

Docker 29.10.1 responded. Preflight measured 1,656 MiB free on Windows, 1,592 MiB available in Docker WSL, 2,035 MiB of swap free, and 60.9/90.5 GiB free on C:/D:. Verified the intended full synthetic stack's API and database ports (57321/57322), used it for genuine signed Auth and browser tests, and sequenced PostgreSQL-only structural fixtures. Only those two new fixture containers were stopped. No real SMS/email delivery, hosted database operation, unrelated reset, volume deletion or Docker/WSL restart.

Used ECC 2.2.3 (security review, contracts, migration and change impact), Ponytail 5.3.3, Superpowers 7.0.1 (test-first, debugging and verification), Supabase 1.0.0 skills and documentation search, current Supabase Auth references/changelog, Supabase CLI 3.5.0, GoTrue v2.199.0, Git, GitHub CLI/API, Vitest 4.1.12, Playwright 1.65.2 and Gitleaks 8.30.1. Impeccable remains reserved for Phase 6.

## Open prerequisites and recommended 5D.5 scope

Before enabling contact change, prove an independently verified new contact through a supported provider flow **before** any write, then demonstrate exact subject/patient preservation, conflict rejection, rollback-safe reconciliation under hold and old-access denial. Keep production reviewer/custodian appointments, verified delivery, evidence retention, independent appeal operations, cooldown policy, key custody and hosted verification separate. No patient, family, clinical or financial scope expands through recovery.

Only after separate owner approval: 5D.5 should implement independently authorized eligible same-hospital staff recovery and platform-controlled shared staff/Hospital Administrator recovery. Re-evaluate all role, branch and credential anchors at execution, preserve canonical and legacy Administrator restrictions, verify old JWT/cookie/refresh and actual Hospital/Display stream cutoffs, and retire provisional single-actor paths only when the approved alternative is verified. 5D.5 was not started.
