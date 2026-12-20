# Phase 7C security review

Applied the installed Cloudflare security-audit guidance in focused defensive diff mode with ECC security review, Ponytail and Supabase guidance. Reviewed the signed staff routes, privileged proof, grants and identity writes, session binding, scheduling and attendance scope, and readiness dependencies.

| Boundary | Closure |
| --- | --- |
| Proposer and reviewer | Each write requires recent signed MFA and a current platform staff-review delegation. The case stores both proofs and rejects either the same person or account, including alternate personas of the subject. Applying a decision revalidates the proposer's original mapping and delegation versions. |
| Exact action and scope | The command and protected operation have separate fields. The case binds target, branch, optional exact Administrator grant and verified credential and scope versions. Missing scope, wrong branch, superseded versions or an expired proposal deny the decision. |
| Direct paths | The hospital and anonymous paths cannot propose or decide. The command rejects direct Administrator revocation. Database guards reject ungoverned Administrator scope and shared identity changes, including the legacy deactivate path. The prior separately governed emergency containment policy remains in force. |
| History and races | Private tables retain reasons, proof, scope fingerprint, request IDs and timestamps. Case, event, mutation and command receipt commit together. Continuity and case locks serialize decisions, and exact request retries replay their committed receipt. |
| Credential lifecycle | Native sessions and pending challenges are invalidated, and old PIN sign-in is fenced by a durable account hold. The initial enrollment path cannot release that hold. |

Phase 7C credential reset is containment. Replacement enrollment, exact restoration or appeal, externally verified identities, hosted provider validation and B01–B10 remain governed by their existing gates.

[Database functions](https://supabase.com/docs/guides/database/functions) · [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa)
