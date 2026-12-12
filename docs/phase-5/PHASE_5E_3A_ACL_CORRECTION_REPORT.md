# Phase 5E.3A least-privilege access correction

**Local implementation complete; hosted application not executed.** Phase 5E.3A adds migration 29 and replaces two direct service-role table operations with fixed, service-only RPCs. The hosted development project remains at its verified migration-12 baseline. Hosted migration, backup, restoration, production readiness and Phase 6 remain separately blocked and unauthorized.

**Post-completion transport correction:** Phase 5E.3A-R subsequently corrected nullable audit identifier serialization from omitted `undefined` properties to explicit JSON `null`. Migration 29 and all prior local ACL evidence remain unchanged. See the [transport correction report](./PHASE_5E_3A_R_TRANSPORT_CORRECTION_REPORT.md).

## Starting checkpoint

- Repository: `sahillwankhade/OCAIS-V2`
- Worktree: `C:\Users\Sahil\.codex\worktrees\phase-5-authentication-security\OCAIS-V2`
- Branch: `codex/phase-5-authentication-security`
- Starting commit: `ee2f816f75ad5038709db337b6c1cdb315f4fa19`
- Draft PR: [#3](https://github.com/sahillwankhade/OCAIS-V2/pull/3)
- Starting migrations: 28
- Starting untracked regressions: two files, preserved separately before implementation

Source backup:

```text
D:\OCAIS-Backups\PHASE-5E-3A-ee2f816-20261212-220114
```

The Git archive and separate untracked-test copies have recorded SHA-256 hashes in that directory.

## RED evidence

The existing unit regression used a 43-character opaque token and showed the current direct-table implementation failing all four cases. The initial database regression also failed because neither proposed RPC existed.

Before implementation, rollback-only execution in the isolated hosted-like database produced the intended PostgreSQL failures:

```text
42501: permission denied for table patients
42501: permission denied for table audit_logs
```

The database regression was reviewed rather than recreated. Its owner assertion now verifies that each function is owned by the owner of its protected table instead of assuming every managed environment names that owner `postgres`. Slow fixture cases have bounded explicit timeouts.

## Implemented correction

Migration 29:

[20261212163458_restrict_authentication_data_access_rpcs.sql](../../supabase/migrations/20261212163458_restrict_authentication_data_access_rpcs.sql)

- Size: 1,817 bytes
- SHA-256: `D6F19FAE794D69E8DAFA5F83ADD02E3E6FA569BFAE0283B351F7AA8CA80343C6`
- Migrations 1–28 remain unchanged.

Functions:

| Function | Behavior | Security boundary |
| --- | --- | --- |
| `public.patient_profile_exists_for_subject(uuid)` | Returns only whether one non-deleted patient exists for the supplied subject. | `STRICT`, `STABLE`, `SECURITY DEFINER`, empty fixed `search_path`; no patient ID or record fields returned. |
| `public.record_authentication_audit_event(text,text,uuid,uuid,uuid)` | Validates the existing action/role vocabulary, requires action, role and request ID, fixes `entity_type`, derives `entity_id`, and inserts only the approved fields. | `VOLATILE`, `SECURITY DEFINER`, empty fixed `search_path`; nullable actor/hospital remain supported; invalid values raise SQLSTATE `22023`. |

Both functions revoke execution from `PUBLIC`, `anon`, `authenticated`, `authenticator` and `service_role`, then grant only `service_role`. No table or column grants, RLS changes, metadata fields or public client routes were added.

Application integration:

- [patient-portal.ts](../../packages/auth/src/patient-portal.ts) uses the verified native subject and treats only exact `true` as existing, only exact `false` as missing, and every error/null/unexpected result as fail-closed.
- [service.ts](../../packages/auth/src/service.ts) retains `authAuditRecord` validation/redaction and maps only its normalized fields to the audit RPC.
- Generated public types now include both functions without casts or suppressed type errors.
- The Database Integration Tests job explicitly runs the new regression file.

## Verification

| Check | Result |
| --- | --- |
| Focused unit regression | **4/4 passed** |
| Full unit and contract suite | **56/56 passed** |
| Fresh local migration chain 1→29 | **Passed** |
| Access RPC database regression on fresh local stack | **4/4 passed** |
| Access RPC database regression on populated hosted-like stage-28 fixture advanced to 29 | **4/4 passed** |
| Existing database/RLS tests plus access regression | **67/67 passed** |
| Existing migrated surface carried by the prior populated 12→28 rehearsal, followed by a fresh populated 28→29 extension | **Preserved; no migration-29 data rewrite** |
| Unauthorized `anon`, `authenticated`, `authenticator` execution | **Denied by genuine `42501` tests** |
| Original direct `patients` SELECT and `audit_logs` INSERT | **Still denied under hosted-like ACLs** |
| Lint | **Passed** |
| Package typechecks | **14/14 uncached passed** |
| Five portal production builds | **5/5 uncached passed** |
| Portal smoke tests | **5/5 passed** |
| High-severity dependency audit | **No known vulnerabilities** |
| Supabase Security Advisor | Existing five `app_sessions` multiple-permissive-policy performance warnings; no new function-security finding |

The Windows local runner cannot satisfy the signed Auth fixture guard for a fresh arbitrary stack. Its attempted run against a retained synthetic fixture reached 11 passing tests but hit residual synthetic phone collisions and an expired fixture policy. No assertion was changed or skipped. The fresh Linux CI migration/runtime environment is the authoritative signed Auth, Chromium/transport and exact-head result.

## Residual gates

- No hosted migration 29 was applied.
- No hosted backup, restore, Auth setting, permission, message, deployment or product workflow was changed.
- Managed ownership/defaults, executor support and the remaining native Auth provider contract are still unverified.
- B01–B10 remain open as applicable.
- Phase 5D remains partial; Phase 5 hosted/production readiness remains **NOT READY**.
- Migration 29 does not resolve the separate broader service-role default/object ACL review.

The next hosted action requires the existing provider, backup/restore, executor, owner and independent-review gates. It is not implied by local tests or a pull-request CI pass.
