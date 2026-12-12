# Phase 5E.3A-R authentication audit RPC transport correction

**Local correction complete; hosted application not executed.** This batch corrects the application transport of nullable actor and hospital UUIDs to the existing migration-29 audit RPC. All 29 migration files remain unchanged. Hosted migration and production readiness remain **NOT READY**.

## Starting checkpoint

- Worktree: `C:\Users\Sahil\.codex\worktrees\phase-5-authentication-security\OCAIS-V2`
- Branch: `codex/phase-5-authentication-security`
- Starting HEAD: `b6d1a81ed90299e1e181e47f0fbdb5c066ce6da6`
- Starting CI: `49001298140`, six successful mandatory jobs
- Migration count: 29
- Migration 29 SHA-256: `D6F19FAE794D69E8DAFA5F83ADD02E3E6FA569BFAE0283B351F7AA8CA80343C6`

Tracked-source backup:

```text
D:\OCAIS-Backups\PHASE-5E-3A-R-b6d1a81-20261212-225202
OCAIS-V2-b6d1a81-source.zip
SHA-256 0DC2A11ECBEE6C680D99F05815FF9E0943ED654FE6B231BDCF2578BADE7B8F01
```

## Reproduced defect

Pinned client: `@supabase/supabase-js` 2.120.0 through the project dependency graph.

The application passed:

```ts
p_actor_id: record.user_id ?? undefined
p_hospital_id: record.hospital_id ?? undefined
```

`JSON.stringify` omits object properties whose value is `undefined`. PostgREST therefore received a smaller named parameter set. Migration 29 has no defaults, so it could not resolve that function signature.

| Identifier combination | Omitted `undefined` | Explicit JSON `null` |
| --- | --- | --- |
| Actor and hospital supplied | Passed | Passed |
| Actor missing, hospital supplied | `PGRST202` | Passed |
| Actor supplied, hospital missing | `PGRST202` | Passed |
| Both missing | `PGRST202` | Passed |

Representative redacted response:

```json
{
  "code": "PGRST202",
  "message": "Could not find the function public.record_authentication_audit_event(p_action, p_request_id, p_role) in the schema cache"
}
```

The application masked the provider detail as the existing generic `Authentication audit write failed`. The new real transport regression reproduced that failure before the fix.

## Correction

[service.ts](../../packages/auth/src/service.ts) now sends the nullable values directly:

```ts
p_actor_id: record.user_id
p_hospital_id: record.hospital_id
```

`authAuditRecord` already normalizes missing optional identifiers to `null`. No cast, suppression, generated-type edit or migration-30 proposal was required. The generated types remain unchanged because this database client is currently consumed through the repository's untyped `SupabaseClient` export; the compiled application and generated database package both pass strict typechecking.

No migration was added or changed. No table or column grant, RLS policy, MFA/session/recovery control or direct-table denial was altered.

## Regression coverage

[access-rpc-transport.test.ts](../../packages/database/tests/access-rpc-transport.test.ts) now:

- Uses the real pinned Supabase SDK and local PostgREST endpoint through `createAuthService.recordAudit`.
- Exercises all four actor/hospital combinations.
- Verifies exact `request_id`, action, role, nullable actor/hospital, fixed entity type and derived entity ID.
- Verifies immutable/generated audit context stays null rather than accepting arbitrary metadata or payload fields.
- Cleans up its synthetic hospital and audit records.

The mocked unit boundary now requires explicit `null` rather than `undefined`. The Database Integration Tests CI command explicitly includes the new transport file.

## Verification

| Gate | Result |
| --- | --- |
| Focused mocked RPC boundary | 4/4 passed |
| Focused application-to-PostgREST transport | 1/1 passed |
| Existing unit/contract suite | 56/56 passed |
| Database, ACL and transport files | 68/68 passed |
| Migration files | 29 unchanged |
| Generated-type parity | Passed; generated file unchanged |
| Uncached portal builds | 5/5 passed |
| Uncached package typechecks | 14/14 passed |
| Portal smoke tests | 5/5 passed |
| Lint | Passed |
| High-severity dependency audit | No known vulnerabilities |
| Supabase Security Advisor | Same five existing `app_sessions` performance warnings |

Exact-head CI supplies the fresh signed Auth, Chromium/transport, secret-scan and complete accepted-case evidence. The final delivery report records that result.

## Residual boundary

This correction changes only HTTP argument serialization. Hosted migration, managed executor/owner confirmation, backup and restoration, native provider gates, B01–B10 and production activation remain separately blocked. Phase 5 hosted/production readiness remains **NOT READY**.
