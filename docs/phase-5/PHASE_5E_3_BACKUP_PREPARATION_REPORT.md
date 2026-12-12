# Phase 5E.3 backup preparation and migration readiness

**Phase 5E.3 is PARTIAL.** Backup, isolated-restoration, permission-correction, provider-question and hosted-migration procedures are prepared. No hosted database or Storage backup was created; no restore, correction, migration or provider configuration was executed. Overall Phase 5D remains **PARTIAL**, and Phase 5 hosted/production readiness remains **NOT READY**.

| Decision | Status |
| --- | --- |
| Development backup preparation | **PROCEDURE PREPARED; EXECUTION NOT AUTHORIZED** |
| Complete native Auth and Storage backup route | **PROVIDER CONFIRMATION REQUIRED** |
| Isolated restore readiness | **BLOCKED** pending tested artifacts, native reconciliation and post-backup history |
| Hosted ACL correction | **CORRECTIVE CHANGE PROPOSED; NOT IMPLEMENTED** |
| Managed-provider compatibility | **PROVIDER CONFIRMATION REQUIRED** |
| Actual hosted migration readiness | **NOT READY** |
| Overall authentication production readiness | **NOT READY** |

## Checkpoint, architecture and source archive

- Verified the registered worktree [OCAIS-V2](C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2), branch `codex/phase-5-authentication-security`, local/upstream/remote SHA `ad69a03375c4cc9ee47e9154cc33e6f8af4cf4ec`, clean starting tree and accepted ancestry.
- [PR #3](https://github.com/sahillwankhade/OCAIS-V2/pull/3) was open, draft and unmerged. The [starting exact-head CI run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48738419987) completed with all six mandatory jobs successful.
- Preimplementation archive: `D:\OCAIS-Backups\PHASE-5E-3-ad69a03-20261212-181458\OCAIS-V2-ad69a03-source.zip`; **894,057 bytes**; SHA-256 `1ed57aa1624e690f64919fbebe94e43e6c9313d9c790a00a1a4e533d87b3baf2`. Line-ending conversion was disabled. All **309** archived files were matched against exact commit blob IDs; the complete path/mode/object-ID/size/SHA-256 inventory is `D:\OCAIS-Backups\PHASE-5E-3-ad69a03-20261212-181458\manifest.json`. This is a Git source archive, not a database backup.
- HOST-001/HOST-002 remain accepted. Hostinger with Docker/Nginx, managed Supabase PostgreSQL/Auth, five portals, Next.js/React/TypeScript/Tailwind, PWA compatibility, MSG91 WhatsApp-first with explicit SMS fallback, Razorpay, the ₹20 booking model, 17 specifications, six registration groups and 19 approved additional features are unchanged. Impeccable remains reserved for Phase 6.

## Read-only hosted reconfirmation

Only the owner-approved development project was inspected:

| Item | Current observation |
| --- | --- |
| Project | `ocais-v2-dev` (`oontjgfpbxsovktrrplg`) |
| Region / service | `ap-south-1`; read-only query and Advisors completed |
| Database | PostgreSQL `17.12` |
| Development boundary | Owner designates this primary-branch project as development. The CLI renders a primary project/default branch as “production”; that branch label does not alter the owner's environment classification or authorize production use. |
| Read-only SQL | Session role `supabase_read_only_user`, `transaction_read_only=on`, server statement timeout `2min` |
| Migration ledger | **12 hosted**, ending `20261209061051`; **28 repository**, therefore **16 pending** |
| Catalog baseline | 20 public application tables with RLS; 20 stage-12 application functions |
| Security Advisor | 0 errors, 0 warnings, the same 1 informational `public.auth_attempts` finding |
| Physical backups | Listing returned no physical backups; PITR disabled; `walg_enabled=true` alone is not usable-backup evidence |

No protected application rows, service credentials, Auth tokens, factors or private Storage objects were read. No hosted mutation occurred.

## Prepared procedures

- [Development database backup plan](./V2_DEVELOPMENT_DATABASE_BACKUP_PLAN.md) separates roles, application schemas/data, migration history, provider-managed Auth, Storage metadata/object bytes, encryption, integrity, custody and execution evidence. It treats the official logical database workflow as stageable, while withholding any claim that the default `supabase db dump` output covers managed Auth or Storage bytes.
- [Isolated hosted restore plan](./V2_ISOLATED_HOSTED_RESTORE_PLAN.md) requires a new isolated target with no ingress or outbound integrations, verifies database/Auth/Storage relationships and authority boundaries, and keeps the target closed until native stale-session reconciliation and durable independent post-backup history are proven.
- [Hosted ACL corrective proposal](./V2_HOSTED_ACL_CORRECTIVE_PROPOSAL.md) scopes the two Phase 5E.2 `42501` failures to their exact callers. It proposes action-specific service-only RPCs after a separately authorized migration; it does not restore broad table grants.
- [Hosted migration execution checklist](./V2_HOSTED_MIGRATION_EXECUTION_CHECKLIST.md) records approvals, prechecks, source/ledger pinning, stop conditions, post-verification and corrective-forward handling.
- [Owner approval register](./V2_PHASE_5E_3_OWNER_APPROVAL_REGISTER.md) separates backup execution, provider confirmation, corrective migration, hosted migration, restoration and commercial-launch decisions. No approver, custodian, provider configuration, retention period or recovery target is invented.
- The existing [provider questions](./V2_SUPABASE_PROVIDER_COMPATIBILITY_QUESTIONS.md) now include the exact backup/restore and ACL decision points. They remain unsent.

## Permission findings and proposed correction

Migration 19 correctly removed all table-level `SELECT`, `INSERT`, `UPDATE` and `DELETE` grants on the ordinary resource tables from `PUBLIC`, `anon` and `authenticated`. The same restrictive ACL profile also leaves `service_role` without the two direct table rights used by current server code:

- [Patient onboarding lookup](../../packages/auth/src/patient-portal.ts#L46) reads only whether one non-deleted patient exists for the verified native subject, but currently performs a direct `patients` query.
- [Authentication audit write](../../packages/auth/src/service.ts#L236) inserts only the normalized seven-column record from [audit.ts](../../packages/auth/src/audit.ts#L17), but currently writes `audit_logs` directly.

The recommended correction is an additive migration containing two fixed, action-specific service-only RPCs: a boolean patient-profile existence check and a validated authentication-audit writer. Application callers would change only after separate authorization. Direct column grants are technically smaller, but would create durable direct Data API table surfaces without the same field/default semantic constraints. No correction was implemented.

## Remaining provider and release limitations

- Managed support for application foreign keys and triggers on provider-owned Auth relations, existing exact session cleanup, refresh/cascade behavior and the managed migration executor still requires versioned provider evidence.
- Actual Auth settings and the deployed Data API schema allowlist remain unverified.
- Native exact-subject revoke-all without the target JWT remains unresolved under B01. Application fencing is not a substitute.
- Native Auth/Storage recovery, stale-session reconciliation and durable independent post-backup history remain B03/B04 release gates.
- Production key/backup/evidence custodians, off-site storage, retention, rotation, RPO/RTO and recovery authority remain B05 owner decisions.
- Live MSG91, hosted ingress/runtime proof, human recovery operations, historical association/privacy, and downstream business workflows remain B02/B07/B08/B09/B10.

## Verification and handoff

This documentation batch preserves all 28 migration blobs, generated public types, application source, dependencies, lockfile, tests and six CI jobs. Freshly executed **52/52 unit and contract cases** passed with 0 failed and 0 skipped. The other 100 accepted cases (80 DB/RLS/signed Auth, 15 Chromium/transport and five smoke), five production builds and 14 typechecks are **inherited starting exact-head CI evidence**, not rerun locally in this documentation-only batch. Fresh checks also cover 1,104 local documentation links/anchors, Git whitespace, diff scope, a high-severity dependency audit and fully redacted secret scanning. Gitleaks 8.30.1 found the same four reviewed/unchanged demo or illustrative matches in the exact starting source and zero findings in the documentation-only staged diff. No test expectation was weakened. The final documentation-head CI result is reported in the delivery handoff because it cannot be embedded in the commit it evaluates.

**No Phase 5E.3 hosted backup or restore was executed.** No hosted migration, grant, policy, Auth setting, message, purchase, deployment, recovery workflow or PR merge occurred. Disabled patient contact-changing and independent staff recovery paths remain disabled; legacy single-actor staff resets remain retired. The stale restored environment remains offline.

The recommended next independently eligible decision is owner review of the proposed RPC correction, provider-support evidence, backup/restore custody choices and settings snapshot. Backup execution, migration 29, provider configuration, isolated hosted restoration, hosted migration or Phase 6 requires new explicit authorization.
