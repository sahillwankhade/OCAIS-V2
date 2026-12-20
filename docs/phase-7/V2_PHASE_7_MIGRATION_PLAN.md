# Phase 7 migration inventory and planning order

Preserve migrations 1 through 42 byte for byte. The planning groups below describe dependencies. The inventory records the applied local migration order. Hosted chain alignment remains a separate B06 decision.

| Local ordinal | Migration | Scope |
| --- | --- | --- |
| 31 | 20261217130000_branch_onboarding.sql | Private branch cases and command history |
| 32 | 20261217130100_branch_provisioning.sql | Branch review, provisioning and activation |
| 33 | 20261217130200_branch_enrollment.sql | Private Administrator enrollment and reuse |
| 34 | 20261217130300_branch_operational_fences.sql | Branch and staff operational fences |
| 35 | 20261217142304_authoritative_staff_management.sql | Verified staffing, role grants, enrollment and protected approvals |
| 36 | 20261217142306_authoritative_schedules.sql | Effective periods, assignments, policies and schedule conflicts |
| 37 | 20261217142308_attendance_and_leave.sql | Physical attendance, leave and independent corrections |
| 38 | 20261217142310_availability_and_readiness.sql | Availability and revision-bound activation readiness |
| 39 | 20261218035030_patient_family_and_verified_discovery.sql | Signed patient records and purposes, verified discovery, favourites and revocable cards |
| 40 | 20261218093341_queue_first_booking.sql | Capacity claims, checkout evidence, immutable token history and queue-first appointments |
| 41 | 20261218101600_reception_operations.sql | Desk subjects, consent, shared allocation, restricted linkage, arrival evidence and token slips |
| 42 | 20261218181727_operational_consultation.sql | Cabin occupancy, queue commands, restrictions, clinical note revisions and follow-up recommendations |
| 43 | 20261218194852_smart_queue_engine.sql | Shared order, hold return and expiry evidence, disruption, continuity signals, estimates and isolated tracking |

## Planning groups

| Group | Dependency and additive change | Proof before enabling |
| --- | --- | --- |
| 31 · 7B | On 30 add scoped review, command results, stream/outbox, branch revisions, provisioning and private evidence | Deny default grants, exercise invitation replay, audit and no live setup operations |
| 32 · 7C | Attach verified employment, duties, departments, periods, attendance, leave, policies, restrictions and cabin history to existing grants | Reconcile legacy anchors manually, check cross-tenant overlaps, policy versioning and old session denial |
| 33 · 7D | Add explicit gender response, beneficiary bridge, purpose grants, guardian proof, private health, directory, favorites and cards | Verify supplied data, publication, revocation and ownership denials |
| 34 · 7E | Add day_book, reservation, demand claim, allocation registry, visit extension and command paths | Backfill prior numbers including deleted and terminal visits. Validate collisions, concurrency and day rollover |
| 35 · 7F | Add desk subjects, historical link cases, consent and arrival evidence | Verify non-smartphone path, receipt denial, duplicate scans and branch isolation |
| 36 · 7G | Add consultation, occupancy, note revisions, follow-up and independent status | Competing handover, manual finish and clinical denial |
| 37 · 7H | Add call and hold episodes, return sequence, disruption watermark, projections and predictions | Replay queue history, test timer races and anonymous station views |
| 38 · 7I | Add intent, evidence, fulfilment, entitlement, receipt, journal, grants and reconciliation | Match legacy totals separately. No live money until integration and provider approval |
| 39 · 7J | Add delivery jobs, subscriptions, approved templates, callbacks and cost | Consent, deduplication and suppression proof |
| 40 · 7K | Add summary definitions, export jobs, support and targeted notices | Reconcile totals and authorize downloads |
| 41 · 7L/7M | Validate readers, fences, stream checkpoints and compatibility cutover. Use migrations only for actual schema changes | Full restore, comparison, failure and reconnect evidence before retirement |

## Compatibility and forward correction

