# MASTER-SPEC-001 — requirements traceability

[Normative requirements and sources](../V2_REQUIREMENTS.md) · [Roadmap](./V2_IMPLEMENTATION_ROADMAP.md) · [Data/security and RBAC](./V2_FUTURE_DATA_AND_SECURITY_IMPACT.md) · [Open decisions](../V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md#outstanding-decisions-and-risks).

## [Owner amendments](../V2_REQUIREMENTS.md#owner-amendments-for-phase-6b-and-later)

| ID | Surfaces and stage | Acceptance evidence still required |
| --- | --- | --- |
| BRAND-001 | All, 6B onward | [Preview](../phase-6/PHASE_6B_IMPLEMENTATION.md) uses OCAIS. Review every portal, manifest and public string. |
| DEPLOY-001 | All, infrastructure | Verify [five origins](./V2_SYSTEM_ARCHITECTURE.md#8-deployment-topology), images, session isolation, three initial containers, full kiosk tests and manual fallback drill. |
| MOBILE-001 | Patient and Hospital, post-PWA | Device matrix, native security checks and both store reviews. |
| COST-001 | All, provider and operations gates | Unit cost and retry metrics, deduplication and essential fallback under budget pressure. |
| PILOT-001 | First three, after release gates | Ownership, load and recovery evidence, capacity decision and phased cohort review. |
| QUALITY-001 | Every critical workflow | Extend [failure scenarios](../phase-6/PHASE_6B_VERIFICATION.md), prove invariants under races and faults, check CI and record residual risks. |

Rows group clauses only where the named roles, evidence and delivery path apply together. **A** = approved and planned; **V/A** = explicitly named verified subset, remaining clauses planned; **H** = outstanding human/hosted evidence; **P** = design awaiting decision; **D** = deferred; **X** = unapproved. Roles use the single active context in the authorization matrix. App names: **P** = Patient, **H** = Hospital, **SA** = Super Admin, **Dsp** = Display, **Scn** = Scan. Planned checks are not past results.

## Phase 5C verification and remaining scope

See the [final Batch C boundary](../phase-5/PHASE_5C_SECURITY_CLOSURE_REPORT.md#current-permission-matrix) and [5C.5 verification evidence](../phase-5/PHASE_5C_5_VERIFICATION_REPORT.md#evidence-map). Local implementation does not imply hosted acceptance.

| Requirement | Closure classification |
| --- | --- |
| FLE-01/02, SES-01/02/03, RBA-01 | Identity, exact active context, clocks, application scope, and accepted Patient/Super Admin protections are implemented and verified locally; hosted issuer, RLS and runtime validation still required in 5E. |
| RBA-03 | Local Scan verification, restricted Display and Hospital streams, and cutoff are implemented and verified. This is a security foundation, not native Broadcast revocation, full station UX, arrival processing or hosted transport certification. |
| RBA-02, PAT-02, APP-02, BOO-02, FIN-02/03, CON-02 | Local ownership, minimal projection and denial boundaries are a security foundation. Delegated business actions, clinical/finance work, actual arrival/cabin transitions, queue orchestration and paid entitlement issuance remain deferred to their approved Phase 7 batches. |
| SES-04, RBA-04, SA-01/D04 | Independent recovery, privileged approval, provisioning and exceptional access require owner decisions and Phase 5D controls; do not treat existing protected evidence as completed workflows. |
| All six registration field sets | Source and coverage are preserved in the [field register](../V2_REGISTRATION_FIELDS.md); identity and role preconditions do not constitute full enrollment, registration or onboarding. |

## Phase 5D.2 boundary

See the [approved decisions](../phase-5/V2_PHASE_5D_OWNER_DECISIONS.md) and [local security review](../phase-5/PHASE_5D_2_SECURITY_REVIEW.md). This implements only the following foundation; it is not hosted evidence.

| Requirement | 5D.2 implementation and remaining scope |
| --- | --- |
| SES-04, HA-01 | Authoritative Hospital-local reset denial for Administrator and canonical targets. 5D.2 temporarily retained unmapped Doctor/Receptionist resets; 5D.5 retires them. Patient assisted recovery and exact historical disposition remain separate. |
| RBA-04, SA-01, D04 | Fixed, private operator suspension decisions, independently verified scoped actors, proof/version expiry, single execution and serialized last-eligible checks. Separate one-way authorized containment. Full operator provisioning and offline continuity remain 5D.3. |
| GLB-03, RBA-01/03 | Existing native and application binding, station leases and per-snapshot authorization govern access cutoff. No new money/clinical authority, customer evidence intake or hosted rollout. |

## Phase 5D.3 boundary

See the [platform contract](../phase-5/V2_SUPER_ADMIN_AUTHENTICATION.md), [security review](../phase-5/PHASE_5D_3_SECURITY_REVIEW.md) and [verification record](../phase-5/PHASE_5D_3_COMPLETION_REPORT.md).

| Requirement | 5D.3 implementation and remaining scope |
| --- | --- |
| SA-01, SES-02 | Private UUID and verified official-contact profile, individually appointed platform authority, expiring invitation, personal password and TOTP, and fresh normal login. Full administrative dashboard and business operations remain 6E and 7B. |
| SA-01, SES-04, RBA-04, D04 | Named sponsor/reviewer and independent first-operator bridge; version-bound one-use activation, configured last-operator guard, separate containment and isolated witnessed quorum recovery. Production roster, custody, official-contact verification/delivery and hosted acceptance remain open. |
| RBA-01/03, GLB-03 | Recovery fences the exact account, revokes old provider and application access and preserves tenant/station scope. No financial, clinical, patient-recovery or staff-recovery authority added. |

## Phase 5D.4 boundary

See the [patient recovery contract](../phase-5/V2_PATIENT_AUTHENTICATION.md#staffed-recovery), [security review](../phase-5/PHASE_5D_4_SECURITY_REVIEW.md) and [5D.4R corrective verification](../phase-5/PHASE_5D_4R_CORRECTIVE_REPORT.md).

| Requirement | 5D.4 implementation and remaining scope |
| --- | --- |
| PAT-01, SES-04, RBA-04 | Neutral intake, separate verified identity and unchanged-contact evidence, scoped independent decision, exact patient-session containment and application TOTP replacement. Changed-number and combined contact/factor change remain disabled pending independently verified replacement contact and end-to-end provider reconciliation under hold. See the [contact capability report](../phase-5/V2_PATIENT_CONTACT_RECOVERY_CAPABILITY_REPORT.md); 5D.4V selected MSG91 Widget as the candidate and did not establish live delivery or authorize either recovery action. |
| SES-03, SES-04, NOT-01 | [5D.4V](../phase-5/PHASE_5D_4V_VERIFICATION_REPORT.md): Supabase issues and verifies ordinary patient OTP; MSG91 WhatsApp first with user-requested SMS on one budget. Separate [Widget contact proof](../phase-5/V2_MSG91_CONTACT_VERIFICATION_CONTRACT.md) is not a login or approval. Exact-subject [transition and revocation prerequisites](../phase-5/V2_PATIENT_CONTACT_TRANSITION_CONTRACT.md) remain gated. |
| PAT-01, RBA-02, D05-B | Independent same-hospital disposition for one exact historical appointment and beneficiary. No source update, automatic account merge, family/clinical reader, or ownership transfer. Exact association remains separately governed. |
| SES-01, SES-04, GLB-03 | Durable recovery hold, old-binding and refresh invalidation, one-use exchange and fresh ordinary login. No intermediate protected access. Production evidence, delivery and custody are not represented by local verification. |

**5D.4V2 status — PAT-01, SES-03/04, RBA-01/04, NOT-01:** The [blocker report](../phase-5/PHASE_5D_4V2_BLOCKER_RESOLUTION_REPORT.md) distinguishes supported JWT-bound native revocation from a proposed but unapproved [durable OCAIS cutoff](../phase-5/V2_PATIENT_RECOVERY_ALTERNATIVE_SECURITY_DECISION.md). No credential-preserving public revoke-by-ID operation was established without a target JWT. Both contact-changing paths stay disabled. The [MSG91 setup guide](../phase-5/V2_MSG91_OWNER_SETUP_GUIDE.md) and [bounded live proposal](../phase-5/V2_MSG91_CONTROLLED_LIVE_TEST_PLAN.md) are owner-readiness evidence only; live Widget, delivery and trusted dispatch are not verified. No architecture, requirements or authorization policy was changed.

## Phase 5D.5 boundary

| Trace | Implementation and required future evidence |
| --- | --- |
| SES-04, HA-01, DOC-01, REC-01, RBA-04, D04/D05-C | [5D.5](../phase-5/PHASE_5D_5_COMPLETION_REPORT.md) retires temporary single-actor Hospital PIN/MFA reset and restricts initial enrollment against rebinding. No independent recovery execution, intake or appeal endpoint is enabled. Verify local whole-credential eligibility and distinct Hospital authority; require platform authority for Administrator, shared or ambiguous cases. |
| SES-01/02/04, RBA-01/03, GLB-03 | Preserve existing suspension/continuity, exact signed binding, staff session clocks and scoped protected streams. Native invalidation without an old subject JWT cannot be inferred from application denial or the local Auth row cleanup. See the [security review](../phase-5/PHASE_5D_5_SECURITY_REVIEW.md). |
| PAT-01, SES-03/04, NOT-01 | Owner sequencing deferral only: 5D.4C remains gated; neither patient changed-contact action nor live MSG91 is enabled. The original 5D.4C requirements and patient TOTP remain in force. |

## Phase 5D.6 boundary

| Trace | Implementation and required future evidence |
| --- | --- |
| GLB-03, SES-01/03/04, SEC-B/C, R18/R21 | [Key lifecycle](../phase-5/V2_KEY_ROTATION_AND_RETIREMENT_RUNBOOK.md): separate configured key domains; synthetic TOTP/provider CAS and rate overlap. Shared OTP limits and cutoff requirements preserved. Hosted custody, actual replica agreement and provider capability are unverified. |
| GLB-03, RBA-01/04, SEC-A/C, R19/R20/R22 | [Security review](../phase-5/PHASE_5D_6_SECURITY_REVIEW.md): redacted metadata, scoped evidence, live station/session cutoff and encrypted offline PostgreSQL reconciliation. Preserve no-ingress until independent durable evidence and native state are verified. |
| PAT-01, SES-04, HA-01, D04/D05, NOT-01 | Sequencing only. Neither patient changed-contact action nor independent staff restoration enabled. Legacy reset retirement preserved, with no app-only native revocation substitute. |

## Phase 5D.7 conditional closure

| Trace | Integrated local evidence and retained gate |
| --- | --- |
| GLB-03, SES-01–04, PAT-01, HA-01, D04/D05, R01–R17 | [Integrated evidence](../phase-5/PHASE_5D_7_INTEGRATED_VERIFICATION_REPORT.md) verifies current signed identity, assurance, scoped decisions, clocks, recovery hold and reset retirement. 5D.4C deferred; neither patient contact-changing nor independent staff credential recovery enabled. |
| RBA-01–04, SEC-A/B/C, R18–R22 | [Matrix](../phase-5/V2_PHASE_5D_R01_R22_ACCEPTANCE_MATRIX.md) records local RLS, key/rate, evidence, active Hospital/Display and station cutoffs plus inherited closed restore drill. No hosted native restore, operational custody, or durable history from a synthetic result. |
| NOT-01, PAT-01, SES-04 | MSG91 WhatsApp-first and explicit SMS remain the approved direction, not live evidence. [Blocked action and release criteria](../phase-5/V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md) and [Phase 5E prerequisites](../phase-5/V2_PHASE_5E_HOSTED_VERIFICATION_PREREQUISITES.md) are separate from local/CI results. |

## Phase 5E.1 read-only development baseline

| Trace | Evidence and retained release gate |
| --- | --- |
| SES-01–04, PAT-01, HA-01, D04/D05 | [Managed Auth preflight](../phase-5/V2_MANAGED_AUTH_COMPATIBILITY_PREFLIGHT.md): exact target, native catalog and public key observation only. No managed session/refresh/trigger contract or supported missing-target-JWT revocation established; patient and independent staff recovery gates unchanged. |
| GLB-03, RBA-01–04, SEC-A/B/C, NOT-01 | [Stage-12 applied/pending comparison](../phase-5/V2_HOSTED_LOCAL_MIGRATION_COMPARISON.md) and [Security Advisor](../phase-5/V2_HOSTED_SECURITY_ADVISOR_PREFLIGHT.md) are read-only. No tested hosted DB/Auth/Storage restore, durable independent history, signed runtime or live MSG91. [B01–B10](../phase-5/V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md) remain open. |

## Phase 5E.2 managed compatibility boundary

- **SES-01–04, RBA-01–04, R01–R22:** existing native and application scopes remain unchanged. [Exact stage-12→28 evidence](../phase-5/V2_STAGE_12_TO_28_MIGRATION_REHEARSAL_REPORT.md) is local; [provider support](../phase-5/V2_MANAGED_AUTH_DEPENDENCY_COMPATIBILITY_MATRIX.md) and signed hosted proof remain open.
- **PAT-01, HA-01, RBA-01–04:** [hosted-like ACL evidence](../phase-5/V2_DATABASE_LEAST_PRIVILEGE_ASSESSMENT.md) shows missing onboarding/audit rights and excess server default/object privileges. Review narrow correction without weakening isolation, authorization, recovery or audit.
- **NOT-01, restoration and commercial release:** no live dispatch or actual Auth/Data API configuration verification, no backup or stale release. [Development backup prerequisites](../phase-5/V2_PHASE_5E_3_BACKUP_AND_MIGRATION_PREREQUISITES.md) and B01–B10 remain separately gated. No approval to begin follow-up work.

## Phase 5E.3 backup and migration preparation

- **RBA-01–04, SEC-01, B03/B05:** the [development backup plan](../phase-5/V2_DEVELOPMENT_DATABASE_BACKUP_PLAN.md), [isolated restore plan](../phase-5/V2_ISOLATED_HOSTED_RESTORE_PLAN.md) and [owner approval register](../phase-5/V2_PHASE_5E_3_OWNER_APPROVAL_REGISTER.md) define scope, encryption/integrity, native Auth/Storage limitations, custody and release gates. No hosted backup or restore has executed.
- **SES-01–04, HA-01, RBA-01–04, B06:** [Phase 5E.3A](../phase-5/PHASE_5E_3A_ACL_CORRECTION_REPORT.md) implements migration 29 with two action-specific service-only RPCs and updates both callers. Fresh local, populated-forward and direct-denial checks pass; hosted application remains unapproved. Disabled recovery and native revocation requirements remain unchanged.
- **PAT-01, HA-01, RBA-01–04:** [Phase 5E.3A-R](../phase-5/PHASE_5E_3A_R_TRANSPORT_CORRECTION_REPORT.md) verifies all four nullable audit identifier combinations through the pinned SDK and local PostgREST. Explicit null preserves correlation and nullable fields without migration or authorization changes; hosted evidence remains pending.
- **SES-01–04, HA-01, RBA-01–04, B06:** [Phase 5E.3B](../phase-5/PHASE_5E_3B_LEAST_PRIVILEGE_REPORT.md) isolates residual service non-DML privileges on 26 tables, broad public default inheritance and five PUBLIC helper routines. The [forward correction](../phase-5/V2_RESIDUAL_ACL_CORRECTIVE_PROPOSAL.md) is proposed only; SU-591012 and hosted verification remain pending.
- **GLB-01, GLB-03, SES-01–04, HA-01, RBA-01–04, B06:** [Phase 5E.3C](../phase-5/PHASE_5E_3C_RESIDUAL_ACL_CORRECTION.md) locally implements migration 30 and records fresh/populated forward evidence, ordinary/hosted-like ACL checks, generated-type parity and 165 passing cases in accepted CI. Migration 30 and the six gates are preserved; SU-591012, hosted application, restoration and production acceptance remain open.
- **GLB-03, restoration and commercial release:** the [hosted migration checklist](../phase-5/V2_HOSTED_MIGRATION_EXECUTION_CHECKLIST.md) preserves provider, backup, isolation, executor, signed-runtime and owner gates. Preparation does not authorize a hosted migration or release.

## Phase 6–7 local-development amendment

The owner approved the [Phase 5E.3C roadmap amendment](../phase-5/V2_PHASE_5E_3C_ROADMAP_AMENDMENT_PROPOSAL.md). Independently eligible local Phase 6 and Phase 7 work may proceed without a hosted database, provider purchase or production credential, provided it preserves migrations 1–30, RLS/ACLs, authentication boundaries, tests and all six CI gates. This changes sequencing authority only: requirement status, acceptance evidence, B01–B10, hosted gates and production readiness remain unchanged.

[Phase 6A](../phase-6/PHASE_6A_VISUAL_AUDIT.md) records the V1/V2 visual inventory, [UX requirements](../phase-6/PHASE_6A_UX_REQUIREMENTS.md) and [design direction](../phase-6/PHASE_6A_DESIGN_DIRECTION.md). It prepares Phase 6B and does not implement the portal UI or approve a business workflow.

## Controlled hosting amendment (HOST-001 and HOST-002)

[HOST-001](./HOST_001_ARCHITECTURE_AMENDMENT.md) records the owner selection of Hostinger and the proposed five-origin topology. [HOST-002](../phase-3/HOST_002_INFRASTRUCTURE_COMPATIBILITY_AUDIT.md) establishes repository compatibility findings and local regression evidence, not hosted acceptance. No change to the 17 specification IDs, six registration groups, 19 approved additional features, ₹20 model or accepted Phase 5 decisions.

| Trace | Status and required future evidence |
| --- | --- |
| GLB-01, GLB-03, D20 | Hostinger selected; VPS capacity, location and tooling open. Confirm five independent private listeners, DNS/TLS, isolation and runtime at 5E/10D; measure mixed load at 9B and approve sizing at 10A. |
| SES-01/02/03/04, RBA-01/03 | Verify trusted ingress, exact origins and native-session binding, enrolled TOTP, protected live snapshot cutoff and redacted release evidence at 5E/10D. No recovery approval or token issuer changes. |
| GLB-03, D21, NOT-01/03 | Keep managed Supabase and provider boundaries; assign monitoring and restore evidence to 9D/9E, separate release approval to 10E, and observed capacity gates to pilot/commercial operations (11/12). Preserve MSG91 delivery and Widget evidence prerequisites. |

## Normative requirements

| Stable ID · source | Status / requirement | Portal and authorized role | Dependencies → batch | Database impact and authorization | Required evidence |
| --- | --- | --- | --- | --- | --- |
| GLB-01 · MASTER | V/A · five portals, modular stack, relevant V1 parity and recognizable identity | All · maintainers/users as scoped | 1–4 → 6A–6H, 7L, 10A | Reuse monorepo/schema; no new issuer or cross-project credentials | Five builds and authentic workflow parity; verify Hostinger sizing and runtime, no V1 defects reproduced |
| GLB-02 · MASTER | A/H · AM/PM, zoned timestamps, responsive WCAG 2.2 AA, EN/HI/MR, low-data | All · approved actors/users | GLB-01 → 6B–6H, 8C, 9B | Hospital day/backend timestamps; private settings; no unsafe data cache | Native-speaker Hindi/Marathi, assistive tech, desktop/tablet/mobile, DST/day boundaries, constrained network |
| GLB-03 · MASTER | V/A/H · tenant security, integrity, audit, restore, test coverage, release quality | All · trusted maintainers and reviewers | 4, SES-01 → 5D/5E, 7L, 8A–8F, 9A–9F, 10F | RLS, server-only credentials, atomic updates, auditable admin/finance, minimize data | Signed direct-API evidence, ≥80% business logic target, concurrency/browser suites, demonstrated restore, no known release blockers |
| SA-01 · SA-SPEC-001 | V/A · individually named private-ID/password/TOTP operators, business email contact, dashboard provisioning, lifecycle and last-admin guard | SA · separately authorized named operator | SES-02/RBA-04 → 5D, 6E, 7B | Operator identity and audit/approvals; no shared credentials or self-approved privilege | Bootstrap/recovery drill, concurrent deactivate/last-admin, approval, revoke/reactivate |
| SA-02 · SA-SPEC-001 | A · onboarding and Administrator approval; finance, cash/corrections, oversight and maintenance | SA · designated verifier, finance actor or publisher | HOS-01, FIN-02/03, REP-01 → 7B, 7I, 7J, 7K | Tenant state/approvals and aggregate scope; no ordinary clinical access | Separate permissions, scoped publish and ledger reconciliation, exceptional access independently approved, audited and expired |
| HOS-01 · HOS-SPEC-001 | A · physical-branch draft, identity and approval, material-change review | SA · verifier; H · designated Administrator | FLE-01/RBA-02 → 7B | Tenant draft, licensing and evidence, protected Storage | Retry/no orphans; preactivation config only; activation/initial admin login works for single clinician |
| HOS-02 · HOS-SPEC-001 | A · progressive branch setup, contacts/media/location, departments, hours, closures, schedules, optional cabins/devices | H · scoped Administrator; SA · approved reviewer | HOS-01 → 7B/7C, 6F | Related configuration, protected evidence; no facilities module | Configuration and isolated branches; material changes controlled; optional hardware not required |
| HA-01 · HA-SPEC-001 | A · verified employee membership, platform approval for every Administrator appointment, scoped operations and independent leave/attendance | H · active Administrator; SA · authorized platform approver | FLE-01/02, HOS-01 → 5C/5D, 7B/7C, 7K | Required scoped employee ID; retain grant and approval lineage; operations/finance scopes separate | Additional appointment denied without platform approval; no self-grant/financial correction; independent attendance/leave; routine self-scheduling only as authorized |
| DOC-01 · DOC-SPEC-001 | A · verified Doctor/employee membership, experience and consultation languages required before public publication, assigned queue/consultation, own reports | H · active verified Doctor | FLE-01/03, CON-01 → 7C/7D/7G/7H/7K | Branch assignment and mandatory employee ID; minimum public projection; care-context-only medical access | Publication denied if either required field missing; schema default not evidence; verify scoped clinical action and own-report access |
| REC-01 · REC-SPEC-001 | A · approved Receptionist grant on verified employee membership; walk-ins, consented assistance, arrival/slips, separately authorized cash and own activity | H · Receptionist/approved collector | FLE-01, RBA-02/APP-02/FIN-02 → 7C/7F/7I/7K | Mandatory branch employee ID; actor and owner separate; collection scope independent | Missing/non-unique same-branch employee ID denied; no impersonation, duplicate arrival or cross tenant; restricted own exports only |
| PAT-01 · PAT-SPEC-001 | V/A/H · minimal phone-first fields, prefer-not-to-say/privacy delta, progressive optional profile | P · owner | SES-03/GLB-02 → 5E, 6C, 7D | Patients/acknowledgements and separate response semantics; restricted contact | Genuine native OTP/TOTP regression; all mandatory fields and optional alternatives; no unnecessary documents/photos |
| PAT-02 · PAT-SPEC-001 | A · optional patient-reported medical profile, provenance, family/guardian/booking rights | P · owner/delegate; H · authorized clinician | RBA-02 → 7D/7G | Patient/family relations and restricted sensitive data; distinguish unknown allergy | Show source/verification; adult booking cannot read medical; deny wrong relationship |
| PAT-03 · PAT-SPEC-001 | A · favourites, Digital Patient Card, histories, opt-in travel/location fallback | P · owner; H/Scn · narrowly approved verifier | RBA-03/APP-02 → 7D/7F/7H/7K | Scoped preference/identifier/projection; no QR-as-auth | Own history and revocation; no location-only arrival; favourite availability consistent |
| PAT-04 · PAT-SPEC-001 | A/H · non-smartphone paths, Senior Citizen Mode 60+ and accessibility for all, low-data | P · users; H · scoped assistance | GLB-02/REC-01 → 6C/6G, 7F, 9B | Minimal preferences, essential access and security preserved | Keyboard/AT, native speaker and constrained-network tests; print/manual fallback |
| FLE-01 · FLEX-SPEC-001 | V/A · 5C.2 shared identity, scoped employee ID and independent role grants locally verified; onboarding later | H · assigned staff/admin; SA · Administrator approver | SES-01 → 5C.2, 7C | Verified credential anchor, membership/grants and audit provenance; no automatic identity merge | Role combinations, branch-local employee uniqueness, verified linkage, pending grants and branch-mismatched doctors denied |
| FLE-02 · FLEX-SPEC-001 | V/A/H · exact fresh native binding, no privilege union or clock extension, local role/branch/account and server-stream revocation | H · one active role | FLE-01/RBA-01 → 5C.2/5C.4, 5E, 6D | Server-bound context family; scope version fences; keep legacy isolation | Signed old/new context and concurrent switch/revoke, stale cookie/two-tab evidence, unchanged expiry, authorized open-stream cutoff |
| FLE-03 · FLEX-SPEC-001 | A · professional verification, cross-hospital conflict prevention and historical retention | H · scoped manager/Doctor | FLE-01/HOS-01 → 7C | Versioned role/assignment lineage and schedules, no destructive cascade | Competing schedules rejected; deactivation revokes right without deleting appointments/audit |
| SES-01 · SESSION-SPEC-001 | V/A · signed Supabase issuer/binding preserved; private staff PIN 8–16/TOTP, 120-min idle/16-h max/5-min recent | H · staff | FLE-01/02 → 5C/5D/5E | Existing binding plus controlled session policy; no passive renewals | Boundaries, role switch, active vs passive touch, accepted staff login/session/refresh regression |
| SES-02 · SESSION-SPEC-001 | V/A/H · private platform ID/password/TOTP, 8-h max/5-min idle/2-min recent | SA · named operator | SA-01 → 5C/5D/5E | Retain native identity and session/credential versions | Accepted regression; test expired/inactive and sensitive actions before hosted sign-off |
| SES-03 · SESSION-SPEC-001 | V/A/H · Supabase OTP via MSG91 WhatsApp first/SMS alternative; shared 4 requests/8 attempts per 10 min, 30 s cooldown; 8 h/explicit up to 30 days; enrolled TOTP required | P · owner | Accepted 5B → 5C/5E | Exact native session/factor binding, no native AAL2 claim | Genuine signed Data API denial, OTP limits and prior enrollment/confirm/replay/invalid/removal lifecycle |
| SES-04 · SESSION-SPEC-001 | A/H · human recovery, no WhatsApp/SMS-only bypass of enrolled TOTP; independently verified, platform-controlled recovery for shared multi-hospital credentials | P/H/SA · assigned authority; platform only for shared staff | SES-01–03, FLE-01, RBA-04 → 5D/5E | Protected evidence, old-session invalidation across memberships and secure re-enrollment | A hospital cannot reset shared credentials; prove independent authority and denial, partial failure/retry, rotation, revocation and restore drill |
| RBA-01 · RBAC-SPEC-001 | V/A · enforce active role/tenant/state in server and RLS, minimal grants | All · scoped users | SES-01/FLE-02 → 5C/5D/5E | Auth predicates, approved functions, caches and context | Signed portal/Data API matrices across wrong tenant/role/session; no permissions union |
| RBA-02 · RBAC-SPEC-001 | A · patient/family ownership, assisted consent, clinical scope and paid access | P/H/SA · owner/delegate or approved actor | PAT-02/BOO-02/CON-02 → 5C, 7D–7I | Relationship, resource action and entitlement checks; clinical scope separated | Adult booking vs clinical denial, assisted actor trace, no data without payment entitlement |
| RBA-03 · RBAC-SPEC-001 | V/A/H · optional revocable device leases, QR verification and protected snapshot streams locally verified; device UX and future workflows separate | Dsp/Scn · stations; H/P · scoped actors | RBA-01 → 5C/5E, 6F, 7F/7H | Scope and revoke streams/leases; anonymous safe projections | Old stream/QR/lease denied; manual path, reconnect/cache and hosted transport evidence |
| RBA-04 · RBAC-SPEC-001 | A/H · independent privileged approvals, financial correction, exceptional medical access | SA · named distinct actors; H · restricted collector | SA-01/FIN-02/03 → 5D, 7B/7I/7K | Audit, time limit/scope and authorization evidence; no routine bypass | Deny self-approval/wrong role; audit recent auth, expiry and minimum scope |
| BOO-01 · BOOK-SPEC-001 | A · three lanes ₹20/₹20/₹0, voluntary upgrade unchanged queue and visit | P/H · patient or scoped staff | APP-01/02, FIN-01/02 → 7E–7I | Independent visit/queue/payment/entitlement, fee-free consultation DTOs | Verified upgrade preserves ID/token/order/arrival; ₹0 no treatment disadvantage |
| BOO-02 · BOOK-SPEC-001 | A · paid private tracking/ETA/travel, no charges on registration/family/card/history/simple follow-up | P · owner; H/Dsp · scoped ops/public | RBA-02/FIN-01/02 → 7D, 7H/7I/7J | Scoped entitlement; public safe projection and printable tokens | Entitled and regular lanes compared; no leaks, no accidental fee or queue priority |
| PAY-01 · PAY-SPEC-001 | A/H · inline warning, mandatory cancellation confirmation, non-refund on voluntary cancel/no-show, exception only | P · owner; SA · independent finance | APP-03/FIN-03 → 7E/7I/10B | Cancellation cause and auditable correction; no hospital approval | No checkbox/pop-up/extra step, no ordinary voluntary refund, professional commercial review |
| APP-01 · APPT-SPEC-001 | A · same-day/2 h opening and five-min hold, 3–10 min limits, max three unresolved, duplicate guard | P/H · owner/authorized Receptionist | HOS-02/PAT-02 → 7E | Local consultation date, hold/capacity constraints | Midnight/near opening, expiry and concurrent unresolved limit/active duplicate tests |
| APP-02 · APPT-SPEC-001 | A · atomic daily tokens 001+, no reset by shift/reuse; manual or scoped QR arrival, no GPS | H/Scn/P · authorized actor as applicable | APP-01/RBA-03 → 7E/7F | Daily assignment counter, nonce/arrival state | Competing calls allocate unique tokens and check in once, revoked/wrong tokens denied |
| APP-03 · APPT-SPEC-001 | A · separate visit/queue/payment/entitlement; no voluntary reschedule; authorized free replacement with consent | P/H · parties scoped | APP-01/BOO-01 → 7E/7F/7I | Link replacements safely without second charge; preserve history | No reschedule bypass, patient consent, source/replacement idempotent, follow-up not advance booking |
| QUE-01 · QUEUE-SPEC-001 | A · one doctor/session queue, fair priority and recommended/approved capacity, 30% default walk-in | H · approved admin/operations | HA-01/APP-01 → 7C/7E/7H | Capacity holds and queue order independent of money | Simultaneous walk-in/online fairness, configurable reservation and audited adjustments |
| QUE-02 · QUEUE-SPEC-001 | A · missed grace 5 min (2–15), actual call clock, ordered multiple recalls | H · authorized queue actor | APP-02/CON-01 → 7G/7H | Versioned calls, grace/recall events | No reorder by payment, FIFO of verified recalls after active/valid calls, race and session closure |
| QUE-03 · QUEUE-SPEC-001 | A · pause/resume, occupancy, congestion and recalculation | H · authorized operations, assigned Doctor | HOS-02/CON-01 → 7C/7G/7H | Authoritative occupancy and operational events | Conflict and stale event rejection, audited manual corrections, automatic refresh |
| QUE-04 · QUEUE-SPEC-001 | A · range/uncertainty, both lanes, learned timings and sparse fallback, travel buffer 20 min | P · entitled owner; H · scoped ops | CON-01/BOO-02 → 7H, 8, 9B | Operational samples and freshness; no clinical payload | Error, coverage and availability with sparse/history and actual durations, no exact-time claim |
| QUE-05 · QUEUE-SPEC-001 | A/H · VWR, public-safe display, 2 s normal/10 s fallback, degraded read-only + manual reconciliation | P/H/Dsp · entitled owner, authorized staff or safe viewer | RBA-03/QUE-01/FIN-01 → 7H/7L/9B | Distinct private/public read surfaces and versioned recovery | Payload negative, time/latency measured under load, outage reconciliation test |
| CON-01 · CONSULT-SPEC-001 | A · arrival, call, identity, start/end/time, short note and recommendation | H · verified assigned Doctor | APP-02/DOC-01 → 7G/7H/7J | Atomic consult/event timing and restricted notes | Correct transitions and queue updates; note required except any future expressly approved exception |
| CON-02 · CONSULT-SPEC-001 | A/D · restricted note and audited corrections; operational history and simple reminders only | H · treating Doctor; P · own safe history | RBA-02/CON-01 → 7G/7J/7K | Protect note/source history from ordinary admin/exports/external payloads | Verify correction integrity, privacy and absence of deferred clinical modules |
| FIN-01 · PAYMENT-SPEC-001 | A · gateway-independent Razorpay UPI, dynamic QR/link, ₹20 incl taxes/no surcharge, payment verification, receipts | P/H · customer/scoped capture; server verifier | BOO-01/APP-01 → 7I | Integer paise, signed verified merchant/order/amount/INR/appointment/capture/eligibility | Duplicate, delayed, missing and reordered callbacks; no double charge/fulfilment, wrong payload denied, PDF receipt |
| FIN-02 · PAYMENT-SPEC-001 | A/H · authorized cash hospital and collector, receipt, immutable ledger/remittance/bank proof | H · scoped collector; SA · authorized finance | RBA-04/REC-01 → 7I/10B | Separate collection/settlement events and balances; no credentials/revenue split | Role/tenant/explicit received check, receipt, no remittance double count, authorized agreements |
| FIN-03 · PAYMENT-SPEC-001 | A/H · daily reconciliation, support and exceptional corrections | SA · independently authorized finance/support; H · restricted own data | FIN-01/02/PAY-01 → 7I/7K/10B | Ledger corrections append/audit, restrict access, no card/UPI PIN/banking secrets/OTP | Daily totals and failed/duplicate/amendment events reconcile, exception review and reviewer authorization |
| NOT-01 · NOTIFY-SPEC-001 | A/D · routine Web Push/in-app, policy-approved essential MSG91 WhatsApp/SMS; no promotion | All as applicable · scoped recipient/operator | SES-03/GLB-02 → 7J/10C | Verified job/provider/template/preferences, MSG91 not issuer | Consent, expiry, minimal payload, verified callbacks and controlled account/route evidence |
| NOT-02 · NOTIFY-SPEC-001 | A · 5/3/next/called, ≥15 min delay, prepare/depart, follow-up day-before/open reminders | P · authorized entitled recipient where required | QUE-04/CON-01/BOO-02 → 7J | Distinct critical/security versus entitled job state, deduplication | Exact thresholds/timing, stale/suppression, essential notices without paywall |
| NOT-03 · NOTIFY-SPEC-001 | A/H · persistent jobs, signed callbacks, secure links, max 3 retries, <₹1 target and exceptions | P/SA/H · scoped workers/users | NOT-01/02 → 7J/7K/10C | Jobs, templates and costs; no medical/notes in messages | Replay/callback, retry/expiry, locale, cost and operational verification |
| REP-01 · REPORT-SPEC-001 | A · scoped dashboards, periods/defaults, doctor/department filters | P/H/SA · owner/appropriate role | RBA-04/QUE-03/FIN-03 → 7K | Row/aggregation and masked identifiers by default | Today/current-month defaults, all spans and scoped direct access; no note/medical content |
| REP-02 · REPORT-SPEC-001 | A · wait/capacity/attendance/prediction, booking and finance/notification/support/onboarding metrics | H/SA · authorized analytics; P · own history | Verified domain events → 7K | Metric definitions reconciled to unique appointment and ledger sources | Mean/median/P90 and distribution/coverage, refresh, no double counting or staff rankings/incentives |
| REP-03 · REPORT-SPEC-001 | A/H · live reports, daily/monthly summaries, PDF/Excel/CSV exports | H/SA · scoped report actor; P · own access only | REP-01/02 → 7K/9C | Authorized and expiring exports, protect sparse cohorts; independent detailed access | Own Reception activity/cash only, tests for tenant, masked data and expiry across formats |

## Additional features and unresolved scope

The owner supplied the [six-category field register](../V2_REGISTRATION_FIELDS.md) for 5C.2, superseding the historical [5C.1 missing evidence](../phase-5/V2_PHASE_5C_1_IDENTITY_MODEL.md#registration-evidence-and-open-field-decisions). Delivery remains in authorized product batches, not 5C.2.

| Trace | Field requirements | Future acceptance evidence |
| --- | --- | --- |
| SA-01 | [SA](../V2_REGISTRATION_FIELDS.md#super-admin--sa-spec-001) | Named operator fields, private UUID instead of email, controlled provisioning and no photo. |
| HOS-01/02 | [HOS](../V2_REGISTRATION_FIELDS.md#hospital--hos-spec-001) | Separate branches, mandatory vs conditional fields and activation gates; no media/device requirement or facilities module. |
| HA-01, FLE-01 | [HA](../V2_REGISTRATION_FIELDS.md#hospital-administrator--ha-spec-001) | Scoped employee ID; additional appointment and deactivation require platform approval. |
| DOC-01, FLE-03 | [DOC](../V2_REGISTRATION_FIELDS.md#doctor--doc-spec-001) | Verify professional fields, experience/languages before publication, schedule and capacity before booking. |
| REC-01 | [REC](../V2_REGISTRATION_FIELDS.md#receptionist--rec-spec-001) | Required membership fields, conditional shifts, no cross-hospital overlap or implied cash authority. |
| PAT-01/02 | [PAT](../V2_REGISTRATION_FIELDS.md#patient-and-family--pat-spec-001) | Required/optional patient and family fields, conditional guardianship, restricted emergency contact and no adult medical access by booking. |

The [feature register](../V2_APPROVED_FEATURE_REGISTER.md) supplies all 19 original IDs with portals, roles, dependencies, data/security effects and evidence. Each is approved, not delivered. Original feature 20 is **D**; other exclusions there are **D** or **X**, not backlog implementation authority. Design choices are **P** unless approved in [the decision register](../V2_REQUIREMENTS_ROADMAP_REVISION_REPORT.md#outstanding-decisions-and-risks); hosted/security/native-speaker evidence is **H**. Earlier draft-only REQ-ADD-001–020 numbers are retired; map via feature names, not matching numerals.

## Historical baseline ID crosswalk

The [accepted Phase 1 requirements snapshot](https://github.com/sahillwankhade/OCAIS-V2/blob/417ccdaa1d78fa90d5b6e4fb07889b5bb134214f/docs/V2_REQUIREMENTS.md) preserves original wording and stable IDs. The following crosswalk preserves coverage/lineage, not superseded implementation hypotheses. Status, role, phase and evidence are those of the mapped current rows. Colon denotes the shared prefix; numbers and ranges expand to literal three-digit IDs.

| Legacy requirements | Current mapping |
| --- | --- |
| REQ-NF:001-010 | GLB-01/03 · separate V2 foundation and release |
| REQ-SEC:001,006,007,009 | SES-01–04/RBA-01 · signed identities and assurance |
| REQ-SEC:002-005,011,018,019 | RBA-01–04/FLE-01–03 · tenant/role/resource/station boundaries |
| REQ-SEC:008,012-014,020 | GLB-02/03/RBA-01 · safe inputs, responses and headers |
| REQ-SEC:010,015-017,021 | GLB-03/RBA-04 · audit, secret boundaries, no production mocks |
| REQ-PERF:001-007,009 | GLB-03/QUE-04/REP-03 · measured performance and database integrity |
| REQ-PERF:008,010 | GLB-03 · restore, operational readiness and redaction |
| REQ-MAINT:001-007 | GLB-01/03 · maintainability and typed migrations |
| REQ-F-PAT:001-002 | PAT-01/SES-03–04 · registration, assured access, recovery |
| REQ-F-PAT:003,011-013 | PAT-01–04 · profiles, discovery and history |
| REQ-F-PAT:004-006 | BOO-01–02/APP-01–02 · checkout and ownership |
| REQ-F-PAT:007,009 | NOT-01–03/QUE-05 · delivery and guidance under current channel policy |
| REQ-F-PAT:008,010 | APP-02/RBA-03/QUE-05 · QR and safe projections |
| REQ-F-PAT:014 | PAT-01/02, CON-02 · privacy acknowledgements and restricted optional history; general clinical forms deferred |
| REQ-F-PAT:016 | PAT-01/02, REC-01, SES-04 · authorized walk-in linkage; historical ownership requires verified human-assisted recovery |
| REQ-F-PAT:015 | PAT-01/GLB-02 · profile/accessible experience |
| REQ-F-HOS:001-003,018 | SES-01/02/04/FLE-01 · staff login and reviewed recovery, not unilateral PIN reset |
| REQ-F-HOS:004-005,010-013,015-016 | HA-01/DOC-01/CON-01/QUE-02–04 · operational console and transitions |
| REQ-F-HOS:006,021-022 | RBA-03/QUE-05 · optional restricted stations |
| REQ-F-HOS:007-009 | REC-01/APP-02 · walk-in, linkage and eligible arrival |
| REQ-F-HOS:014,020 | CON-01–02 · deferred prescriptions/forms; no launch implementation |
| REQ-F-HOS:017,019,023 | HA-01/FLE-01–03 · staff, schedules and independently approved corrections |
| REQ-F-ADM:001 | SA-01/SES-02 · named platform operator authentication |
| REQ-F-ADM:002-003,005 | SA-02/HOS-01–02 · onboarding and oversight, not platform-only ordinary hiring |
| REQ-F-ADM:004 | SA-02/GLB-03/REP-01–03 · permitted platform monitoring |
| REQ-F-RT:001-002 | RBA-03/SES-01/QUE-05 · verified issuer and Realtime |
| REQ-F-RT:003-006 | NOT-01–03 · delivery and follow-ups; WhatsApp outside approved scopes remains deferred |
| REQ-F-PAY:001-005 | BOO-01–02/PAY-01/FIN-01–03 · fee, reservation, events and reconciliation |
| REQ-PRO-H01, REQ-PRO-D01, REQ-PRO-P01, REQ-PRO-S01 | HOS-01–02/DOC-01/PAT-01–02/FLE-01–03 · data-minimized profiles |
| REQ-FEE-001 | BOO-01/PAY-01/FIN-01–03 · fee and retirement |

## Legacy traceability crosswalk

Use the canonical requirement above, not old Milestones 1–4 or hypothetical API names. The duplicate legacy REQ-017 is disambiguated by its requirement label. No alias is a new approval.

| Historical matrix IDs | Current requirement mapping |
| --- | --- |
| REQ-001, 002, 003 | REQ-F-PAT-001, 002, 003 respectively |
| REQ-004, 005, 005b, 006, 007, 008, 009 | REQ-F-PAT-004, 005, 006, 007, 008, 009, 010 respectively |
| REQ-010, 010b, 010c, 011 | REQ-F-PAT-011, 012, 013, 014 respectively |
| REQ-012, 013, 014, 015 | REQ-F-HOS-001/003, 004, 005, 006 respectively |
| REQ-016, 016b, 016c, 016d | REQ-F-HOS-007, 009, REQ-FEE-001 (now BOO-01/FIN-02; scoped cash approved), REQ-F-HOS-008 respectively |
| REQ-016e, 016f, REQ-017 (doctor console), REQ-017 (staff management), 017b | REQ-F-HOS-011, 014, 010, 017, 018 respectively |
| REQ-018, 018b, 019, 020 | REQ-F-HOS-019, 020, 021, 022 respectively |
| REQ-021, 022, 022b, 023 | REQ-F-ADM-001, 002, 005, 004 respectively |
| REQ-024, 025, 025b, 026 | REQ-F-HOS-021, 022, 016, 023 respectively |
| REQ-027, 028, 029 | REQ-F-PAY-001–005 and REQ-FEE-001; REQ-F-RT-003–006; REQ-F-PAT-014 and REQ-F-HOS-020 respectively |
| REQ-030, 031, 032 | FLE-01–03; REQ-SEC-010; REQ-PERF-010 and retention decision D17 respectively |

## V1 defect prevention

Source: [V1 known issues](../V1_KNOWN_ISSUES.md), [V1 workflow/route evidence](../V1_WORKFLOW_DOCUMENTATION.md) and owner regression requirements. Existing FIX IDs are retained; only tested slices count as verified. Gates apply to all affected boards, with final actual database integration at 7L/8. Production approval requires zero known release blockers, not a guarantee of defect-free software.

| IDs / defect | Status and actor | Batches / dependencies | Data and security impact | Regression acceptance |
| --- | --- | --- | --- | --- |
| FIX-001/002 · default doctor PIN, exposed hash | V: accepted Auth subset; A: future provisioning/API · Hospital/admin | 5D, 7B/7C, 7L · 5A/5B role/session contracts | staff_accounts, credential versions; safe DTOs | Reject weak/default credentials; queue and staff endpoints never include hashes; fresh staff login exercised. |
| FIX-003/007/013/014 · asynchronous checks, unsafe RLS and station access | V: prior signed human cases; A: future roles/devices | 5C/5D/5E, 7L · existing tenant RLS | Policy and grant review; no privileged fallback; device role boundary | Real signed allow/deny across tenant, role, owner and device; revoke-and-reconnect negatives. |
| FIX-004/006/012 · mock fallback, schema drift and misconfiguration | V: foundation checks; A/H: real business/release evidence · all | 7A/7L, 8/10 · validated runtime config | Single applied schema, real database integration, no production mock | Required workflows run against actual synthetic DB; release rejects improper settings and mock-only proof. |
| FIX-005, FIX-REV-001 · incomplete onboarding and new hospital admin cannot sign in | A: business workflow · Super Admin and hospital initial admin | 7B, 7L/8 · provisioning/identity contract | hospitals, staff/membership records and audit; transaction or reconciled states | Inject partial failure, retry and ensure no orphan/duplicate; fresh approved admin authenticates; unapproved tenant not operational. |
| FIX-REV-002 · new staff cannot sign in and stale sessions after changes | V: existing signed rotation; A: future membership/provisioning lifecycle · Hospital admin/staff | 7C, 7L/8 · 5C scope and 7B | staff_accounts, credential version, sessions | New scoped staff sign in; old role/session rejected immediately on reassignment or deactivation. |
| FIX-REV-003 · directory not synced and frontend/database mismatch | A: business workflow · Hospital and Patient | 7C/7D/7H, 7L/8 · consistent projections and events | doctors/staff/queue state, safe retries | Authorized create/update/deactivate reflected in all appropriate views; stale event reconnect converges; no mock success. |
| FIX-008/009 · inconsistent IDs and query performance | A: future proof; V: selected existing constraints · all maintainers | 7A, 8/9 · applied schema | Reuse existing UUIDs/FKs; query-driven indexes, no UUID-v7 conversion mandate | Mixed old/new data retains referential integrity; measure representative selective queries. |
| FIX-010 · unsafe removal of clinical history | V: selected Phase 4 protection; A: future clinical workflows | 7A/7C/7G, 7L/8 · retention | No destructive clinical cascades from staff/profile actions | Deactivate staff/doctor and retain appointments, forms, prescriptions and audit; verify least privilege. |
| FIX-011 · browser security headers | A: future review on release surfaces · all | 5D, 6H, 9/10 · trusted ingress | CSP and protection at portal boundaries, no unsafe content | Validate correct headers/behavior across all five production-shaped portal builds. |
