# Phase 5D.6 security review

**Boundary:** local key lifecycle and isolated operational evidence only. There is no hosted key change, restored network service, application-only native revocation substitute, new approved recovery action, or reintroduction of legacy staff resets. Supabase remains sole issuer. Existing exact binding, station scope, constraints, OTP timebase and approved time limits are unchanged.

## Change-impact findings

- [Configuration](../../packages/auth/src/key-configuration.ts) requires canonical 32-byte keys, a distinct paired fallback ID/material, and no reuse across active/fallback TOTP, provider and rate keys or same-length configured legacy HMAC/QR material. Environment, backup and evidence domain separation also require custody boundaries; independent synthetic material is used in the drill, not a production vault assertion.
- [Provider-state rotation](../../packages/auth/src/portal-session.ts) is off while preparing/rolling writers. On enable it compares the old ciphertext digest against the same active session and portal with no refresh lease. It updates one column and never inserts a row. An unprepared reader denies a structurally valid envelope with an unavailable key ID without deleting the session. Malformed/invalid known-key state retains existing session revocation; do not swap material under the same ID. Existing ambiguous provider refresh containment is unchanged.
- Confirmed TOTP rewrap preserves exact ID, accepted replay step and authenticated seed. The [migration](../../supabase/migrations/20261210192639_authentication_key_lifecycle.sql) exposes no callable TOTP replacement to app roles. The private maintenance routine itself checks exact prior state and formats, not plaintext equivalence; the authorized caller must authenticate the old ciphertext and encrypt that same seed. Pending enrollment/case state is not rewrapped or revived.
- Only the existing service role can use rate pairing or provider CAS. Pair charges old and current namespace in fixed lock order, one transaction per scope, retaining existing IP-before-account precedence and window/limits. Prepared writers may coexist only with common budget continuity; wrong config or a missing/failed RPC denies. No provider-internal writes are introduced.

## Risk and verification summary

| Scenario | Observed security evidence | Remaining boundary |
| --- | --- | --- |
| R18 key loss, wrong or partial deployment | Authenticated dual reads, GCM mismatch/tamper denial; signed CAS, confirmed TOTP ID and replay, genuine concurrent refresh/logout; non-resurrection state assertions. | Real rolling replicas and retirement custody are not certified. Corrupted or compromised provider credentials require their own revocation response. |
| R19 evidence and redaction | Existing program scope tests, restricted private tables and restored RLS/ACL; sentinel-tested audit/diagnostic writes and neutral CLI failure. | Real evidence encrypted objects, scoped download broker, retention and full Nginx/APM redaction are not deployed or verified. |
| R20 stations and active transport | Existing signed/browser active cutoffs rerun; offline station tombstone and unaffected control verified. | Not a claim about unaudited hosted cache/proxy transport. |
| R21 rotated budgets and intake | Pair vs old-only budget, swapped writer concurrency and expiration checks; current neutral intake, recovery attempt/expiry and synthetic channel contracts remain. | Real WhatsApp/SMS provider dispatch and controlled actual overlapping infrastructure are not authorized. |
| R22 stale restore | Genuine isolated encrypted SQL restore, authenticated external synthetic post-backup record, exact application reconciliation and denied release. | Durable independent production ledger, native/Auth and Storage proof are absent. The target stays closed. |

See the [restore drill](./V2_ISOLATED_BACKUP_RESTORE_DRILL_REPORT.md), [redaction details](./V2_SECURITY_LOG_REDACTION_REPORT.md) and [open operational decisions](./V2_PHASE_5D_6_OPEN_OPERATIONAL_DECISIONS.md). Operational closure is partial; no application-only replacement for provider revocation was approved.
