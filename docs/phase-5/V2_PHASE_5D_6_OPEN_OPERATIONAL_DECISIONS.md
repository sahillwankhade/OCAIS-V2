# Phase 5D.6 open operational decisions

These are bounded proposals for separately approved work, not configuration choices or appointments.

| Decision | Scope of decision and evidence required |
| --- | --- |
| Production secrets and named custody | Choose an approved secret manager and independent reviewers by environment/purpose, scoped workload reads, dual-control emergency access and audit. No credentials in build layers. Verify rotation and read-only mounts where applicable. |
| Rotation cadence and retirement | Set separate operational cadence for provider, envelope, HMAC, backup and evidence material. Review the longest actual live dependency and sealed backup needs. Do not pick hosted JWKS timings without measuring provider and client behavior. |
| Independent post-backup authority | Decide authoritative durable, append-only/witnessed source for newer revocations, credential/scope changes, consumed approvals and evidence tombstones; choose write/review permissions, integrity, independent availability, coverage and failure cutoffs. The tested ephemeral record does not select a production ledger. |
| Backup retention, RPO and RTO | Approve encrypted off-site copies, separate backup-key custody, release acceptance, redundancy, and actual time/point objectives. Hold and archive policy must be consistent with revoke/tombstone coverage. No durations chosen. |
| Evidence provider and deletion | Choose encrypted store, custodian, exact case/purpose/tenant authorization, access audit, expiry and legal hold behavior. Decide evidence and audit retention separately. Test tombstones in object, snapshot and replica restore; no default raw-ID collection. |
| Recovery/abuse operating rules | No new cooldown or reassignment rule. Confirm reviewers and containment roles separately. Staff review, appeal and restoration gaps and both patient changed-contact actions stay disabled. Native provider requirements unchanged. |
| Hostinger rollout and observability | Later milestones select private secret injection, environment isolation, redacted Nginx/APM and resource/capacity checks. Validate multiple-replica overlap, alerts, separately audited admin access, encrypted backup distribution and immutable artifacts. No VPS, configuration, domain, release or workflow added. |
| Provider-side recovery validation | Require approved Auth/Storage/signing/refresh restore and stale token denial evidence before admitting any restored application. Keep closed with missing/lost external authoritative log or no verified native reconciliation. Do not accept SQL-only success in its place. |

**Proposed Phase 5D.7:** separately authorize integrated regression and evidence review, confirm exact-head CI across the independent delivered controls, and carry gated production operations and deferred recovery actions forward explicitly. Do not use closure evidence to activate staff or patient-contact recovery or begin a hosted rollout.
