# Phase 5C.2 — completion and local verification

**Scope:** Canonical staff identity, hospital membership, independent role grants, exact session context and revocation. No hosted changes or start of 5C.3/5C.4/5D/5E. Local engineering evidence is separate from acceptance of the exact-head mandatory CI run.

- Authorized start: `17af2c3d00a983a266231b778edc71b9a4fc07eb` on `codex/phase-5-authentication-security`. Verified clean dedicated worktree, remote, 5C.1 and 5B ancestry, [draft PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) and [successful six-job CI-OPT-001 checkpoint](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48410680337).
- Source backup on authorized drive: `Phase5C2-preimplementation-20261210-031531-17af2c3d.tar`, 214 tracked files, 1,710,080 bytes; SHA-256 `66345343da00f9815114d775bd3e09d2194d3831533cb214cf215c39b4b56c40`. Embedded commit and exact bytes verified against the Git tree. This is not a database dump or restore.
- [D01/D02, legacy mapping, rollback and security review](./PHASE_5C_2_SECURITY_REVIEW.md). The [approved registration field register](../V2_REGISTRATION_FIELDS.md) supplies all six field sets; [traceability](../phase-2/V2_REQUIREMENTS_TRACEABILITY.md) links them to future delivery. Validation formats not provided by the owner remain open.
- App authorization changes are limited to Hospital context selection, switch and logout/refresh fencing. New scope changes use origin-checked application cookies and Supabase-issued sessions; no provider token reaches the browser. Existing credential hashing, OTP/TOTP challenge rules, protected factor storage and patient/platform policies remain in force.

## Additive migrations and verification

| Migration | Purpose |
| --- | --- |
| [20261210032100_staff_identity_and_scope.sql](../../supabase/migrations/20261210032100_staff_identity_and_scope.sql) | Identity/membership/grant constraints and indexes, private context schema, audit-derived approval, version fences and new-scope RLS restrictions. |
| [20261210032200_staff_session_switching.sql](../../supabase/migrations/20261210032200_staff_session_switching.sql) | Service-only context resolution/login/list/switch functions, atomic encrypted state replacement, current cookie and logout alias fencing, preserved clocks and canonical recovery denial. |
| [20261210032300_fence_scoped_staff_challenges.sql](../../supabase/migrations/20261210032300_fence_scoped_staff_challenges.sql) | Bind the accepted PIN-to-TOTP challenge to the approved scope versions. |

The 15 accepted migrations were not edited. Supabase CLI 3.5.0 ran on dedicated synthetic fixtures (forward API 57321 and fresh API 58321). The forward path began at accepted 5B plus existing seed fixtures; the second stack started from empty storage and replayed the chain as developed. Both report 18 applied migrations and byte-identical committed type output (SHA-256 `1a589c3fd1ebd29d7b9e91e5e44cdf5aaf096ae956bd19c0d1ed51fa908cba57`). No hosted counterpart was exercised. Authorization tests use real signed local Auth and the Data API rather than mock tokens.

## Exact local regression

The accepted 94-test baseline was retained. Detailed security assertions include independent grant combinations, same-hospital employee ID uniqueness, cross-hospital reuse, wrong-branch doctor linkage, pending admission, stale challenges and bearers, transaction rollback, competing switches, active refresh, revocation and logout. Browser checks cover both tabs, the old cookie, preserved absolute/recent timestamps and accepted patient/staff/platform journeys.

| Gate | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Unit | 22 | 0 | 0 |
| Database and signed Auth | 63 | 0 | 0 |
| Authentication browser | 9 | 0 | 0 |
| Production-build portal smoke | 5 | 0 | 0 |
| **Total** | **99** | **0** | **0** |

Five uncached production builds passed, plus repository lint, 14 package type checks and high-severity dependency audit. Secretlint and changed-content exposure review covered the revision separately. No CI change; final acceptance requires all six existing CI jobs.

## Remaining boundaries

For 5C.3, review action-level policies and tests before opening deferred clinical/financial/resource paths; implement only authorized station/device capability and manual workflow contracts. For 5C.4, prove Realtime admission, expiry and old-subscription cutoff and deliberately adopt the approved staff clock changes; this revision preserves current limits. Platform-controlled shared credential recovery and operational reviews remain 5D, hosted verification/restore remain 5E, and profile/onboarding UI or business data waits for its own batches. Stop before 5C.3 pending owner approval.
