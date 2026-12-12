# Hosted Supabase Security Advisor preflight — Phase 5E.1

**Scope:** Current security findings retrieved read-only for the one confirmed development project, `ocais-v2-dev` (`oontjgfpbxsovktrrplg`). No findings were dismissed, remediated or changed. This scan is not signed Auth or an application security test.

| Severity | Count | Evidence |
| --- | ---: | --- |
| Errors | 0 | No ERROR findings in the returned Security Advisor inventory. |
| Warnings | 0 | No WARN findings in the returned inventory. |
| Information | 1 | `rls_enabled_no_policy` on `public.auth_attempts`; same object/type as accepted Phase 4 evidence. |
| New Advisor findings requiring investigation | 0 | No new advisory identifiers or objects observed. Independent ACL differences below still require migration review. |

## Existing informational finding

- **Object and risk:** [RLS Enabled No Policy](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) on `public.auth_attempts`. A client reaching a table with RLS and no policies is normally denied; adding a policy or widening table access here would undermine the approved server-only rate-limit control.
- **Independent corroboration:** The hosted catalog confirms RLS enabled, zero policies, no table or column rights for `anon` or `authenticated`, and EXECUTE on the rate RPCs confined to service-role access rather than PUBLIC or client roles. See the [Phase 4 security report](../phase-4/V2_DATABASE_SECURITY_AND_RLS_REPORT.md) and [current inventory](./V2_HOSTED_SUPABASE_BASELINE_INVENTORY.md).
- **Disposition:** Previously accepted intentional informational condition, retained rather than suppressed. The pending [key lifecycle and rate-overlap migration](../../supabase/migrations/20261210192639_authentication_key_lifecycle.sql) adds a restricted dual-generation RPC and does not add client policies or resolve this intentional finding. Recheck it, including case/IP budget isolation, only after a separately approved migration/hosted test. No corrective change identified for this advisory.

## Same-stage independent privilege findings

Direct named-grant comparison with a standalone reproduction at migration 12 found fewer explicit hosted grants, not additional grants relative to that fixture:

| Finding | Assessment | Future disposition |
| --- | --- | --- |
| 16 ordinary application tables | Hosted defaults for objects created by `postgres` in `public` omit direct SELECT/INSERT/UPDATE/DELETE for `anon`, `authenticated`, and `service_role` relative to the local image. Current hosted direct ACLs still include TRUNCATE, TRIGGER, REFERENCES, and MAINTAIN for each of the two client roles on these 16 tables. RLS does not govern every table-level privilege. This is not evidence of an available HTTP action, nor was any such action tried. | B06/B09: review least privilege of the real hosted default/object grants and callable paths before exposing ingress. The pending [resource re-authorization](../../supabase/migrations/20261210113000_resource_authorization.sql#L17) explicitly revokes many of these grants and establishes narrow projections. Re-audit all objects/defaults; do not assume full coverage or restore local broader defaults. Owners must separately approve any correction. |
| `public.app_sessions` | Hosted service role lacks the extra local direct UPDATE grant. Local tests against more permissive ACLs do not prove runtime compatibility. Current application versions and future RPC-based writes must use their approved roles. | B06: verify the intended effective grants/behavior after any approved change and do not add broad service UPDATE to compensate by default. |
| Five application routines | The hosted ACL lacks the redundant explicit role EXECUTEs present on the local image for the four `current_user_*` helpers and `update_updated_at_column()`. Effective EXECUTE checks for these roles and PUBLIC matched. All 14 restricted routines match the approved boundary. | Verify callable roles and search paths with a fresh Advisor and signed test under later authorization. Do not grant a role merely because it exists locally. |

The current default ACLs explain the pattern; this snapshot does not establish when or by whom they were configured. All 20 routine definitions, 45 policies, 12 triggers, 57 constraints and 75 indexes matched in the scoped stage-12 comparison after function line-ending normalization. There was no unexplained source-vector mismatch. Managed grant differences, unresolved gateway exposure and future native Auth use remain real preparation work even with zero warnings.

## Phase 5E.2 follow-up

The read-only recheck found the same informational condition and zero warnings/errors. The [hosted-like reproduction](./V2_HOSTED_LIKE_ACL_VERIFICATION_REPORT.md) shows M19 removes the sixteen tables' residual client rights; service-role non-DML defaults and several effective routine rights require separate review. Missing active patient lookup and audit insertion were reproduced, not inferred from Advisor. See the [least-privilege assessment](./V2_DATABASE_LEAST_PRIVILEGE_ASSESSMENT.md). No hosted grants, default privileges or policies were changed.
