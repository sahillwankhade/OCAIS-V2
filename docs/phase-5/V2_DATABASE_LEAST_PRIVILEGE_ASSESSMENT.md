# Database least-privilege assessment — Phase 5E.2

**Corrective change required.** This is the stage-28 target boundary and observed ACL profile, not an authorization to modify any grant. Comparing literal grant text is not enough: check namespace USAGE, owner/membership inheritance, table and column rights, EXECUTE, RLS, configured exposure and actual signed runtime independently.

**Stage-29 follow-up:** the [Phase 5E.3B assessment](./PHASE_5E_3B_LEAST_PRIVILEGE_REPORT.md) preserves this historical matrix and adds the exact current residual-table/default/legacy-routine correction proposal. No grant was changed by that assessment.

## Roles and intended boundary

| Role | Observed and required boundary |
| --- | --- |
| PUBLIC | No app table or column grants. Five public legacy routines still grant EXECUTE: the four `current_user_*` helpers and trigger-only `update_updated_at_column()`. Review actual callers before narrowing the defaults; no claim that these are an exposed exploit. |
| `anon` | No stage-28 table-level privileges. Scoped directory columns only; no patient, staff, evidence, payment, station credential or rate bucket state. RLS must still apply. |
| `authenticated` | No stage-28 table-level privileges. Only named patient/family/appointment/payment projections and authority-checked hospital hours, four explicit signed public RPCs and five private RLS predicates; exact SID with application assurance and tenant/assignment checks still required. No private Data API exposure is intended. |
| `service_role` | Non-login BYPASSRLS, server-only. Direct privileges constrained to justified active callers and fixed RPCs; the observed C ACL is not a target blanket permission set. Two active calls are missing, and non-DML/default grants are overbroad for current application callers. Do not expose service credentials or rely on RLS to restrain this role. |
| `authenticator` | Login NOINHERIT, no RLS bypass; can SET ROLE to `anon`, `authenticated`, and `service_role` via observed memberships with SET true, INHERIT false, ADMIN false. Bare role has no application table rights. PUBLIC EXECUTE is still inherited as PUBLIC, not a direct application actor grant. |
| Intended executor / app owners | Actual local `postgres`, non-superuser, login, BYPASSRLS, CREATEDB/CREATEROLE, app relation/routine owner; `public` schema owner is `pg_database_owner`, `ocais_private` is owned by `postgres`. Hosted catalog showed same flags for `postgres`. Inheriting memberships include `anon`, `authenticated`, `authenticator`, `service_role`, `pg_read_all_data`, `pg_monitor`, `pg_signal_backend`. This is not approval for the managed executor or for application use of owner credentials. Read-only management role is separate. |
| Native Auth / Storage | `supabase_auth_admin` owns the observed `auth.users`, `identities`, `sessions`, `refresh_tokens`, `mfa_factors`; `supabase_storage_admin` owns inspected buckets/objects. These roles were non-superuser/login/NOINHERIT, provider-specific?not application service principals. Hosted `postgres` had effective app-inspected native table rights; catalog visibility/inheritance does not certify supported writes. Storage can SET ROLE to `authenticator`; app-side signed Storage policies/API configuration are not verified. |

## Sensitive object families, expected access and active callers

