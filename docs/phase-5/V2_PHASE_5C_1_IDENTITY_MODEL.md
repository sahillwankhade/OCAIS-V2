# Phase 5C.1 — proposed staff identity ERD and field dictionary

**Owner-review design, not a schema or implementation.** The shared identity, hospital membership and independent role grant are the preferred direction. Exact schema and migration details (D01), session switching (D02), Realtime revocation (D03) and approval/recovery workflow details (D04) remain review gates. See [master requirements](../V2_REQUIREMENTS.md#registration-and-collection-classification), [traceability](../phase-2/V2_REQUIREMENTS_TRACEABILITY.md) and the [5C.1 handoff](./V2_PHASE_5C_1_DESIGN_HANDOFF.md). Nothing here creates a grant or authorizes Phase 5C.2.

## Registration evidence and open field decisions

The accessible session history contains the CI-policy follow-up, not the earlier complete 5C.1 prompt or its original six field lists. No standalone signed field matrix was found in tracked documentation. The six categories below follow the master specification roles/onboarding boundaries; the exact earlier labels and any additional owner-approved fields are unverified. No current schema default, legacy UI input or placeholder counts as an approval. Previously approved patient minimal fields and privacy rules remain unchanged.

| Category | Confirmed in the master or this correction | Original details not available for verification |
| --- | --- | --- |
| Super Admin | Private login ID, strong password, mandatory TOTP, business email for contact; controlled named provisioning. | Any supplemental operator registration fields, input formats or requiredness beyond this baseline. |
| Hospital | Branch-level official identity/address, ownership/organization, contacts, authorized representative and applicable licence verification; optional media/coordinates. | Exact per-facility registration identifiers, supporting document list and formats, and field-by-field draft versus activation requirements beyond the master. |
| Hospital Administrator | Verified shared staff identity, mandatory branch employee ID, independently authorized role. Initial and additional appointments require platform approval. | Any Administrator-specific personal/employment fields or identity/approval proof schema beyond the shared staff baseline. |
| Doctor | Verified professional registration/qualifications and branch assignment. Experience and consultation languages are mandatory for public profile publication. | Experience representation/ranges, language vocabulary and validation, and requiredness of remaining profile fields beyond the master. |
| Receptionist | Verified staff identity, mandatory branch employee ID and approved role; cash collection is a separate grant. | Any Receptionist-specific fields beyond the shared staff baseline and exact onboarding evidence/approval mechanics. |
| Patient and family | Phone-first: mobile, name, age, gender response including Prefer not to say, applicable privacy notices/acknowledgements; optional collection as in master. | Additional field-level corrections beyond the master; if separately approved, exact family/guardian intake fields and validation rules. |

Employee ID formats, normalization, and reuse policy are not asserted as approved. Keep credential values, identity evidence and recovery records out of public listings, logs and profile APIs. Do not make new optional fields mandatory by inference.

## Proposed relationship diagram

Existing entities are marked with EXISTING. Names are logical, not migration commitments. The historical bridge records verified lineage; it is not a live permission source. Existing patient, platform and device identities are not staff memberships.

```mermaid
erDiagram
    AUTH_USER_EXISTING ||--o| STAFF_IDENTITY : binds
    STAFF_ACCOUNT_EXISTING o|--o| STAFF_IDENTITY : anchors_credential_during_transition
    STAFF_IDENTITY ||--o{ HOSPITAL_MEMBERSHIP : holds
    HOSPITAL_EXISTING ||--o{ HOSPITAL_MEMBERSHIP : scopes
    HOSPITAL_MEMBERSHIP ||--o{ STAFF_ROLE_GRANT : authorizes_individually
    HOSPITAL_EXISTING ||--o{ DOCTOR_ASSIGNMENT_EXISTING : scopes
    DOCTOR_ASSIGNMENT_EXISTING o|--o{ STAFF_ROLE_GRANT : doctor_only
    STAFF_ACCOUNT_EXISTING ||--o| LEGACY_STAFF_LINK : preserved_as
    STAFF_ROLE_GRANT ||--o{ LEGACY_STAFF_LINK : reconciles_to
    AUDIT_LOG_EXISTING o|--o{ STAFF_ROLE_GRANT : records_approval
    AUDIT_LOG_EXISTING ||--o{ LEGACY_STAFF_LINK : records_verification
```

## Proposed database field dictionary

Internal identifiers are opaque UUIDs. Required refers to the proposed persisted model, not a new registration field. Keep access and approval data private; use existing protected audit and approval mechanisms where they satisfy the future 5D contract. Avoid storing a second PIN, password or TOTP secret in membership/role records.

| Entity | Proposed field and type | Key, nullability and purpose |
| --- | --- | --- |
| Staff identity | `id` UUID | PK; stable identity/account reference separate from employment. |
| Staff identity | `auth_user_id` UUID | Required unique FK to existing `auth.users(id)` for a canonical identity. Unresolved source rows stay outside the active identity path; identity existence is not a role grant. |
| Staff identity | `credential_anchor_staff_id` UUID | Transitional unique FK to `staff_accounts(id)`; required for any legacy credential being bridged, nullable after an independently verified alternative is in place. One credential authority, never one per membership; exact anchor lifecycle remains D01. |
| Staff identity | `disabled_at`, `created_at` timestamptz | Disabled nullable; creation required. Account disable or credential revocation affects all memberships; never delete the audit chain. |
| Hospital membership | `id`, `staff_identity_id`, `hospital_id` UUID | PK and required FKs to identity and existing `hospitals(id)`. Unique `(staff_identity_id, hospital_id)`; candidate key `(id, hospital_id)` for same-branch composite references. |
| Hospital membership | `employee_id` text | Required, nonblank, unique by `(hospital_id, employee_id)` under the approved normalization policy; recommend retaining uniqueness after deactivation until reuse rules are explicitly approved. Do not backfill fabricated values. |
| Hospital membership | `approved_at`, `disabled_at`, `created_at` timestamptz | Creation required; approval and disable nullable. Only approved, enabled membership and active identity/hospital can confer an operational scope, subject to the role grant. Preactivation configuration remains separate. |
| Staff role grant | `id`, `membership_id`, `hospital_id` UUID | PK and required composite FK `(membership_id, hospital_id)` to the matching membership. Unique `(membership_id, role)` for current grant; preserve history in audit rather than rely on deletes. |
| Staff role grant | `role` enum, `doctor_id` UUID | Hospital roles only. Doctor requires `doctor_id`; Administrator and Receptionist must leave it null. Composite FK `(doctor_id, hospital_id)` matches a branch-local `doctors` record; parent requires a matching candidate key. Enforce at most one active authorized holder per existing doctor assignment, with audit history. |
| Staff role grant | `approved_at`, `revoked_at`, `created_at` timestamptz; `approval_audit_id` UUID | Creation required; approval time and FK to existing `audit_logs(id)` required before activation; revocation nullable. Pending or revoked is non-authorizing. Validate approval evidence and authority in the grant transaction, including independent platform approval for Administrator appointments. |
| Legacy staff link | `legacy_staff_id`, `role_grant_id` UUID | Legacy PK/FK to `staff_accounts(id)`; required FK to the verified role grant. Multiple proven source rows may map to one grant only after review; preserve source rows and original Auth/actor metadata. |
| Legacy staff link | `verified_at` timestamptz, `verification_audit_id` UUID | Required trusted verification timestamp and FK to existing `audit_logs(id)` for protected evidence; verify same branch, role and doctor assignment on writes, reject mismatches. Unresolved inputs generate reconciliation findings, not links. |

FKs should prevent cascading deletion of verified lineage. Validate non-null and uniqueness before enabling permissions; use explicit revocation rather than deleting records. Validate relationship consistency through constraints where possible and transactional authorization where lifecycle state or approval authority is involved. Scope reads by actor and branch via effective grants and RLS; never expose raw credentials or allow browser writes to the bridge. Index FK lookup paths and grant lookups per reviewed query workload. Existing broad policy shapes do not become approved permissions by inheritance.

A future context must bind the exact verified native session and subject to **one** approved membership/grant pair, with original absolute expiry and recent-auth timestamps plus a stale-context invalidation signal. Table shape, token replacement or versioning, and channel behavior remain open. Do not extend expiry on role switch or allow one hospital to reset a shared staff credential; independent platform-controlled recovery belongs in 5D.

## Compatibility, mapping and acceptance

1. **Read-only inventory first.** Account for every legacy row and its branch/role, nullable native subject, active/deactivated status, doctor assignment, current session and approval evidence. Record aggregate categories; no secrets or patient data in mapping output. The current staff Auth subject is unique where assigned; separate subjects do not prove separate persons or justify automatically merging them.
2. **Seed one-to-one where verified.** Use the exact verified provider subject and legacy record linkage; map an eligible row to one identity, branch membership and matching role grant only after required branch employee ID and role authority are validated. Preserve the historical IDs, active credential anchor and existing expiry. Do not create additional roles from an affiliation or doctor profile.
3. **Hold unresolved cases.** Missing employee IDs, absent subjects, duplicate IDs within a branch, conflicting role/doctor data, deactivated/orphaned and purported duplicate staff records remain retained for review. Do not auto-enable or merge based on email, phone or name. For a confirmed cross-hospital identity, use independently verified platform-approved reconciliation; preserve noncanonical subject history, fence old credentials/sessions as approved and never make them interchangeable. Keep the existing supported path unchanged until an authorized cutover can guarantee no grievance or privilege drift.
4. **Stage and reconcile.** Later migration must be additive, idempotent and reviewed: introduce relationships, verify orphan/duplicate counts, prove non-null/uniqueness/composite constraints, compare scope before enabling new readers and check generated-type parity. Cohorts or mixed releases must not authorize via a legacy fallback after a new grant is revoked. Historical appointments, audit/staff/doctor IDs and patient/operator behavior are invariants. Validate that an existing `experience_years` default is not treated as a supplied public-registration value.
5. **Prove cutoff and recovery safely.** In fresh and populated synthetic fixtures, compare original versus mapped identity/tenant/role and positive/negative signed access. Exercise collision and mixed-use branches, one doctor with three separate roles, added Administrator with and without platform approval, old-context denial without expiry extension, hospital-local recovery denied for shared accounts, partial backfill and retry, and audit/reference retention. Demonstrate rollback before cutover; after revocation, never roll back to a reader that restores old rights. Independently run the existing 5A/5B authentication, exact binding, signed Data API, patient TOTP, secret and CI gates before accepting implementation.

This design checkpoint does not perform the migration, runtime regression, recovery operation, or hosted verification.
