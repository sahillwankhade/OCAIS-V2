# Phase 5E.3A security review

**Scope:** local migration 29, the two caller changes, generated types and regression coverage. Hosted provider behavior and production release are out of scope and remain unverified.

## Security decision

The direct `service_role` table operations were replaced with two narrowly scoped RPCs rather than restoring broad table or column grants. This keeps the runtime service principal away from direct `patients` and `audit_logs` Data API table access while repairing the two demonstrated `42501` failures.

## Control review

| Control | Evidence | Result |
| --- | --- | --- |
| Trusted ownership | Function owner equals the corresponding protected-table owner in the regression. | Pass locally; managed owner remains provider-gated. |
| Fixed search path | Both functions use `SET search_path = ''` and fully qualified objects. | Pass |
| Execution ACL | `PUBLIC`, `anon`, `authenticated`, `authenticator` and `service_role` are revoked; only `service_role` is granted. | Pass by catalog and direct execution tests. |
| Direct table separation | No table/column grant was added. Original direct read/insert remain denied under hosted-like ACLs. | Pass |
| Patient minimization | Patient RPC returns one boolean and accepts only the verified native subject. No patient identifier or clinical field crosses the boundary. | Pass |
| Fail-closed application behavior | Portal accepts exact `true`/`false`; errors, null and unexpected values return no session. | Pass |
| Audit integrity | Database RPC repeats action/role allowlists, rejects null action/role/request ID, fixes `entity_type`, and derives `entity_id`. Actor/hospital stay nullable. | Pass |
| Application validation/redaction | `authAuditRecord` remains authoritative before RPC dispatch; arbitrary metadata and sensitive fields are not forwarded. | Pass |
| Generic failure handling | Authentication audit failures remain non-secret and observable to trusted server code. | Pass |
| Existing security controls | MFA, recovery, RLS, session and direct-table denial regressions remain intact. | Pass in available local suites; full signed runtime is deferred to fresh CI. |

## Input and error review

- Null patient subjects return null through `STRICT` and do not create a session.
- Unknown or deleted patient subjects return `false`; matching live subjects return `true`.
- Audit action, role and request ID are mandatory at both application and database boundaries.
- Unknown action/role classes and malformed IDs fail without inserting an audit row.
- Actor and hospital identifiers remain optional but are typed as UUIDs when supplied.
- The audit RPC cannot accept arbitrary `entity_type`, `entity_id` or metadata.

## Residual risks

1. **Managed owner/executor:** The local test proves function ownership matches protected-table ownership. Hosted owner/default behavior and an approved executor are still not verified under B06.
2. **Provider support:** A local function/ACL pass is not a managed Supabase support contract.
3. **Broader service-role defaults:** Migration 29 intentionally addresses only the two active callers. Residual server-role defaults and non-DML object grants still require separate least-privilege review.
4. **Fresh signed runtime:** The fresh exact-head CI environment must pass DB/RLS/signed Auth, Chromium/transport and smoke checks. A dirty retained fixture is not accepted as release evidence.
5. **Hosted mutation:** None occurred. Hosted migration, restore, Auth configuration and production release remain separately unauthorized.

## Conclusion

Phase 5E.3A closes the local implementation gap without broad grants or weakened tests. It does not close B06, backup/recovery gates, native-provider limitations or production readiness. Hosted application remains **NOT READY**.

## Phase 5E.3A-R transport addendum

Independent review found that mocked and direct-SQL tests did not exercise JSON omission. The original caller converted nullable UUIDs to `undefined`; the pinned SDK serialized the RPC argument object by omitting those keys, and PostgREST rejected the reduced signature with `PGRST202` for any call missing actor or hospital.

The corrected caller sends explicit `null`. A real SDK/PostgREST regression now verifies all four nullable combinations, exact audit fields, request correlation, fixed entity semantics, null metadata/context, continued generic caller errors and synthetic cleanup. It does not use unsafe casts or change migration 29. The security boundary and all residual provider/recovery gates are otherwise unchanged.
