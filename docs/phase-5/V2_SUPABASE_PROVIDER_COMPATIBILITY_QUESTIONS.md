# Supabase provider compatibility questions — not submitted

For owner review only. Context: approved development project `ocais-v2-dev` (`oontjgfpbxsovktrrplg`), OCAIS, `ap-south-1`, Free, PostgreSQL 17.12 / managed image `17.12.0.002`, currently at migration 12. The pending SQL was applied only to a synthetic local Supabase stack. Provide versioned documentation or written confirmation, including “not supported” where applicable. Do not request secrets or real record contents.

1. **Native references:** Does managed Supabase support our application foreign keys to the primary keys of both `auth.users` and `auth.sessions`, including the session-bound application's ON DELETE CASCADE, on this project? What lifecycle, maintenance, lock, restore and upgrade guarantees apply to referenced keys, issuer/subject/SID binding and required lifecycle metadata?
2. **Native triggers:** Which exact uses of application-owned SECURITY DEFINER triggers on `auth.users` and `auth.identities` are supported? Distinguish the documented signup/profile example from our [reserved identity rules](../../supabase/migrations/20261209075634_portal_authentication_state.sql) and [continuity guards](../../supabase/migrations/20261210120700_privileged_suspension_foundation.sql). Clarify BEFORE/AFTER/constraint timing, column access, locking, upgrade behavior, provider event coverage, provider-owned table rights and failure/rollback behavior.
3. **Existing scoped cleanup:** Does the provider support the accepted chain's ordinary existing exact-session cleanup on context switch/logout/expiry and the approved unchanged-number containment flow? If direct `auth.sessions` DELETE is unsupported, identify supported replacements for those exact, already-accepted operations without weakening scope, retention, concurrency or native revocation. Do not propose a replacement Auth identity or treat App-only fencing as equivalent. This is **B06**, not a new investigation of **B01**.
4. **Refresh/cascade:** The observed native FK cascades match the local pinned image. Are their operational effects part of a supported managed contract for the intended session actions, including refresh credentials, outstanding JWTs, issuer/SID, refresh reuse windows, racing refresh and restore? Provide expected isolation and failure outcomes, not raw tokens.
5. **Execution and ownership:** What is the supported non-superuser executor and ownership/permission contract for this exact managed environment? Confirm managed Auth DDL/roles, transaction boundaries, lock ceilings, and owner/default grant behavior. Neither the management read-only role nor the runtime service key is an approved migration executor. Identify a safe documented bounded nonproduction verification method.
6. **Auth, PostgREST and messaging:** Is there a supported field-restricted read-only export of the [required Auth and Data API values](./V2_HOSTED_AUTH_AND_DATA_API_CONFIGURATION_ASSESSMENT.md) without exposing secrets or authentication material? Confirm project availability of a signed Send SMS Hook and verification/dispatch correlation requirements, without enabling it. Explain default table versus per-project exposed schemas and how to audit REST, GraphQL and protected namespaces without using patient data.
7. **Restoration:** What is the supported logical coverage for native Auth and database roles, and how can a verified isolated restore reconcile native sessions, refresh tokens and stale JWTs with current authority? Identify independent Storage object protection and safe system-managed import guidance; include verified behavior after platform upgrades. Do not prescribe a managed write/restore in this assessment.

## Phase 5E.3 refinement

The following distinctions must be answered explicitly:

- **Documented:** the CLI migration guide documents role/schema/data dumps, migration-history dumps, COPY data, custom Auth/Storage schema considerations and separate Storage object transfer. It also states that backup files do not contain the provider root key and that custom Login-role passwords are not restored.
- **Documented:** Storage metadata is in Postgres while object bytes live in provider storage; storage records are managed through the Storage API, not SQL writes.
- **Documented:** native user deletion cascades to sessions/refresh-token records, but an already-issued JWT remains valid until expiry. This is not a credential-preserving no-target-JWT revoke operation.
- **Locally verified:** a synthetic GoTrue/PostgREST stack accepts the accepted 28-migration chain and exercises exact user/session behavior, but this is not a managed-provider contract.
- **Unverified:** a field-restricted export of actual Auth settings/Data API exposure, native identity/factor export/restore, managed-schema export/restore, provider root-key transfer, and exact hosted executor/trigger/lock semantics.

Please confirm:

1. The supported primary-key FK/cascade, trigger and exact session cleanup contract for the existing objects, and whether any existing operation must be rewritten before hosted apply.
2. The supported way to export/restore managed Auth identities and factors without copying live sessions/refresh tokens as authority, including root-key and upgrade behavior.
3. The supported way to restore Storage object bytes and metadata into an isolated target while preserving ownership and policies.
4. The supported non-superuser executor/role and method to apply the exact 28-migration chain to the primary/development project, including lock/timeout/observability guidance.
5. Whether the intended RPC correction (two service-only functions replacing the direct `patients` SELECT and `audit_logs` INSERT) is compatible with managed default privileges and Data API exposure, and how to verify it without exposing private schemas.
6. A field-restricted read-only snapshot of Auth, PostgREST and project-config values, or an owner-supplied redacted dashboard snapshot, without secrets.

If an operation is unsupported or only happens to work, keep it blocked for hosted execution and propose the smallest separately authorized correction. See the [compatibility matrix](./V2_MANAGED_AUTH_DEPENDENCY_COMPATIBILITY_MATRIX.md) and [blocker register](./V2_AUTHENTICATION_SECURITY_BLOCKER_REGISTER.md). Owner approval and independent verification remain required even if the provider confirms support.
