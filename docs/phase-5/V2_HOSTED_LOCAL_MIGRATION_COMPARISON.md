# Hosted/local migration comparison — Phase 5E.1

**Observed, not assumed:** The authorized hosted development ledger has **12** applied versions and this accepted Git checkout has **28** ordered migrations; **16** are confirmed pending. The hosted versions form the exact contiguous local prefix, with matching names, no duplicates, gaps, unexpected versions, or name mismatch. There was no ledger repair. [Baseline inventory](./V2_HOSTED_SUPABASE_BASELINE_INVENTORY.md) · [pending risks](./V2_HOSTED_MIGRATION_RISK_REGISTER.md).

| Order | Version | Accepted local source / hosted matching name when applied | Hosted ledger entries | Classification |
| ---: | --- | --- | ---: | --- |
| 1 | `20261208101051` | [001_enums_and_core_tables.sql](../../supabase/migrations/20261208101051_001_enums_and_core_tables.sql) | 49 | Confirmed applied; vector matches |
| 2 | `20261208101350` | [002_remaining_tables_and_rls.sql](../../supabase/migrations/20261208101350_002_remaining_tables_and_rls.sql) | 101 | Confirmed applied; vector matches |
| 3 | `20261208102222` | [003_functions_and_triggers.sql](../../supabase/migrations/20261208102222_003_functions_and_triggers.sql) | 32 | Confirmed applied; vector matches |
| 4 | `20261208150942` | [appointment_slot_uniqueness.sql](../../supabase/migrations/20261208150942_appointment_slot_uniqueness.sql) | 2 | Confirmed applied; vector matches |
| 5 | `20261208151129` | [financial_constraints.sql](../../supabase/migrations/20261208151129_financial_constraints.sql) | 5 | Confirmed applied; vector matches |
| 6 | `20261208151319` | [qr_security_enhancements.sql](../../supabase/migrations/20261208151319_qr_security_enhancements.sql) | 12 | Confirmed applied; vector matches |
| 7 | `20261208151608` | [session_validation_enhancements.sql](../../supabase/migrations/20261208151608_session_validation_enhancements.sql) | 10 | Confirmed applied; vector matches |
| 8 | `20261208154140` | [validate_qr_setting.sql](../../supabase/migrations/20261208154140_validate_qr_setting.sql) | 3 | Confirmed applied; vector matches |
| 9 | `20261208154141` | [qr_generation_volatility.sql](../../supabase/migrations/20261208154141_qr_generation_volatility.sql) | 1 | Confirmed applied; vector matches |
| 10 | `20261208154142` | [break_patient_appointment_rls_recursion.sql](../../supabase/migrations/20261208154142_break_patient_appointment_rls_recursion.sql) | 7 | Confirmed applied; vector matches |
| 11 | `20261208205612` | [restrict_privileged_function_execution.sql](../../supabase/migrations/20261208205612_restrict_privileged_function_execution.sql) | 5 | Confirmed applied; vector matches |
| 12 | `20261209061051` | [pin_function_search_paths.sql](../../supabase/migrations/20261209061051_pin_function_search_paths.sql) | 17 | Confirmed applied; vector matches |
| 13 | `20261209071029` | [bind_authenticated_database_sessions.sql](../../supabase/migrations/20261209071029_bind_authenticated_database_sessions.sql) | — | Confirmed pending (absent) |
| 14 | `20261209075634` | [portal_authentication_state.sql](../../supabase/migrations/20261209075634_portal_authentication_state.sql) | — | Confirmed pending (absent) |
| 15 | `20261209180000` | [patient_auth_factors_and_challenges.sql](../../supabase/migrations/20261209180000_patient_auth_factors_and_challenges.sql) | — | Confirmed pending (absent) |
| 16 | `20261210032100` | [staff_identity_and_scope.sql](../../supabase/migrations/20261210032100_staff_identity_and_scope.sql) | — | Confirmed pending (absent) |
| 17 | `20261210032200` | [staff_session_switching.sql](../../supabase/migrations/20261210032200_staff_session_switching.sql) | — | Confirmed pending (absent) |
| 18 | `20261210032300` | [fence_scoped_staff_challenges.sql](../../supabase/migrations/20261210032300_fence_scoped_staff_challenges.sql) | — | Confirmed pending (absent) |
| 19 | `20261210113000` | [resource_authorization.sql](../../supabase/migrations/20261210113000_resource_authorization.sql) | — | Confirmed pending (absent) |
| 20 | `20261210113100` | [restricted_station_leases.sql](../../supabase/migrations/20261210113100_restricted_station_leases.sql) | — | Confirmed pending (absent) |
| 21 | `20261210120500` | [version_staff_session_policy.sql](../../supabase/migrations/20261210120500_version_staff_session_policy.sql) | — | Confirmed pending (absent) |
| 22 | `20261210120600` | [restrict_legacy_operator_reset.sql](../../supabase/migrations/20261210120600_restrict_legacy_operator_reset.sql) | — | Confirmed pending (absent) |
| 23 | `20261210120700` | [privileged_suspension_foundation.sql](../../supabase/migrations/20261210120700_privileged_suspension_foundation.sql) | — | Confirmed pending (absent) |
| 24 | `20261210120800` | [platform_appointments.sql](../../supabase/migrations/20261210120800_platform_appointments.sql) | — | Confirmed pending (absent) |
| 25 | `20261210120900` | [platform_offline_continuity.sql](../../supabase/migrations/20261210120900_platform_offline_continuity.sql) | — | Confirmed pending (absent) |
| 26 | `20261210173500` | [patient_recovery.sql](../../supabase/migrations/20261210173500_patient_recovery.sql) | — | Confirmed pending (absent) |
| 27 | `20261210182441` | [retire_legacy_staff_recovery.sql](../../supabase/migrations/20261210182441_retire_legacy_staff_recovery.sql) | — | Confirmed pending (absent) |
| 28 | `20261210192639` | [authentication_key_lifecycle.sql](../../supabase/migrations/20261210192639_authentication_key_lifecycle.sql) | — | Confirmed pending (absent) |

