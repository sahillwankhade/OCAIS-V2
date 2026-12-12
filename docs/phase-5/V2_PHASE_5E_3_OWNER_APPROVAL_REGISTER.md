# Phase 5E.3 owner approval register

**No action in this register is approved by this document.** Record named people and decisions only when the owner supplies them. Never invent a custodian, reviewer, secret manager, provider account, schedule or recovery target.

| ID | Decision or action | Required owner evidence | Independent review | Status |
| --- | --- | --- | --- | --- |
| A-5E3-01 | Approve scope, target, environment classification and time window for a development backup | Named owner decision, exact project ref and allowed operation | Named approver and verifier | **PENDING** |
| A-5E3-02 | Approve logical database export and encryption design | Dump scope, tool versions, encryption mechanism/version, protected staging process | Independent restore verifier | **PENDING** |
| A-5E3-03 | Approve native Auth coverage | Provider-supported route, schema/table scope, factor/identity coverage, root-key handling and exclusions | Provider/security reviewer | **PENDING** |
| A-5E3-04 | Approve Storage coverage | Bucket/object scope, API-based transfer, encryption, ownership and per-object integrity method | Independent object verifier | **PENDING** |
| A-5E3-05 | Approve custody, off-site location, retention and deletion | Named owner/custodian/alternate, storage provider/controls, retention and destruction policy | Independent reviewer | **PENDING** |
| A-5E3-06 | Approve RPO/RTO and recovery authority | Measured target period, data-loss tolerance and escalation authority | Operations/security reviewer | **PENDING** |
| A-5E3-07 | Approve provider-compatibility questions to be sent | Named Supabase plan/support channel and authorized sender | Architecture/security reviewer | **PENDING** |
| A-5E3-08 | Approve additive ACL correction implementation | Owner authorized the local Phase 5E.3A migration 29, two caller changes, generated types and regression/CI scope. Hosted execution remains separately gated. | Local database/security verification complete; independent hosted review remains pending | **LOCAL IMPLEMENTATION AUTHORIZED AND VERIFIED; HOSTED APPLY NOT APPROVED** |
| A-5E3-09 | Approve isolated restoration execution | New target identity, no-ingress proof, restore method and abort authority | Independent restore reviewer | **PENDING** |
| A-5E3-10 | Approve stale-auth/native reconciliation and post-backup history design | Provider contract, exact-subject revocation/reconciliation evidence, journal authority and durability | Independent security reviewer | **PENDING** |
| A-5E3-11 | Approve a future hosted migration | Correction, provider confirmation, backup/restore evidence, executor, lock window and failure handling | Independent approver | **PENDING** |
| A-5E3-12 | Approve release of a restored target | B03/B04 evidence, native stale-token denial, current controls and no unresolved blocker | Independent release reviewer and owner | **PENDING** |

## Required owner decisions before any execution

- Production/development retention and deletion periods, plus whether the development backup may contain real clinical/evidence data.
- Production backup, secret manager, evidence and Log/APM custodians, with alternates and separation of duties.
- Separate custody for backup encryption, Supabase provider root key and OCAIS application envelope keys.
- RPO/RTO, maintenance/downtime tolerance, lock/abort thresholds and recovery incident ownership.
- Whether to use a supported provider clone/branch/physical route, a provider-confirmed managed-schema export, or defer native Auth/Storage backup until a supported route exists.
- Local action-specific RPC implementation is selected and verified; whether to apply migration 29 to a managed environment and under which executor remains an owner/provider decision.
- Reviewer reassignment, cooldown and operational ownership for security events.

## Approval handoff rules

Any approval must identify the exact Git SHA, project ref, backup artifact, migration set and change window. Approval of a source archive is not approval of a database backup. Approval of backup creation is not approval of restore release. Approval of a local rehearsal is not approval of hosted migration. Approval of the development project is not approval of production, MSG91, Razorpay, Hostinger or Phase 6.
