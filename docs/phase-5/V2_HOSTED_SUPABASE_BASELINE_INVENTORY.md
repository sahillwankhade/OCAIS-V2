# Hosted Supabase baseline inventory — Phase 5E.1

**Read-only observation on 11 December 2026 (IST).** The exact project, historical baseline and access limits are recorded in the [preflight report](./PHASE_5E_1_HOSTED_PREFLIGHT_REPORT.md). This is a stage-12 metadata snapshot, not evidence of a deployed Phase 5 application or backup.

| Identity | Verified value |
| --- | --- |
| Authorized project | `ocais-v2-dev` (`oontjgfpbxsovktrrplg`); matches the sole owner-approved development reference and [Phase 4 record](../phase-4/V2_DATABASE_MIGRATION_AND_OPERATIONS.md). The classification reflects the authorized nonproduction boundary, not a scan of database records. |
| Organization and plan | OCAIS, Free. Only this project's own organization metadata was requested. |
| Region and availability | Mumbai, India (`ap-south-1`); `ACTIVE_HEALTHY`. |
| Database | PostgreSQL 17.12; managed image `17.12.0.002`, GA channel. |
| SQL boundary | CLI 3.5.0 with explicit project and documented [read-only query route](https://supabase.com/docs/reference/api/v1-read-only-query). A probe confirmed `supabase_read_only_user`, `transaction_read_only=on`, provider statement timeout of two minutes, and a shorter client wait. Only named catalog fields and migration-ledger counts/digests were selected. |
| Applied stage | 12 contiguous migration versions through `20261209061051`; the other 16 accepted files are absent from the ledger. See the [exact comparison](./V2_HOSTED_LOCAL_MIGRATION_COMPARISON.md). |

## Application relations

All 20 application tables are in `public`, owned by `postgres`, with RLS enabled and not forced. No current application relation is in the Realtime publication. Counts below are PostgreSQL catalogs, never row counts. Constraint columns mean primary key / foreign key / unique constraint / check; independent unique indexes are in the index column.

| Table | RLS | PK/FK/UQ/check | Indexes | Policies | Triggers |
| --- | --- | ---: | ---: | ---: | ---: |
| `public.app_sessions` | yes | 1/1/0/1 | 3 | 2 | 0 |
| `public.appointments` | yes | 1/4/0/2 | 9 | 5 | 1 |
| `public.audit_logs` | yes | 1/1/0/0 | 5 | 3 | 0 |
| `public.auth_attempts` | yes | 1/0/0/0 | 2 | 0 | 0 |
| `public.clinic_holidays` | yes | 1/1/0/0 | 3 | 3 | 0 |
| `public.digital_forms` | yes | 1/1/0/0 | 2 | 2 | 1 |
| `public.doctor_schedules` | yes | 1/1/0/1 | 3 | 3 | 1 |
| `public.doctors` | yes | 1/1/0/1 | 4 | 4 | 1 |
| `public.family_members` | yes | 1/1/0/0 | 2 | 2 | 1 |
| `public.hospital_devices` | yes | 1/2/0/0 | 3 | 1 | 1 |
| `public.hospitals` | yes | 1/0/0/0 | 3 | 3 | 1 |
| `public.notification_deliveries` | yes | 1/1/0/0 | 3 | 1 | 0 |
| `public.notifications` | yes | 1/2/0/0 | 4 | 2 | 1 |
| `public.patients` | yes | 1/0/3/0 | 7 | 5 | 1 |
| `public.payments` | yes | 1/2/0/3 | 5 | 2 | 1 |
| `public.prescriptions` | yes | 1/1/0/0 | 2 | 2 | 1 |
| `public.qr_nonces` | yes | 1/1/0/1 | 4 | 1 | 0 |
| `public.queue_positions` | yes | 1/1/0/0 | 3 | 2 | 0 |
| `public.staff_accounts` | yes | 1/2/0/1 | 5 | 1 | 1 |
| `public.webhook_events` | yes | 1/1/0/0 | 3 | 1 | 0 |

Totals: 57 constraints (20 primary, 24 foreign, 3 unique and 10 check); 75 indexes (20 primary, 8 other unique and 47 regular); 45 policies and 12 non-internal triggers. No invalid listed index or unvalidated listed constraint was observed. Matching object identities and the server-side structural fingerprints were compared to a fresh stage-12 fixture. The approved active-slot and token uniqueness indexes match the local predicates and key layout. No application or provider record contents were read.

## Routines and privileges

The entries below are hosted catalog observations, including trigger and RLS helper routines; presence of EXECUTE does not make a trigger routine a supported remote action. Execution columns list service role / anonymous / authenticated / PUBLIC.

| Routine signature | Owner | Fixed search path configuration | Mode | EXECUTE |
| --- | --- | --- | --- | --- |
| `ocais_private.staff_has_hospital_appointment(p_patient_id uuid)` | `postgres` | `search_path=""` | definer | no / no / yes / no |
| `public.allow_auth_attempt(p_bucket text, p_max_attempts integer, p_window_seconds integer)` | `postgres` | `search_path=""` | definer | yes / no / no / no |
| `public.claim_walk_in(p_doctor_id uuid, p_hospital_id uuid, p_full_name text, p_age integer, p_gender gender_type, p_phone text, p_notes text)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.cleanup_expired_auth_attempts()` | `postgres` | `search_path=""` | definer | yes / no / no / no |
| `public.current_user_hospital_id()` | `postgres` | `search_path=""` | invoker | yes / yes / yes / yes |
| `public.current_user_role()` | `postgres` | `search_path=""` | invoker | yes / yes / yes / yes |
| `public.current_user_staff_id()` | `postgres` | `search_path=""` | invoker | yes / yes / yes / yes |
| `public.current_user_subject_id()` | `postgres` | `search_path=""` | invoker | yes / yes / yes / yes |
| `public.deactivate_staff(p_staff_id uuid)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.generate_qr_payload(p_appointment_id uuid, p_nonce text)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.get_current_session_hospital_id()` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.get_current_session_role()` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.get_current_session_staff_id()` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.get_session_identity(p_token_hash text)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.register_hospital(p_name text, p_address text, p_city text, p_state text, p_pincode text, p_phone text, p_email text, p_admin_name text, p_admin_email text, p_departments text[])` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.transition_appointment_state(p_appointment_id uuid, p_expected_state appointment_state, p_new_state appointment_state, p_notes text)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.update_updated_at_column()` | `postgres` | `search_path=""` | invoker | yes / yes / yes / yes |
| `public.validate_qr_signing_key()` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.validate_staff_session(p_staff_id uuid)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |
| `public.verify_qr_payload(p_payload text)` | `postgres` | `search_path=""` | invoker | yes / no / no / no |

Twenty routines have fixed paths. The same 14 server-restricted routines allow `service_role` execution and deny both client roles and PUBLIC. Routine bodies and full definitions matched the same-stage local source after CRLF-to-LF normalization, checked by digests rather than by exporting hosted source. Table, column and routine ACLs were compared separately: 17 relation and five routine ACLs differ from the standalone image; the differences and residual rights are in the [Advisor preflight](./V2_HOSTED_SECURITY_ADVISOR_PREFLIGHT.md). Column layouts and column ACL fingerprints matched.

## Provider metadata and exposure

- Catalog schemas present: `auth`, `extensions`, `graphql`, `graphql_public`, `ocais_private`, `public`, `realtime`, `storage`, `supabase_migrations`, `vault`. Namespace usage is not proof of Data API exposure. No explicit `pgrst.db_schemas` setting was returned for the relevant roles/database. The actual deployed API schema allowlist, including exclusion of `ocais_private`, still needs a permitted nonsecret gateway snapshot or a separately authorized access test.
- Extensions: `pg_stat_statements` 1.11 in `extensions`; `pgcrypto` 1.3 in `extensions`; `plpgsql` 1.0 in `pg_catalog`; `supabase_vault` 0.3.2 in `vault`; `uuid-ossp` 1.1 in `extensions`. `pgcrypto` is installed where later accepted SQL expects `extensions.digest`, `extensions.gen_random_bytes` and `extensions.hmac`. No installation or change was requested.
- The `supabase_realtime` publication exists with no returned member relations in `public`, `ocais_private`, `auth` or `storage`. Publication metadata does not prove runtime NDJSON/reconnect or authorized storage access.
- Catalog roles are `anon`, `authenticated`, `authenticator`, `postgres`, `service_role`, `supabase_admin`, `supabase_auth_admin`, `supabase_read_only_user`, `supabase_storage_admin`. `anon` and `authenticated` are NOLOGIN and do not bypass RLS; `authenticator` is a login role without RLS bypass. `service_role`, `postgres` and the read-only management role report RLS bypass. The SQL transaction prevented writes; it did **not** authorize looking at records. No password-bearing catalog was queried.
- Hosted-only provider/bootstrap differences include ledger schema `supabase_migrations` and Realtime namespace usage from the managed configuration. The standalone image does not initialize all native Auth objects. The [Auth report](./V2_MANAGED_AUTH_COMPATIBILITY_PREFLIGHT.md) records hosted relation metadata without extrapolating it to supported write, trigger or session semantics.

## Backup availability and release boundary

The read-only physical backup listing for this exact target returned **zero listed physical backups** and PITR disabled. This is not evidence about independently held logical backups, and does not validate any backup. [Managed backup documentation](https://supabase.com/docs/guides/platform/backups) distinguishes database backup and object storage: SQL metadata is not the Storage object bytes. No backup was created, downloaded or restored.

[Phase 4](../phase-4/V2_DATABASE_MIGRATION_AND_OPERATIONS.md#backup-and-recovery-evidence) records owner-verified isolated restore of the initial historical backup only; the later pre-search-path backup was not separately restored. The [5D.6 synthetic drill](./V2_ISOLATED_BACKUP_RESTORE_DRILL_REPORT.md) had an unresolved native session and no reusable key; its target was verified stopped, network `none`, zero published ports. Neither record proves current hosted Auth, Storage or complete application restoration. Require tested custody, aligned database/object/native recovery, independent durable post-backup history, current authorization checks and supported stale-session reconciliation before a release. The Git ZIP is only a source archive.
