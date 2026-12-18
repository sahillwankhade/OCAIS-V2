# Phase 7E security review

Used the installed Cloudflare skill for focused defensive source review of the booking change. ECC guided ACL and boundary checks. Ponytail guided reuse of the signed identity, beneficiary and eligibility resolvers. Supabase guidance informed private tables and narrow function privileges. Superpowers TDD started with a failing signed-server boundary test.

| Boundary | Enforcement |
| --- | --- |
| Current actor and beneficiary | The server verifies the signed portal session. The database rechecks the native binding, scope, recovery hold and beneficiary grant before mutations or receipt replay. The desk lane requires a matching hospital role and physical-presence attestation. |
| Capacity and concurrent claims | A transaction-scoped booking lock serializes reservation, quota, cancellation and allocation. Eligibility inputs are held stable during the decision. An indexed unique active claim protects canonical beneficiary demand across delegates. |
| Confirmations and replay | A fixture credential is issued only by the isolated browser test runner or database test fixture. The public server route rejects synthetic controls in a production runtime, and the database requires server-supplied fixture authorization and recorded evidence for digital conversion. Caller-supplied payment IDs carry no authority. |
| Legacy writers and token history | A database trigger closes legacy insertion on governed branches. The token registry records historical and new allocations, and the appointment fence protects queue-first identity, payment and state. Scoped guards preserve ordinary reads and unrelated legacy workflows. |
| Loss of connection and expiry | A timed-out client can recover the existing result. Deadlines remain fixed and control capacity independently of application timers. Late or conflicting evidence enters reconciliation and cannot advance the counter. |

Provider verification, notification, queue predictions and replacement execution remain under their approved later-phase gates. [Supabase function privileges](https://supabase.com/docs/guides/database/functions#function-privileges)
