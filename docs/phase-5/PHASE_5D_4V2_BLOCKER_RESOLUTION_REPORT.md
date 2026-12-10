# Phase 5D.4V2 — Patient recovery blocker resolution and provider readiness

**BLOCKER UNRESOLVED.** The readiness and security assessment is delivered. No supported exact-subject, credential-preserving native revoke-all without a target JWT was established. MSG91 live account behavior and trusted Supabase-to-channel correlation remain unverified. Changed-number and combined contact/TOTP recovery remain disabled.

## Accepted checkpoint and scope

Verified the registered, clean authorized Phase 5 worktree on `codex/phase-5-authentication-security`: HEAD, upstream and remote were `1885354b5ce619fab06898ed221aa515abfdee47`. The accepted 5D.4V commit is an ancestor. [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) was open, draft and unmerged, and all six jobs passed on the [exact checkpoint run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48602311326).

Before amendments, created `D:/OCAIS-Backups/PHASE-5D-4V2-1885354-20261210-173341/OCAIS-V2-1885354-source.zip` and its adjacent `manifest.json` at the exact starting SHA: **269 tracked blobs, 735,569 bytes**, archive SHA-256 `001a91de7ececd535f07d805eb7fd03bef90942f39af1dcf8ea2d960fd03db93`. Disabled archive line-ending conversion and independently hashed every ZIP file against its original Git blob; manifest contains per-entry path, length, Git blob ID and SHA-256. This is a source archive, not a database backup or restore exercise. Separate V1/V2 checkouts were not edited.

The accepted baseline is 136 tests, 26 migrations and five portal builds. Hostinger remains the future app host; Supabase remains managed and the sole human token issuer. Five portals, modular monolith, tenant isolation, ₹20 booking, 17 specifications, six registration groups and 19 additional features are unchanged. Patient enrolled TOTP, staff PIN + TOTP and Super Admin password + TOTP are preserved.

## Blocker evidence and dispositions

| Gate | Established | Open or prohibited |
| --- | --- | --- |
| Supported exact-subject contact write | Earlier [local signed 5D.4V](./PHASE_5D_4V_VERIFICATION_REPORT.md#evidence-by-trust-boundary) preserved subject and patient ID, rejected collisions, observed provider/app state divergence, reconciled the test write and preserved TOTP/history. | Not independent possession proof, no general idempotent or concurrent recovery guarantee, no authorized production endpoint. |
| Supported native session revocation | Earlier genuine global sign-out used a live target JWT and revoked two refresh credentials; the earlier signed bearer and app binding were denied on protected paths and an unrelated native user was unaffected. [5D.4V2 capability review](./V2_NATIVE_SESSION_REVOCATION_CAPABILITY_REPORT.md) checked public docs, SDK, Auth source, Management API surface and releases. | No qualifying no-target-token public operation found. The pinned admin password write has native logout behavior in source but adds/replaces a credential; temporarily banning or relying on expiry does not provide permanent per-subject revocation. No new eligible capability probe was run. |
| Durable cutoff | Existing same-number access hold, native/app binding, RLS and protected stream logic provide a base. [Alternative security decision](./V2_PATIENT_RECOVERY_ALTERNATIVE_SECURITY_DECISION.md) scopes a generation/binding design and evidence for every protected surface. | Not native token revocation, not automatically equivalent, not approved or implemented; old refresh may still succeed with Auth. No changes to the accepted migration's existing controls. |
| MSG91 delivery and replacement-contact verification | [Owner setup guide](./V2_MSG91_OWNER_SETUP_GUIDE.md) gives exact account, credential-name, WABA/Meta, DLT, Widget, callback and quote prerequisites. The [controlled test proposal](./V2_MSG91_CONTROLLED_LIVE_TEST_PLAN.md) caps at two owner-approved recipient numbers, six WhatsApp and six SMS, ₹2,000 all-in. | Requires separate approval and actual account evidence. Widget verifies possession only; it cannot establish identity, approve recovery, or grant login. Ordinary delivery separately requires proven signed hook-to-dispatch correlation and direct-call controls. No live sends, key request, purchases, onboarding or hosted settings. |

## Verification

The accepted checkpoint's complete 136-case local evidence and six successful CI jobs are inherited. The following are **new local executions of unchanged tests**, counted once per case using the latest run. They do not establish a complete local pass in this batch.

| Local suite | Passed | Failed | Did not run |
| --- | ---: | ---: | ---: |
| Unit and synthetic contract | 41 | 0 | 0 |
| Database integration | 30 | 0 | 0 |
| Database / RLS security | 30 | 0 | 0 |
| Genuine signed Auth (including existing recovery/revocation) | 10 | 5 | 0 |
| Auth browser and active live transport | 0 | 1 (setup) | 14 |
| Production portal smoke | 5 | 0 | 0 |
| **Distinct accepted cases** | **116** | **6** | **14** |

The existing proof stack used local GoTrue v2.199.0 with synthetic OTP mapping and dummy messaging credentials; the database/RLS tests used isolated local containers. After correcting fixture selection, signed-Auth failures were fixed-number/profile collisions in the reused database; browser setup stopped on a duplicate synthetic profile phone. The existing older PostgreSQL fixture did not have the 26-version baseline, so RLS was run against the named 26-version PostgreSQL-only fixture without resetting it. The automatic execution policy rejected the proposed isolated reset/replay and scratch-cleanup command; that replay did not run and was not retried. No other stack or hosted data was changed. Clean-suite assurance for this replay boundary comes from the accepted fresh CI, not the failed local reruns; use the new exact-head CI before treating this delivery as reverified.

Local lint, 14 uncached typecheck tasks, five uncached portal builds and the high-severity dependency audit passed. No new provider or no-target-JWT probe was run. No live OTP delivery, hosted capability or contact-changing hold/release was verified.

Scope review compares the final Markdown changes to the starting Git tree. The product registers, Hostinger decisions, provider/test fixtures, production source, dependency files, 26 migrations, generated types and six-job CI remain unchanged; corrected monotonic OTP test scheduling is preserved. Documentation links, Git whitespace checks and the redacted staged secret scan passed. No code, test or hosted behavior was added.

**Guidance used:** ECC security review (credential, subject and resource boundaries), contract-first (provider facts versus executable acceptance), change-impact (actual runtime/RLS/transport surface and docs-only diff), and E2E guidance; Ponytail (no unsupported probe or speculative adapter); Superpowers systematic debugging and fresh verification; Supabase skill, docs search, official source/releases and local CLI/SDK evidence; Git/GitHub connector and CLI; Playwright for local regression. Impeccable remains reserved for Phase 6.

## Recommended next batch

Separately authorize **Widget-only controlled provider validation** if account, recipients, template and spend are approved. Add ordinary WhatsApp-first/explicit SMS coverage only after trusted hook/dispatch correlation is proven without live sends and the isolated Supabase setup is authorized. In parallel, seek a documented managed Supabase exact-user revoke contract, or separately decide whether to evaluate the alternative OCAIS-only fence without substituting it for native revocation. Before proposing 5D.4C, prove exact contact-only authority, concurrent issuance denial, guarded reconciliation and post-release access behavior under the approved policy. Do not enable either path or start 5D.4C or 5D.5 here.