## Source correspondence

All 12 files have the same Git blobs as the accepted Phase 4 commit `d1c7b1a75886582e8520b0f6bf20c84a9ec5d786`. A restricted SQL query returned only version, name, count and a SHA-256 of the JSON-serialized **ordered stored statement vector**. Reconstructing from each exact local Git blob with CRLF line endings, SQL-aware statement boundaries, trimmed surrounding whitespace and no separating semicolons matched all 12 vectors (244 entries). In `20261208150942`, the ledger includes a second, comment-only tail; omitting it caused the initial mismatch. Its two per-entry digests and the whole vector then matched. No hosted statement bodies or secrets were exported. **Original raw hosted file-byte checksums are not in the ledger**, so statement correspondence is not a raw-file provenance guarantee. The exact raw local files were separately verified in the Git source archive.

## Compare like stages

The temporary local PostgreSQL-only fixture used the same managed image version (`17.12.0.002`), PostgreSQL 17.12, Docker network `none`, zero published ports, no seed data and only the first 12 exact Git blobs. The compared stage and catalog fingerprints are separate from 5D.7's signed, populated 21→28 replay.

| Class | Finding |
| --- | --- |
| A — Expected pending changes | Stage 12 lacks later exact native bindings, provider-state/factor/challenge tables, staff context and station authorization, scoped approvals and continuity, approved recovery fences, reset retirement and key/rate overlap. These are differences from pending 13–28, **not stage-12 drift**. See the [per-file register](./V2_HOSTED_MIGRATION_RISK_REGISTER.md). |
| B — Same-stage unexplained difference | No unmatched application table/column layout, object, constraint/index, policy, trigger, or normalized routine definition in the compared set. All 20 hosted routine bodies had CRLF; normalized comparison matched. The initial migration-vector discrepancy was resolved as the trailing comment entry. No whole-service parity or assertion about row contents is made. |
| C — Managed/default structural difference | ACL comparisons showed 17 relation and five routine grant differences. Hosted omitted direct grants present in the standalone image; the two `pg_default_acl` patterns support that explanation, but their historical provenance was not established. Client residual rights and actual hosted runtime grants still need risk review. Managed Realtime schema usage, migration ledger schema and the native Auth bootstrap differ from a database-only container. See the [security review](./V2_HOSTED_SECURITY_ADVISOR_PREFLIGHT.md). |
| D — Not verifiable in this scope | Actual gateway-exposed schema allowlist; Auth settings and signed runtime; native references, triggers and cleanup as supported managed contracts; existing data preconditions, lock durations, proxy behavior, and tested current backup/recovery. No business or Auth records queried. |

**Local follow-up boundary:** A local-only attempt to advance the disposable PostgreSQL-only fixture stopped on migration 13 before adding its native binding, because the base image had no `auth.sessions`. Stage-12 state was rechecked. This is a missing service bootstrap in that standalone fixture, not a hosted failed migration. The hosted relation exists; its presence is not native runtime proof. No claim of a fresh 12→28 forward run is made. A separately authorized provider-equivalent rehearsal must use a proper Auth runtime, the actual migration executor and separately approved backup/restore gates. The temporary fixture was removed and the earlier restored target remained offline.
