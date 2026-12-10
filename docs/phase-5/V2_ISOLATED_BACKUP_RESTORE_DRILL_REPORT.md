# Phase 5D.6 isolated encrypted PostgreSQL restore drill

**Source:** `ocais-phase5d6-5be311c`, separately named loopback Docker Supabase fixture with PostgreSQL 17.12 and GoTrue v2.199.0. Before backup, verified source identity, 28 migrations, seven synthetic appointment relationships and representative operator, signed session, TOTP, station, approval, invitation and patient workflow state.

**Destination:** `ocais-phase5d6-restore-5be311c` / `phase5d6_restore_b9d0252bf7`, separate PostgreSQL 17.12, Docker network `none`, no ports/binds or application/Auth runtime. The target was stopped after verification with volumes retained.

| Evidence | Observed |
| --- | --- |
| Encrypted synthetic archive | `D:\OCAIS-Backups\PHASE-5D-6-5be311c-20261211-005101\synthetic-postgres-verified.aesgcm` |
| Archive bytes | 935,801 encrypted; 935,773 authenticated PostgreSQL custom-format plaintext bytes in memory only |
| Archive SHA-256 | `8e890e8d3400dae8454d1db2b2b8afcaade5a0d8c32502cb1d946264e9f079a0` |
| Integrity | AES-256-GCM with purpose AAD and distinct synthetic backup/journal keys in memory. Verified persisted ciphertext checksum, byte-exact authenticated decryption, wrong key, corruption and wrong purpose rejection before restore. Keys were not retained; ciphertext is evidence of the drill, not a reusable retained backup. |
| Schema and roles | 28 exact migration versions, application/private catalog, ownership, effective ACL, roles, named RLS and function grants matched. Digest `57b69655e71d4152c8e5f907dff58522687db7ceee88979769c93b758210c904`. Equivalent default versus explicit owner-only ACLs were normalized after an initial comparison mismatch; no effective permission change was waived. Two referenced provider roles were no-login on the isolated target. |

See the [synthetic-only driver](../../tools/phase5d6-restore-drill.ts) and [official backup/restore guide](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore). This archive is distinct from the Git source ZIP and source inventory.

## R22 stale-state reconciliation

The restore reproduced the intentionally stale pre-cutoff rows, including a native and application binding, provider envelope, approved decision, unrevoked invitation and station, previous factor/replay state and evidence reference. While the target remained closed, the authoritative **synthetic source** recorded genuine existing logout and signed station revocation, plus fixture-only suspension/version, approval consumption, invitation removal, patient hold, factor/counter and evidence-reference tombstone changes. Those fixture mutations are not deployed recovery interfaces.

The separately authenticated record was collected from the source after the backup, bound to the backup SHA, and held outside the target DB. Missing, wrong-object, corrupted and wrong-snapshot records did not authorize reconciliation. The admitted record applied the application session/envelope cutoff, suspension and exact credential version, consumed decision, invitation denial, durable hold, evidence tombstone and audit event, matching confirmed factor and later replay step, and station revocation without disturbing the unaffected station and appointment relationships. Direct public/signed evidence reads remain ungranted. No standalone evidence object repository was restored.

**Release denied.** The old Auth-managed session row persisted in restored SQL even after application reconciliation; the source had removed it. No GoTrue, Data API or application service was attached to the restored DB. This is not proof of native session/key restoration, storage binary objects, managed Supabase restore, or readiness to publish the restored system. Before release, require independent durable and authenticated post-backup cutoff/evidence history plus an approved and verified native-provider reconciliation path. Keep closed if either is missing. An older database cannot attest newer revocations.
