# Phase 7A · Business architecture and database expansion

The [master](../V2_REQUIREMENTS.md), [registration register](../V2_REGISTRATION_FIELDS.md), [approved features](../V2_APPROVED_FEATURE_REGISTER.md), [roadmap](../phase-2/V2_IMPLEMENTATION_ROADMAP.md) and [Phase 6 handoff](../phase-6/PHASE_7_HANDOFF.md) govern this proposal. Owner approval of Phase 6 engineering permits design only. No SQL in this package has been applied.

Keep five independent portal builds and one modular business authority over PostgreSQL. Supabase Auth authenticates. Server commands and guarded database functions authorize each resource. PostgreSQL commits decisions and events together. Limited workers deliver messages and reconcile providers outside transactions. All portals read projections from the same facts. Retire synthetic transitions from production paths. Preserve manual arrival and announcements through separate kiosk rollout.

## Inventory at migration 30

Reconciled [migration chain](../../supabase/migrations) against [generated public types](../../packages/database/src/generated/types.ts). Private security objects require SQL inspection. Numbers below are repository order. Each public table appears in one inventory group.

| Existing surface | Retain and constrain | Expansion needed |
| --- | --- | --- |
| hospitals, clinic_holidays, digital_forms | Tenant ID, zone, hours, holiday dates. Flat address, department array and settings lack verification history. Forms grant no clinical scope. | Branch revisions, documents, departments, hours, closures, onboarding and approval history |
| staff_accounts, staff_identities, staff_memberships, staff_role_grants | 16–18 separate verified anchor, membership and grants. Scalar legacy role and present_today cannot authorize operations. | Employment, grant reviews, verified professional profile, assignments, conflict calendar and attendance |
| doctors, doctor_schedules, hospital_devices | Branch doctor ID, effective schedules and registered hardware. Free-text cabin, delay and pause flags lack independent provenance. | Versioned periods, policy, restrictions, cabin leases and occupancy. Reuse private station leases from 20 |
| patients, family_members, qr_nonces | Preserve profile, verified subject, PRN and single-use proofs. Primary account relationship alone cannot prove current delegation. | Beneficiary identity, consent, medical isolation, walk-in association and card revocation |
| appointments, queue_positions, prescriptions | Keep visit identity. BOOKED through SKIPPED, cached position, slot and payment columns cannot represent simultaneous states. Freeze legacy prescriptions. | Day allocation, reservation, hold, call, entry, note, entitlement and projection history |
| payments, webhook_events | Existing payments require appointment and patient. Provider indexes and processed flags cannot protect pre-booking intent or guarantee fulfilment. | Intent before appointment, deduplicated evidence, immutable journals, reconciliation and receipts |
| notifications, notification_deliveries, audit_logs | Retain delivery attempts and restricted audit. Existing channel/status enums are limited. | Versioned outbox, recipient jobs, subscriptions, preferences, consent, cost and restricted reports |
| app_sessions, auth_attempts, auth_challenges, auth_factors, auth_operator_invitations, auth_patient_pending, auth_provider_state, platform_operators | Preserve authentication and invitation ownership. Never repurpose patient pending or platform invitations for business drafts. | Separate business profiles and provisioning requests bound to approved identities |

01–09 establish the original model, partial indexes, financial checks, QR and session helpers. 10–12 correct recursion, privileges and search paths. 13–15 bind native sessions and factors. 16–22 fence staff scope, resources, devices, clocks and resets. 23–28 protect privileged delegations, suspensions, appointments, continuity, patient recovery and keys. 29–30 narrow authentication RPC and residual ACLs. Preserve private context families, factor bindings, administrator guard, custodians and recovery audit. No replacement identity store.

## Requirement ownership

| Phase and requirements | Write authority and read contract | Approved feature IDs |
| --- | --- | --- |
| 7B SA/HOS/HA | branch_revision → reviewBranch, activateBranch, provisioning status | 44 |
| 7C FLEX/RBAC, CAPACITY-001, AVAILABILITY-001, LEAVE-001 | assignment, policy, attendance, leave → configureAssignment, eligibility | 12,31,32 |
| 7D PAT, UI-001 | beneficiary, delegation, favorite, card → authorizeFamily, discover, revokeCard. Preserve optional 60+ mode, all-age access and low data | 05,16,36,39 |
| 7E BOOKING-001 | reservation, day_book → reserve, fulfil, cancel | Same-day only |
| 7F REC, QUEUE-002 | visit subject, link_case → deskBook, recordArrival, verifyLink, upgrade | 10,35,40 |
| 7G DOC, QUEUE-001 | consultation, note_revision → enter, finish, recommendFollowUp | 23 |
| 7H SMART-001, BREAK-002, HOLD-001 | restriction, hold_episode, queue_event → restrict, call, hold, return, recall, waitingRoom | 01,02,07,11 |
| 7I PAY/PAYMENT | intent, journal → collect, reconcile, correct | 48 |
| 7J COST-001 | message_job → dispatch, acknowledge | Essential delivery |
| 7K REPORT | summary, export_job, notice → report, export, publishNotice | 26,48,50 |
| 7L OFFLINE-001 | stream, command_result → snapshot, changes, recover | Five portals |
| 7M QUALITY-001, TEST-001 | Persistent synthetic stack and restore evidence | Local and remote devices |

See [relationships](V2_BUSINESS_ENTITY_RELATIONSHIP_MODEL.md), [fields](V2_BUSINESS_FIELD_DICTIONARY.md), [authorization](V2_BUSINESS_PERMISSION_RLS_MATRIX.md), [transitions](V2_OPERATIONAL_STATE_MACHINE_CONTRACTS.md), [money](V2_PAYMENT_LEDGER_AND_RECONCILIATION_DESIGN.md), [interfaces](V2_BUSINESS_API_AND_EVENT_CONTRACTS.md), [migration sequence](V2_PHASE_7_MIGRATION_PLAN.md), [acceptance](V2_PHASE_7_ACCEPTANCE_TEST_MATRIX.md) and [decisions](PHASE_7A_VERIFICATION_AND_DECISIONS.md).
