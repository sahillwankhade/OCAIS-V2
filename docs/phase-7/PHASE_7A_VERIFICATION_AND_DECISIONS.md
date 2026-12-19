# Phase 7A · Review record and decision register

Phase 6 engineering was owner-approved at [7e540c5](https://github.com/sahillwankhade/OCAIS-V2/commit/7e540c50040a00d4ed8c0ff2e528a5f6c7e60e28). [Run 49978914674](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49978914674) passed six jobs, including lint, 14 workspace typechecks, five builds, 365 cases (115 unit, 146 portal, 89 database and 15 authenticated browser), 30 migrations and generated-type parity. Git verified a full-history bundle before branching. SHA-256 `293878F249512ADB1AA260C6B4207729C58A9AF7A38C3EFEF3C1DDD39C3B6E79`.

The [design index](PHASE_7A_DATABASE_EXPANSION_DESIGN.md) maps the migration chain, public types, registration scope and approved features. Delivery checks compare the branch with the accepted base, validate links and document count, and require the same six CI gates on the new draft head. The PR description records that run to avoid changing the commit under test. The only workflow amendment adds the Phase 6 base to the PR trigger. Proposed tables, APIs, RLS behavior, payment accounting and integrated concurrency tests await implementation.

## Conflicts resolved from current authority

| Earlier evidence | Governing decision |
| --- | --- |
| Exclusive slots, active-only token uniqueness, consultation_fee default | BOOKING-001 and the fee policy require queue admission and perpetual token history within the day. Follow the [forward correction](V2_PHASE_7_MIGRATION_PLAN.md). |
| 6D.2.1 and 6D.4 allow some timed-break bookings | [BREAK-002](../phase-6/PHASE_6D_5_CROSS_ROLE_CONTRACT.md) blocks both intake and entry while active. Earlier booking stops alone affect intake. |
| Check-in as prerequisite, missed before every hold, timer-only cancellation | [QUEUE-002 and HOLD-001](../phase-6/PHASE_6D_2_3_QUEUE_LIFECYCLE_CLOSURE.md) admit directly, permit direct deferral and require protected expiry. A current eligible token may be held before entry. A consultation already underway continues. |
| Legacy staff role, embedded credentials, prefilled gender and experience | Preserve Phase 5 verified identities and independent grants. Explicit supplied data and evidence govern publication. Old defaults do not establish consent or verification. |
| Approximate walkthrough figures | Use [admission rounding](../../apps/shared/src/admission.ts) with a ceiling on protected demand. Keep the approved 30/60/30% defaults. Replace sample timing and financial responses with verified facts in later phases. |
| Free visit, private tracking and non-refund policy | Free and paid share order. Upgrade changes entitlement only. Voluntary non-refund coexists with independently reviewed corrections and agreed disruption remedies. |

## Owner and dependency decisions still open

- Before migration approval confirm unresolved-checkout counting across delegates and assisted subjects, duplicate identity resolution for unlinked walk-ins, protected-lane classification for remote assistance, and disposition of reservations crossing changed restrictions. Proposed starting rule is three per patient across tabs and channels. Also serialize account-level quota for authorized family checkouts pending confirmation. Preserve uncertain funds for reconciliation.
- Before 7B–7D approve evidence sufficiency, authorized independent reviewers for solo clinics, identity conflict escalation, guardian/delegation validation, publication allowlist and media retention. Follow [registration classifications](../V2_REGISTRATION_FIELDS.md). No new mandatory identifiers by inference.
- Before 7H–7K approve congestion and calibration thresholds, heartbeat policy, delayed evidence review, reporting suppression, export expiry, messaging templates, escalation and costs. Require provider validation, financial/legal review of taxes, exceptional remedies, cash limits and settlement deadlines. Never use mock outcomes as proof.
- Preserve [B01–B10](../phase-5/V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md) including exact-subject revocation, MSG91 proof, restore reconciliation, independent post-backup history, custody, hosted chain alignment, staffing, historical association, hosted security and downstream evidence. Repository migration count cannot establish hosted state.
- [Phase 6 external checks](../phase-6/PHASE_7_HANDOFF.md) remain open for independent Hindi and Marathi, human assistive technology, physical Android/iOS, cameras, TVs, installed voices and real multi-device recovery. Carry untested interactions into TEST-001. Preserve separate station rollout, MOBILE-001 and production approval. Deferred clinical features, caregiver access, paid priority, extra WhatsApp use and other excluded features remain outside this design.

## Privacy, retention and restoration

Apply purpose and field allowlists at collection and read. Keep raw documents, notes, recovery material and provider evidence in distinct restricted storage. Encrypt sensitive data and backups with separate key custody. Audit actor, purpose, decision and reference without raw secrets, medical content or precise location. Remove expired links and transient journey data. Redact contact and payment details in logs and exports.

Retention schedule requires approved durations by class before production. Anchor draft and document review to abandonment or decision, export files to issue, private delivery metadata to expiry, operational and health records to closure, and financial, security and audit evidence to settlement, dispute or investigation closure. Freeze under legal hold. Enforce scoped purge or irreversible anonymization with audited counts and matching backup expiry. Preserve minimum replay and statutory evidence. Deactivation cannot cascade into history.

7M requires persistent volumes, encrypted automated database and separate file backups, protected authentication recovery material, pre-migration copy, disk monitoring and failure alerts. Restore in isolation with outbound delivery disabled. Verify version chain, ACLs, Auth, storage hashes, revocations since backup, sessions, token maxima, balances and outbox cursors before permitting writes. Reconcile newer security and payment evidence independently. Block reopening on gaps. Owner approval of recovery objectives, retention and custody, then measured Phase 9 recovery evidence, precede production.

**Stop at design review.** Supervisory and owner approval of 7A is required before 7B or any proposed migration.

## Phase 7E owner decisions

- Enforce at most three unresolved checkouts per canonical beneficiary and initiating account across channels. The reservation defaults to five minutes. A scoped Administrator can set a branch reservation window from three to ten minutes.
- Retry preserves the original deadline. Cutoff, stop and break block new claims. A valid claim keeps its deadline through changes and converts only after current eligibility, service date and evidence checks. Capacity reductions protect existing commitments.
- Expiry releases the seat. Late or conflicting evidence stays available for reconciliation and does not allocate another visit or initiate another charge.

## Phase 7F local decisions

- Desk subjects use a tenant-scoped identifier with name, age and registration consent. A demographic match prompts restricted review. Existing accounts use a 30-minute revocable booking consent reference and the existing canonical family authority.
- The Phase 7E allocator serves all desk lanes. Physical presence chooses the protected lane independently of price. A durable local payment intent references a reservation or an existing upgrade visit.
- Historical linkage proceeds through hospital evidence, independent review and a distinct administrator association. The token slip locator alone grants no access. Arrival provenance is a separate manual or leased-station record.
- Provider verification, payment receipt issuance and entitlement remain gated for 7I. Printer stock, cameras, displays, and multi-device connectivity retain their external acceptance gates.

## Phase 7I commercial and provider gates

The approved service price remains 2,000 INR paise. Local synthetic payment, cash and bank evidence are isolated. Production merchant identity, tax treatment, provider charges, evidenced settlement/refund capabilities, cash limits and remittance deadlines require owner and financial/legal acceptance. No production figures have been inferred.

## Phase 7J delivery gates

MSG91 account, Meta templates, DLT, live signed delivery reports, real Web Push keys and device behavior, congestion thresholds and expense evidence remain external gates. The existing native OTP fixture and shared policy limits are preserved.

## Phase 7K policy decisions pending

Set production cohort thresholds and overlap rules, export expiry and retention limits, the prediction sampling milestone, and scheduler activation. Agree audited delegation provisioning for hospital finance, expanded maintenance audience targeting and the approved external delivery basis before activation. No production defaults were inferred. Preserve Phase 9B calibration and Phase 9C privacy acceptance.

Phase 7K.1 corrective engineering, migration 49 and the original scenario coverage are documented in the [corrective closure report](PHASE_7K_1_CORRECTIVE_CLOSURE_REPORT.md). Overlap policy, production retention, external messaging and other inherited acceptance gates remain pending. Phase 7L is outside this phase.
