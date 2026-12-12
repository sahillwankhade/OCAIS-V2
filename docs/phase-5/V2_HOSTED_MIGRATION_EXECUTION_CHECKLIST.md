# Hosted migration execution checklist — not executed

**Status: preparation only.** This document is a future gate checklist for the approved nonproduction development project. It is not a migration command, change approval or claim of readiness. No hosted DDL may run until every required gate below is recorded as `PASS` with an authorized owner/reviewer.

## A. Authorization and identity

- [ ] Owner approval names exact project `ocais-v2-dev` (`oontjgfpbxsovktrrplg`), nonproduction/development classification, permitted operation, time window and abort authority.
- [ ] Independent approver, migration executor, verifier, backup custodian and incident contact are named; no roles are inferred from this document.
- [ ] Git commit, branch, 29 ordered SQL blobs and 12 current hosted versions are pinned. The historical 5E.1 comparison remains 12/28; migration 29 is the current additional pending source. Any unexpected version, source hash, ledger duplicate, branch or linkage stops work.
- [ ] The current managed plan/region/database/Auth service identity and relevant support confirmations are recorded without secrets.
- [ ] Actual Auth nonsecret settings and Data API schema/search-path exposure are captured or an owner decision explicitly accepts their remaining unverified status as a blocker.

## B. Corrective and source prerequisites

- [ ] The two Phase 5E.2 `42501` callers have an approved additive correction. Migration 29 is implemented and locally verified, but a successful local DDL pass does not authorize hosted application.
- [ ] Migration 19 and all preceding accepted migrations retain their exact bytes.
- [ ] Provider confirmation or contracted support evidence covers native `auth.users`/`auth.sessions` primary-key references, custom triggers on Auth-owned tables, exact scoped cleanup, refresh/cascade behavior and the intended executor.
- [ ] Fresh and populated forward rehearsals include the same ACL/default/owner conditions and the corrected callers; any residual direct service privileges are reviewed.
- [ ] Generated public types at the rehearsed final stage match the accepted generated artifact.

## C. Backup and recovery gate

- [ ] An approved database logical backup is encrypted, independently verified and stored outside the failure domain.
- [ ] Native Auth coverage and root-key handling have provider confirmation; identity/factor restoration limitations are explicit.
- [ ] Storage bucket/object inventory and bytes have a separate protected backup with per-object checksums.
- [ ] Migration history is included separately and verifies the same stage/versions as the source.
- [ ] An isolated restore is performed against a separately created target with ingress and external integrations disabled.
- [ ] Restored stale sessions/refresh tokens are denied through a supported native reconciliation method; B03 is evidenced.
- [ ] An independently available, authenticated post-backup authority journal proves current revocations, versions, holds, consumed approvals/invitations and tombstones; B04 is evidenced.
- [ ] Rollback/corrective-forward, recovery time/point thresholds and data-loss impact are approved by the owner. No target is released on a backup metadata listing alone.

## D. Schema and application compatibility

- [ ] Before/after expected object inventory is recorded: tables, columns, constraints, indexes, functions, fixed paths, owners, policies, grants, default privileges, extensions, publications and role memberships.
- [ ] Application versions that read/write stage 12 and stage 28 are enumerated; old-only and new-only callers are contained.
- [ ] Staff role/context/session versions, patient assurance factors, rate buckets, stations and recovery holds have a migration-compatible representation.
- [ ] Required migrations are expected to run in one reviewed ordered set, with explicit lock/downtime ceilings and no hidden data backfill.
- [ ] No migration installs an untested extension, publishes a private schema, grants `PUBLIC`, disables RLS or rewrites a deployed migration.

## E. Execution

- [ ] Enter the approved change window; freeze nonessential hosted schema/configuration changes and record current health/ledger.
- [ ] Run only `supabase migration up --remote=<approved ref>` or an equally reviewed supported mechanism with the named executor. Do not use `db reset`, destroy, repair, `--include-all` without review, raw `apply_migration`, or application service credentials.
- [ ] Apply pending versions in exact order. Before each version verify expected current ledger, object preconditions, executor and lock budget; stop on any difference.
- [ ] Capture redacted command/exit status, elapsed time, lock waits/errors, ledger increment and post-step health. Never print database URLs, keys, tokens, patient records or function/statement bodies.
- [ ] If an unanticipated error occurs, stop rather than granting elevated access to make it pass. Preserve the environment and determine transaction/ledger state.

## F. Required post-apply verification

- [ ] Ledger contains exactly the expected final versions, with no duplicate/unexpected entry; migration history checksum/source correspondence is recorded where supported.
- [ ] Catalog structure, owners, fixed search paths, grants/defaults and RLS policies match the isolated rehearsal after approved normalization.
- [ ] Security Advisor is rerun; every error/warning and informational finding is triaged. A clean Advisor is not a release substitute.
- [ ] Signed fake/real synthetic Auth tests run only under separate hosted authorization: exact subject/session binding, OTP-to-MFA policy, staff PIN/TOTP, Super Admin password/TOTP, role/hospital switch, refresh/logout, revocation, suspension, station cutoff and active protected streams.
- [ ] Resource authorization proves patient ownership, cross-tenant denial, doctor/receptionist/admin scope, private evidence denial, finance/clinical boundaries and station restrictions through the deployed API.
- [ ] Migration 19's effective client ACLs are checked; no residual table DML or remote reachability is assumed from a catalog grant alone.
- [ ] Native Auth triggers and existing cleanup are tested only where supported; no direct native operation is inferred from ability to connect.
- [ ] Generated types, application health, active transport, audit redaction and provider error handling match approved local behavior.
- [ ] All disabled patient contact-changing and staff recovery actions remain denied; legacy reset RPCs remain retired.

## G. Stop, abort and failure handling

Stop immediately if identity/source/ledger, backup integrity, provider support, executor permission, trigger/lease/lock, data relation, tenant/authorization, native session denial, security test or redaction evidence is ambiguous. Do not:

- reset or repair the hosted ledger;
- restore an earlier snapshot into the live project;
- reissue old grants, sessions, invitations or credentials to restore availability;
- broaden service access past the exact tested call;
- release a restored target;
- roll back application code across an irreversible schema change without a separate approved plan.

For a transaction that did not commit, verify ledger/object state and resume only a reviewed corrective-forward path. For a committed but incompatible migration, keep ingress closed, preserve evidence, stop affected workflows and require an independently approved corrective-forward migration. A new backup cannot prove old revocations; reconciliation must use authoritative post-backup history.

## H. Closure evidence

- [ ] Signed approval record links this checklist to exact Git SHA, source archive, backup artifact, restore evidence and CI run.
- [ ] Changed-file inventory contains only authorized documentation/implementation artifacts.
- [ ] Exact-head CI and all six mandatory jobs are successful; no skipped test is hidden as a pass.
- [ ] Residual blockers B01–B10 and any new user/custody/provider blockers are carried forward with owner status.
- [ ] Owner separate authorization is required before any production project, Hostinger deployment, live MSG91/Razorpay setup, real patient onboarding or Phase 5E.4/6.
