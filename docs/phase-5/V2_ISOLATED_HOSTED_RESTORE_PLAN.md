# Isolated hosted restore plan — Phase 5E.3

**Status: plan only. No hosted restore was executed.** The isolated target is not an application environment, has no public or application ingress, and cannot send real SMS/WhatsApp, Email, Push, payment or other provider traffic.

## Release principle

A structurally successful restore is not release evidence. Authority from an older snapshot must never revive after a later revocation, suspension, membership change, spent approval, factor retirement, evidence tombstone or station cutoff. If an independent authoritative post-backup record is unavailable, the restored environment remains closed.

## Target isolation

Before importing anything:

- create a uniquely named, owner-approved isolated target compatible with PostgreSQL 17.12 and the approved extensions;
- block application, Data API, Auth, Storage, Realtime and provider callbacks from external ingress;
- disable outbound messaging, payment, webhook and extension jobs;
- use synthetic network restrictions and verify no hosted source connection remains open after export;
- keep credentials in protected runtime storage and never print them;
- record target identity, tool versions, migration/source commit and intentional deviations;
- ensure rollback of the isolated test means stopping/discarding that target under an explicit cleanup plan, not modifying the hosted source.

For Docker drill infrastructure, use explicit ownership labels, loopback-only host bindings where applicable, no production credentials and no shared unrelated volumes. Preserve the existing stale 5D.6 target offline.

## Restore order

1. **Preflight:** verify encrypted artifact signature/hash, manifest, source ref, stage, PostgreSQL compatibility and approved decryption custody.
2. **Target provisioning:** initialize required extensions and provider versions; record deviations.
3. **Roles:** restore/review roles before object ownership. Resolve documented `supabase_admin` and `cli_login_postgres` pitfalls without editing file contents silently. Login-role passwords are intentionally absent and must not be reconstructed from the backup.
4. **Application schema:** restore schema objects, owners, constraints, functions, fixed search paths, RLS, policies, triggers, grants and default privileges.
5. **Application data:** restore only the approved data class with bounded errors and without revealing record contents. Do not resume external extension jobs.
6. **Migration history:** restore `supabase_migrations` separately and require the captured ordered ledger.
7. **Native Auth:** use only the provider-approved method. Restore identity/factor state only if the provider confirms semantics and key availability. Treat restored sessions/refresh tokens/flow state as invalid or mark them for native reconciliation; never make them live authority before validation.
8. **Storage:** recreate buckets through the Storage API and upload exported objects; restore database metadata only through the supported process. Verify ownership and RLS separately from object bytes.
9. **Authority reconciliation:** apply the independently authenticated post-backup security history or keep the target closed. At minimum reconcile revocation boundaries, current credential/scope/factor versions, account suspension, consumed approvals, revoked invitations, recovery holds, station revocations and evidence tombstones.
10. **Security verification:** keep ingress closed while testing exact identities, roles, tenant scopes, native session denial, stale JWTs, refresh rejection, RLS, protected live transports, station leases and disabled workflows.

The restore procedure must not use direct SQL to alter provider-managed Storage records. `session_replication_role=replica` may be used only inside the provider-supported restore step if explicitly approved; because it suppresses triggers, restored application guards must be re-enabled and reverified before any release decision.

## Stale-auth containment

A restored database can retain an old `auth.sessions` row or refresh-token state. The following are separate:

- database schema/data restoration;
- managed Auth identity restoration;
- session/refresh reconciliation;
- storage object restoration;
- application authorization validation.

No row deletion, synthetic JWT, replacement identity, application-only deny list or direct native table write is authorized as a revocation substitute. B01 remains open. A provider-supported exact-subject reconciliation operation must be proven with no dependence on an unavailable target JWT, or the restored target remains closed.

## Integrity and ownership checks

Record and compare at minimum:

- source/target project identity, backup ID/hash, restore time and artifact manifest;
- PostgreSQL/server/extension versions and ordered migration ledger;
- app table/column/constraint/index/function/trigger/policy/publication counts and definitions;
- object ownership, table/column/function privileges and effective role execution;
- required RLS enabled/forced state and private-schema exposure;
- hospital/staff/patient/family/appointment link samples and non-content aggregate counts;
- native Auth identity counts, primary-key mappings, factor status and absence of unintended replacement identities;
- Storage bucket/object inventories, metadata and byte hashes;
- current credential, scope, factor, approval, invitation, hold, station and evidence epochs;
- generated public types at the tested restore stage;
- audit continuity and redacted logs.

The comparison must not print patient data, credentials, tokens, authenticator seeds, private evidence URLs or provider error bodies.

## Fail-closed release conditions

Keep the target closed if any of these occurs:

- artifact signature/hash/manifest/decryption verification fails;
- source/target identity, stage or ledger is ambiguous;
- a provider-managed schema, role or root-key assumption is unsupported;
- native stale session/refresh denial cannot be proven;
- an independent post-backup security journal is absent, incomplete or unauthenticated;
- later authority versions or tombstones cannot be reconciled;
- any app/Auth/Storage relationship or tenant/role/factor/station boundary differs materially;
- background extension, job or callback could cause external side effects;
- security tests fail, are skipped without approved disposition, or rely only on app-side fencing;
- owner-independent reviewer has not accepted the evidence.

Release also requires a current approved backup artifact, no outstanding P0 security defect, all disabled recovery workflows still denied, B03/B04 closure evidence and the B05 operational approvals. Phase 5E.3 cannot release the target.

## Evidence to retain

Store a redacted restore report and immutable manifest references, not raw records or keys. Retain tool versions, commands with secrets removed, time windows, hashes, row-count aggregates, object IDs, role/grant summaries, test IDs, failure logs sanitized at source, reviewer conclusion and cleanup state. A target that remains isolated must be stopped/powered off and access-controlled, with the exact physical/network state recorded.