| Family | Required access and constraints |
| --- | --- |
| Sessions, nonce leases, rate/key state | [M13?17 session/provider state](../../supabase/migrations/20261209075634_portal_authentication_state.sql), [M20 stations](../../supabase/migrations/20261210113100_restricted_station_leases.sql), [M28 key lifecycle](../../supabase/migrations/20261210192639_authentication_key_lifecycle.sql). Provider envelope SELECT/INSERT/UPDATE via [portal-session store](../../packages/auth/src/portal-session.ts) and guarded rewrap RPC; app-session SID SELECT only for the live direct path, owner-written mutations via fixed scoped RPCs. Station lease and expiry proof remain private, service readers/scanners and signed issuance use established role-specific RPCs. |
| Patients, family, appointments and finance | [M19](../../supabase/migrations/20261210113000_resource_authorization.sql) narrows raw fields; explicit ownership and verified role/hospital/assignment RLS. Raw notes, payment secrets, prescriptions, finance details, webhook state and unrelated records are not client projections. [Patient onboarding](../../packages/auth/src/patient-portal.ts#L46) direct lookup needs exactly the subject-filtered match (id, user_id, deleted_at), not blanket clinical access. |
| Staff, memberships and operator assurance | [M16 staff identities](../../supabase/migrations/20261210032100_staff_identity_and_scope.sql), [M23 suspension](../../supabase/migrations/20261210120700_privileged_suspension_foundation.sql) and [M27 retirement](../../supabase/migrations/20261210182441_retire_legacy_staff_recovery.sql). Needed service credential SELECT and exact narrow challenge INSERT; other lifecycle writes guarded through fixed functions and triggers. Client never has raw credentials, invitations, provider state or scope tables. Preserve version/assignment and first-enrollment fences. |
| Cases, evidence, audit and continuity | [M23?26](../../supabase/migrations/20261210173500_patient_recovery.sql) private cases/evidence and quorum logic, owner-written transition/audit data with narrow scoped RPCs, no service raw table identity. The current [auth audit helper](../../packages/auth/src/service.ts#L237) does make a direct INSERT into public audit, distinct from the private recovery ledger. |
| Directory and operations | [M19 select/update columns and projections](../../supabase/migrations/20261210113000_resource_authorization.sql) for deployed app boundaries. [Portal route](../../apps/shared/src/portal-auth.ts) uses the exact signed caller's role for operations and station management, not an all-role client. Dormant older business RPCs require separate caller/permission review; their existence is not a release or need for broad grants. |

The three private owner-only tables `staff_context_families`, `staff_session_contexts`, `staff_logout_aliases` are intentionally unexposed with no app role relation/column grants; do not equate their no-RLS flag with an exposed table. Other application tables have RLS. The remaining non-RLS object is a private sequence, not a normal table. No app relation is published. Retain SECURITY DEFINER only where owner privilege is necessary and a fixed, validated `search_path` and exact scope are enforced.

## Effective routines

All 134 app routines were compared at final stage (owners, effective grants, scoped definitions, path). C has **69** public service-only EXECUTEs, **4** signed-authenticated-only public entry points (`manage_station_lease`, `mint_station_identifier`, `read_appointment_operations`, `read_hospital_operations`), **5** legacy public routines as above, **51** owner-only private routines and **5** private authenticated predicates (`is_patient_owner`, `is_scoped_staff_bearer`, `owns_booking_payment`, `staff_has_hospital_appointment`, `valid_booking_relationship`). Client evaluation of those private predicates is necessary for existing RLS; there should be no direct Data API route. Ordinary profile had redundant named EXECUTEs on the five legacy functions and default-derived service EXECUTE for the two read projections; do not restore either. Core schema/function USAGE for auth claims is not permission to access native raw tables.

## Missing and excessive rights: bounded corrective proposals

1. **Patient lookup and audits:** Confirmed **42501** under C for the exact current onboarding lookup and auth event insert. Prefer a narrowly scoped existing-trust-boundary lookup verifying native subject/proof and returning only id, or review column-only SELECT on the three necessary columns with the explicit BYPASSRLS tradeoff. Prefer a fixed auth-audit insert path restricting event, actor fields and redaction; consider only required INSERT columns if fixed RPC is not viable, with no service rewrite/read of protected audit. Validate fails closed and exact same authorized scope. No blanket grants.
2. **Default and residual privileges:** Stage 28 removes observed residual client table rights on all 16 via M19. C retains the four non-DML rights for service on **21** tables and three (not TRUNCATE) on **5** more. No corresponding active application caller was found. Scope a follow-up to remove those object grants and prevent new inheritance from app-owner defaults, preserving required owner/provider operations. Review rather than mirror `supabase_admin` defaults. Scope service direct DML presently protected by triggers only after proving caller, constraints, rollback and legacy RPC dependencies.
3. **No missing `app_sessions` direct UPDATE:** Service SELECT for SID succeeded; current update, idle/refresh and revoke writers go through authorized routines. Stage-12 legacy invoker DML in obsolete paths is not reason to reintroduce a broad grant. C final has service SELECT/INSERT/DELETE there; narrower review is separate. C also lacks the ordinary default-derived DELETE on provider-state row; live direct caller uses SELECT/INSERT/UPDATE and owner/FK handles cleanup. Do not add DELETE just to match the local ACL.
4. **Routine defaults and schema exposure:** PostgreSQL PUBLIC function default isn't cancelled merely by removing explicit schema-level service grants. Review the five currently broad EXECUTEs, explicitly specify function rights in future migrations, keep `ocais_private` off REST/GraphQL, and confirm effective signed denial using approved nonproduction runtime. No catalog grant alone proves a remotely reachable operation.

Changes here are recommendations only. See [actual C behavior](./V2_HOSTED_LIKE_ACL_VERIFICATION_REPORT.md), [gateway limits](./V2_HOSTED_AUTH_AND_DATA_API_CONFIGURATION_ASSESSMENT.md), and [B06/B09](./V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md).

## Stage-28 application object inventory (C)

This inventory records effective routine-adjacent PostgreSQL privileges, not configured API exposure. Lists exclude the inherent owner rights above; a dash means no privilege in that shown category. Column ACLs are separate from table-level rights. ?Other service? is TRUNCATE/REFERENCES/TRIGGER/MAINTAIN, none of which was found necessary for current application callers.

| Object | Owner / RLS | Client column rights | Service table or column data rights | Other service rights |
| --- | --- | --- | --- | --- |
| ocais_private.administrator_guard | postgres / on | — | — | — |
| ocais_private.patient_recovery_audit | postgres / on | — | — | — |
| ocais_private.patient_recovery_audit_id_seq | postgres / sequence | — | — | — |
| ocais_private.patient_recovery_cases | postgres / on | — | — | — |
| ocais_private.patient_recovery_people | postgres / on | — | — | — |
| ocais_private.patient_session_factors | postgres / on | — | — | — |
| ocais_private.platform_appointments | postgres / on | — | — | — |
| ocais_private.platform_custodians | postgres / on | — | — | — |
| ocais_private.platform_environment | postgres / on | — | — | — |
| ocais_private.platform_nominees | postgres / on | — | — | — |
| ocais_private.privileged_delegations | postgres / on | — | — | — |
| ocais_private.privileged_suspensions | postgres / on | — | — | — |
| ocais_private.staff_context_families | postgres / owner only | — | — | — |
| ocais_private.staff_logout_aliases | postgres / owner only | — | — | — |
| ocais_private.staff_session_contexts | postgres / owner only | — | — | — |
| ocais_private.station_leases | postgres / on | — | — | — |
| ocais_private.verified_operators | postgres / on | — | — | — |
| public.app_sessions | postgres / on | — | SELECT, INSERT, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.appointments | postgres / on | authenticated: SELECT (amount_paid, doctor_id, family_member_id, hospital_id, id, payment_status, slot_date, slot_end_time, slot_start_time, state, token_number) | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.audit_logs | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.auth_attempts | postgres / on | — | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.auth_challenges | postgres / on | — | SELECT, DELETE, INSERT (account_id, account_version, portal, purpose, token_hash) | REFERENCES, TRIGGER, MAINTAIN |
| public.auth_factors | postgres / on | — | SELECT, INSERT, UPDATE, DELETE | REFERENCES, TRIGGER, MAINTAIN |
| public.auth_operator_invitations | postgres / on | — | SELECT, DELETE | REFERENCES, TRIGGER, MAINTAIN |
| public.auth_patient_pending | postgres / on | — | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.auth_provider_state | postgres / on | — | SELECT, INSERT, UPDATE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.clinic_holidays | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.digital_forms | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.doctor_schedules | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.doctors | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.family_members | postgres / on | authenticated: SELECT (age, full_name, gender, id, relationship) | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.hospital_devices | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.hospitals | postgres / on | anon: SELECT (city, deleted_at, id, name), authenticated: SELECT (city, deleted_at, id, name), UPDATE (closing_time, opening_time) | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.notification_deliveries | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.notifications | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.patients | postgres / on | authenticated: SELECT (address, age, blood_group, communication_prefs, email, emergency_contact, full_name, gender, id, phone, privacy_accepted_at, privacy_notice_version) | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.payments | postgres / on | authenticated: SELECT (amount, appointment_id, created_at, id, method, status) | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.platform_operators | postgres / on | — | SELECT | REFERENCES, TRIGGER, MAINTAIN |
| public.prescriptions | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.qr_nonces | postgres / on | — | SELECT, INSERT, UPDATE, DELETE | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.queue_positions | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
| public.staff_accounts | postgres / on | — | SELECT, INSERT, UPDATE, DELETE | REFERENCES, TRIGGER, MAINTAIN |
| public.staff_identities | postgres / on | — | SELECT, INSERT, UPDATE | — |
| public.staff_memberships | postgres / on | — | SELECT, INSERT, UPDATE | — |
| public.staff_role_grants | postgres / on | — | SELECT, INSERT, UPDATE | — |
| public.webhook_events | postgres / on | — | — | TRUNCATE, REFERENCES, TRIGGER, MAINTAIN |