- Keep appointments.slot_date as the local service date during transition. Preserve historical slot_start_time and slot_end_time. Add service-day reference and a booking model discriminator. Existing NOT NULL times require a reviewed relaxation with checks requiring both times for legacy rows and neither for queue rows. No fake clock values. Restrict uq_appointments_active_slot to legacy demand after new constraints validate. Keep internal schedules separate. uq_doctor_schedule_day ignores effective versions, so introduce versioned periods before retiring its scheduling use.
- uq_appointments_active_token excludes completed, cancelled, no-show, skipped and deleted rows. Backfill the immutable allocation registry and seed each counter from historical maximum. Preserve conflicting historical IDs and record every collision for review. Block affected scopes until reconciled. Never renumber. Replace legacy claim_walk_in, appointment transitions and display ordering by slot time with guarded allocation and queue projection. Preserve authorized callers through versioned adapters. Disable bypass writers before opening queue intake.
- Existing appointments.patient_id requires patients with unique phone and PRN. Add required beneficiary linkage for new visits. Allow null account reference only for a verified desk-created local subject under the new model after RLS, RPC and reader tests. Keep legacy owner predicates closed on missing account. No shared placeholder patient. Migrate gender defaults through explicit new responses. Never infer Prefer not to say from OTHER.
- Preserve legacy payments as attributable history. Their mandatory appointment and patient keys cannot represent a pending reservation or anonymous desk collection. New journals become authoritative for new activity. Reconcile old payment flags, mock methods, webhook payloads and amount units without counting them twice. Restrict old notes and prescriptions. No new deferred clinical writes.
- doctors.consultation_fee has a required default 500 and positive check. Exclude from public and new business contracts immediately. Inventory readers, fixtures, grants and generated types. After compatibility proof remove the write requirement and default, archive restricted history where required, then separately authorize removal of the obsolete check and column. No conversion to service revenue.

## Execution and recovery gates

For each group rehearse empty reset and populated upgrade on isolated synthetic copies. Capture schema, ACL, policy and data counts, encrypted verified backup and rollback point. Add nullable fields or safe defaults, backfill in resumable key ranges, quarantine orphans, compare old/new projections and validate constraints before switching. Budget lock and statement timeouts. Build large indexes concurrently only in supported nontransactional steps with invalid-index cleanup. Regenerate types and test all dependent portal, direct RPC, RLS and worker paths. Preserve Phase 5 ACL corrections.

Gate writes independently. On mismatch stop new commands, drain workers, retain evidence and restore compatible reads. After authoritative new writes use forward repair and replay with deduplication. Never roll back money, token history or security revocations by blindly restoring an older snapshot. Any destructive retirement needs separate approval, retention clearance and tested recovery.

## Applied Phase 7I migration

44 — 20261218204000_verified_payment_ledger.sql: payment intents, provider evidence, accounting, governed fulfilment and entitlement, receipt and financial review. Preserve earlier migration bytes and historical visits.

## Applied Phase 7I.1 migration

45 — `20261219025000_financial_authority_closure.sql` adds paid-visit financial safeguards, independent unmatched resolution and immutable command outcomes. Migrations 1–44 are byte-identical.

## Phase 7J migration

46 — `20261219050000_notification_authority.sql`: private notification event/job authority, preferences, subscriptions, attempts, signed synthetic evidence, travel and escalation.

## Phase 7J forward safeguards

47 — `20261219120000_notification_safeguards.sql` replaces notification functions for subscription consent, delivery eligibility, in-app due publication and cost attribution. Migrations 1–46 remain unchanged.

## Phase 7K migration

Migration 48 (`20261219150000_reporting_authority.sql`) adds bounded reporting projections, private export jobs, summary revisions and scheduling authority, configurable cohort and prediction policy, and targeted maintenance notices. Existing migrations 1–47 stay byte-identical. No production policy row or scheduler activation is included.

Phase 7K.1 corrective engineering, migration 49 and the original scenario coverage are documented in the [corrective closure report](PHASE_7K_1_CORRECTIVE_CLOSURE_REPORT.md). Overlap policy, production retention, external messaging and other inherited acceptance gates remain pending. Phase 7L is outside this phase.

### Phase 7L additive migration 50

20261220110000_display_operational_break_projection.sql extends the existing station lease projection with an operational break state and nullable anonymous called, missed and recalled tokens. It uses the existing scoped queue rows, restrictions and queue-event evidence. No table, patient identifier, finance detail or historical record is changed. The previous 49 files remain byte-identical. Populated upgrade preserves representative data and existing RPC execution grants; fresh-install, generated-type and full-suite evidence belong in the Phase 7L verification and recovery reports.
