# Phase 7G security review

The focused review traced the signed Hospital route, selected staff context, assignment resolver, database operations and legacy appointment projection. It used the local Cloudflare security-audit adaptation, ECC verification checks, Supabase privilege guidance and the prior Phase 7F threat boundaries.

| Boundary | Enforcement |
| --- | --- |
| Signed staff and tenant | Same-origin request rules and a current Hospital session precede a service-role-only RPC. The database rechecks the signed verified role grant, active branch, tenant and Doctor assignment before projection, mutations and receipt recovery. |
| Occupancy and queue order | Queue authority serializes with booking and restriction writers. Entry and finish compare the expected active visit and queue revision. One active consultation per cabin, one record per visit and guarded appointment projection protect against duplicate or partial handovers. |
| Presence and booking | Arrival uses the existing scoped evidence path. Call and arrival leave the active consultation untouched. Entry updates permitted appointment state and timing columns only. The booking guard retains cancellation and token integrity. |
| Break and booking stop | Actor role and assignment limit the applicable scope. Individual restriction identity and version fence the end operation. Scheduled and immediate restriction writers serialize with handover. Independent stops and overlapping breaks retain their own authority. |
| Clinical contents | The treating Doctor must retain the verified care assignment. The note RPC checks visit scope and affected Patient recovery holds. Notes and correction reasons remain in revoked private tables. Shared projections include pending or documented status. Audit events and receipts exclude clinical contents. |
| Interrupted commands | Script origin, current role, tenant, assignment and request fingerprints protect mutations. Receipt recovery has the same live scope checks. The tab stores only request identity and does not submit a mutation while disconnected. |

Focused regression probes cover competing signed roles, denial for outside scope and stale sessions, direct database privilege checks and note isolation. Physical station and printer verification remain in the acceptance register. [Supabase database function privileges](https://supabase.com/docs/guides/database/functions#function-privileges)
