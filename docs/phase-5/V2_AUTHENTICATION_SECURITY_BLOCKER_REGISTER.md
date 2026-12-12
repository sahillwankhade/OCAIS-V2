# Phase 5 authentication security blocker register

**Authority:** This register consolidates the current activation and release gates. It does not replace the approved requirements, change their acceptance criteria, or authorize a hosted action. See the [owner decisions](./V2_PHASE_5D_OWNER_DECISIONS.md), [integrated matrix](./V2_PHASE_5D_R01_R22_ACCEPTANCE_MATRIX.md) and [closure report](./PHASE_5D_SECURITY_CLOSURE_REPORT.md). Each item remains open unless its own required evidence is approved.

| ID | Affected capability and present disposition |
| --- | --- |
| B01 | Native exact-subject revocation: 5D.4C deferred; patient changed-contact and independent staff restoration disabled. |
| B02 | Live MSG91 and independent replacement contact proof: not verified. |
| B03 | Stale native Auth restore reconciliation and Auth/Storage restore: release blocked. |
| B04 | Durable independent post-backup security history: release blocked. |
| B05 | Production key, backup, evidence and operational custody decisions: outstanding. |
| B06 | Repository chain is now 30; hosted baseline remains at 12. Managed Auth compatibility and hosted execution remain unverified. |
| B07 | Independently staffed operations, recovery procedures and complete proof classes: incomplete. |
| B08 | Exact historical association and privacy gates: disposition only. |
| B09 | Hosted authorization, transport and operational readiness: not executed. |
| B10 | Downstream financial, clinical, queue and other approved product workflows: foundation only; no implied release. |

## B01 — Native exact-subject session revocation

- **Risk and containment:** Without a supported managed revoke-all for the exact subject when no valid target JWT is available, native refresh or another stale credential could survive a recovery. Keep both patient contact-changing actions and independent staff PIN-only, TOTP-only and combined recovery disabled. Retain legacy reset retirement, existing one-way containment and the accepted unchanged-number patient boundary.
- **Available evidence:** The [capability report](./V2_NATIVE_SESSION_REVOCATION_CAPABILITY_REPORT.md) records what the supported sign-out interface actually requires. Genuine local tests establish exact subject isolation, target-JWT sign-out and existing native cleanup on the pinned stack. They do not establish the missing managed operation. No new provider capability was inferred or investigation repeated here.
- **To close:** Obtain a provider-supported, credential-preserving exact-subject contract without the old JWT. Prove old refresh/session denial, racing login/refresh cutoff, unchanged subject and ownership, and safe timeout/retry reconciliation in the approved environment. Owner must separately authorize proof and activation. Apply the [patient transition contract](./V2_PATIENT_CONTACT_TRANSITION_CONTRACT.md) and [staff contract](./V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md) in addition to B02/B06/B07. No app-only substitute, replacement identity, minted token or new Auth-internal shortcut.

## B02 — Live MSG91 verification

- **Risk and containment:** Undelivered, duplicate, misrouted or untrusted messages or callbacks may enable abuse or false proof. No real dispatch, credits, hosted hook changes or automatic SMS fallback. WhatsApp-first with explicit SMS fallback is direction only; the Widget is possession evidence, never identity, approval or login.
- **Available evidence:** [Synthetic delivery/contact contracts](./V2_MSG91_CONTACT_VERIFICATION_CONTRACT.md) and the 5D.7 unit replay cover correlation, expiry, explicit fallback, shared budgets, replay and ambiguity. Loopback OTP was issued by local Supabase, not MSG91.
- **To close:** Owner/provider must approve test account, authentication template and registered sender readiness, recipients, spending and rate ceilings from the [controlled plan](./V2_MSG91_CONTROLLED_LIVE_TEST_PLAN.md). Verify actual WhatsApp authentication delivery, SMS on request, trusted Supabase hook-to-dispatch correlation, independent pre-change Widget proof, expiry/replay/retry and callback identity when used. Requires B05/B06/B09 for integration, and B01/B07 for any recovery activation.

## B03 — Native restoration reconciliation

- **Risk and containment:** An older dump can retain native authority despite application fences. The isolated restore remains stopped, with no ingress or port mappings. No SQL-only or app-only release.
- **Available evidence:** The [5D.6 drill](./V2_ISOLATED_BACKUP_RESTORE_DRILL_REPORT.md) restored PostgreSQL, reconciled the tested application cutoffs and left a stale Auth session row. 5D.7 checked its ciphertext digest, release assertions and target isolation without reopening it. Ephemeral keys are gone; the artifact is not a reusable production backup. The [5E.1 physical backup listing](./V2_HOSTED_SUPABASE_BASELINE_INVENTORY.md#backup-availability-and-release-boundary) returned none with PITR disabled; the isolated stale target is still offline. 5E.3 prepared a [hosted restore plan](./V2_ISOLATED_HOSTED_RESTORE_PLAN.md) but executed no restore.
- **To close:** Provider-supported Auth reconciliation, an approved isolated hosted Auth/database and Storage object restore, stale bearer and refresh denial, and verified current controls before opening ingress. Provider and owner must approve a same-environment method and evidence. Both this item and B04 must pass; B05/B06 custody and compatibility are independent prerequisites.

## B04 — Durable independent post-backup security history

- **Risk and containment:** A stale snapshot cannot attest changes made after itself. Absent, wrong, unverifiable or incomplete post-backup history must deny release even if schema and key checks pass.
- **Available evidence:** 5D.6 authenticated an isolated synthetic journal linked to the backup and reconciled versions, holds, consumed approvals, revoked invitations/sessions/stations and evidence tombstones. It was not durable independent production history. The 5E.3 [backup plan](./V2_DEVELOPMENT_DATABASE_BACKUP_PLAN.md) and [approval register](./V2_PHASE_5E_3_OWNER_APPROVAL_REGISTER.md) define evidence requirements; no production journal was established.
- **To close:** Owner approval for authority, storage outside the failure domain, access and independent review, integrity and target/cutoff binding, completeness and availability checks. Cover revocation, credential/factor/scope versions, role/roster changes, consumed decisions and evidence deletion. Rehearse gaps, wrong identity, delayed and conflicting events under B03/B05. Do not establish a ledger here.

## B05 — Operational security and custody decisions

- **Risk and containment:** Test keys, roles, outputs and journals cannot establish custody, evidence handling, or an incident/recovery duty roster. No real key rotation, evidence store, production access or release.
- **Available evidence:** Local separation, overlap, context-bound authenticated encryption, rate continuity and redaction checks; [security inventory and owners](./V2_KEY_AND_SECRET_INVENTORY.md), [incident runbook](./V2_SECURITY_INCIDENT_RESPONSE_RUNBOOK.md) and [5D.6 open decisions](./V2_PHASE_5D_6_OPEN_OPERATIONAL_DECISIONS.md).
- **To close:** Choose production secret manager, key and audit custodians, independent reviewers and alternates, purpose/environments, rotation/retirement schedule and destruction, signing/service access and break-glass restrictions. Approve evidence store, retention/deletion/legal holds, audit access and redacted reporting; backup class, retention, custody, RPO/RTO and independently reviewed recovery; cooldown and reassignment rules; incident roles, response, notification and exercises. Connect to B02–B04/B06/B07/B09. No default periods, people or permissions are invented.

## B06 — Managed Auth and hosted migration compatibility

- **Risk and containment:** Managed ownership, grants, API and native session behavior may differ from local GoTrue/PostgreSQL. The historical 5E.1 baseline was the authorized development project at 12/28; the repository now has 30 migrations, leaving 18 pending. Managed support, safe future execution and tested recovery remain unverified. Do not change the linked project, apply migrations or broaden grants.
- **Available evidence:** [5E.1 read-only preflight](./PHASE_5E_1_HOSTED_PREFLIGHT_REPORT.md) verified the exact project, stage-12 comparison and 16 pending migrations, and found real managed/default ACL differences. [Managed Auth metadata](./V2_MANAGED_AUTH_COMPATIBILITY_PREFLIGHT.md) establishes native object/role presence, not support for existing trigger, lock and cleanup semantics. [5D.7](./PHASE_5D_7_INTEGRATED_VERIFICATION_REPORT.md) still supplies only local signed/forward evidence. B06 remains open and distinct from B01.
- **To close:** Owner approves exact nonproduction project, allowed access and pinned source. Obtain supported managed compatibility for *existing* native dependencies; verify actual Auth API, roles, ownership and RLS/ACLs, and compare current/pending migration IDs. Address drift and test backup/abort before considering any separately approved application. Follow the [5E prerequisites](./V2_PHASE_5E_HOSTED_VERIFICATION_PREREQUISITES.md); B03–B05 and B09 govern restore/release.

**5E.2 evidence; B06 remains open.** Both populated 12→28 replays finished in isolation, but hosted-like defaults deny two active operations: patient onboarding lookup and authentication audit insert. See the [least-privilege assessment](./V2_DATABASE_LEAST_PRIVILEGE_ASSESSMENT.md) and [provider matrix](./V2_MANAGED_AUTH_DEPENDENCY_COMPATIBILITY_MATRIX.md). Separately verify owner/executor, official managed behavior, actual Auth and Data API configuration, corrected signed runtime and backup readiness before proposing a hosted apply. No earlier activation or release requirement was removed.

**5E.3A local correction; B06 remains open.** Migration 29 implements two action-specific service-only RPCs and the application callers use them. The [Phase 5E.3A report](./PHASE_5E_3A_ACL_CORRECTION_REPORT.md) records local RED/GREEN, ACL, migration and direct-denial evidence. The [5E.3A-R report](./PHASE_5E_3A_R_TRANSPORT_CORRECTION_REPORT.md) records the later nullable-identifier transport correction and real SDK/PostgREST regression. No hosted migration was applied. The [hosted migration checklist](./V2_HOSTED_MIGRATION_EXECUTION_CHECKLIST.md) still requires provider confirmation, actual settings/ACL evidence, backup/restore proof, an approved executor and separate authorization.

**5E.3B residual ACL assessment; B06 remains open.** The [assessment](./PHASE_5E_3B_LEAST_PRIVILEGE_REPORT.md) confirms service-role non-DML residue on 26 tables, broad future-table defaults and five PUBLIC helper routines. The forward-only [Phase 5E.3C correction](./PHASE_5E_3C_RESIDUAL_ACL_CORRECTION.md) now implements migration 30 locally with ordinary and hosted-like evidence and 165 accepted cases. It does not establish managed ACL behavior. SU-591012 remains pending and is not provider confirmation.

## B07 — Human recovery, provisioning and appeals

- **Risk and containment:** A same-person, wrong-scope or unavailable reviewer, weak official contact, indefinite held case or unsafe delivery may grant authority or prevent service. No real assignments, generic executor, shared master account or automatic hold release. Use only accepted current human controls in verified contexts.
- **Available evidence:** Signed independent patient review, staffed unchanged-number factor replacement/containment, an appeal intake/timing assertion, exact historic disposition, named synthetic platform appointment and two-of-three quorum. The quorum is a protected synthetic HMAC exercise, not independent external signatures. Staff legacy reset denial is not staff recovery.
- **To close:** Appoint distinct verified patient/hospital records verifiers, reviewers/alternates/executors/auditors, official-contact proof/delivery owners, named platform successors, three separate custodians and an independent witness. Approve evidence capture, notices, human appeal routing/resolution and manual service, lost contact/factor proof classes including provider-managed factor boundary, resumption and unavailable-custodian drills. Staff still requires independently approved local/platform authority, exact scope, containment, evidence/version/expiry and failed enrollment/retry/appeal tests **after** B01 and separate approval. B02/B05/B06/B09 are independent prerequisites.

## B08 — Historical association and privacy

- **Risk and containment:** A phone, name, PRN, approval or family booking alone could expose unrelated appointments, clinical data or payments. Keep the current exact same-hospital disposition-only action; no history association, global transfer, reader or entitlement is granted.
- **Available evidence:** Signed ownership/family/appointment/payment projections and exact historical disposition; automatic and wrong-hospital claims deny. See [patient recovery design](./V2_PHASE_5D_RECOVERY_DESIGN.md).
- **To close:** Separate owner scope and independently corroborated identity, tenant, existing rights, data-class/evidence authorization and adversarial approval evidence for any future association. Resolve B05/B07 and the applicable Phase 7 requirements. Do not make association a byproduct of changed-contact recovery.

## B09 — Hosted operational and ingress proof

- **Risk and containment:** Proxy, origin, provider, signing/cache, transport, logging and environment differences may reopen access or disclose protected data. No hosted auth rollout, Hostinger deployment, provider rotation, purchases or real onboarding.
- **Available evidence:** Local signed RLS, browser/NDJSON cutoffs, clean final builds and security contracts; [HOST-001](../phase-2/HOST_001_ARCHITECTURE_AMENDMENT.md) and [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) establish a selected direction, not runtime certification. The [5E.1 security baseline](./V2_HOSTED_SECURITY_ADVISOR_PREFLIGHT.md) is current catalog and Advisor evidence only. The hosted Data API schema allowlist and deployed enforcement remain unverified.
- **To close:** Owner-approved staged identity, roles, five HTTPS origins, trusted ingress and proxy buffering, host/runtime and no-cache/negative reconnect checks, genuine hosted signed authorization and Security Advisor review, monitored bounded abuse/incident response and log/APM redaction. Verify multi-replica key/lease behavior, supported managed provider gates and measured capacity as separately authorized. B01–B07 remain required where applicable; no release based on CI or local evidence.

## B10 — Business authorization foundations are not implemented workflows

Local scoped projections, adult privacy, entitlement fences, station QR and finance/clinical denials do not certify appointment/queue/payment workflows, financial dual approval, legal evidence access, notifications or reporting in production. Preserve the [approved requirements](../V2_REQUIREMENTS.md), [registration groups](../V2_REGISTRATION_FIELDS.md), [feature register](../V2_APPROVED_FEATURE_REGISTER.md), ₹20 model and [approved product decision backlog](../V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md#outstanding-decisions-and-risks). The owner-approved [roadmap amendment](./V2_PHASE_5E_3C_ROADMAP_AMENDMENT_PROPOSAL.md) permits independently eligible local Phase 6 and Phase 7 development; those scopes still need their original decisions, staged positive and negative evidence, hosted authorization where applicable, and release approval. Local UI progress does not close B10.
