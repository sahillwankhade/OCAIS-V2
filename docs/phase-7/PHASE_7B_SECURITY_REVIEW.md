# Phase 7B · Focused security review

Scope is the local onboarding diff against af2b404. This is a source review with synthetic regression evidence, pending independent human review. No external dependency submission or full audit.

## Trust model

Applicant claims and uploaded content are untrusted. A vetted platform requester, independent checker, invitation issuer and proposed Administrator are distinct authorities. The trusted server holds the service credential. Database owner fixtures, the local courier and native Auth are privileged dependencies. Protect registration evidence, identity bindings, PIN and TOTP material, membership, tenant availability and decision history.

| Priority and attack surface | Invariant and reviewed control | Evidence or limitation |
| --- | --- | --- |
| Critical · direct writes or impersonation | Migration 31 lines 1–85 and 32 lines 21–99 restrict private records and validate session, actor and capability. apps/shared/src/branch-api.ts lines 134–192 fence the portal, origin and cookie. No authority from a supplied role or setup ID. | Database ACL and missing-session tests, revoked delegation in signed test. The service credential must remain server-only. |
| Critical · self-approval and stale decisions | Migration 32 lines 80 onward locks cases, compares revisions, preserves requester and reviewer proofs and records results. Separate Administrator approval is required even for a solo practice. | Signed self-review, duplicate request, competing saves, correction and reviewed edit. Evidence authenticity still depends on independent human verification. |
| Critical · invitation replay and partial grants | Migration 33 lines 2–100 and 34 lines 52–67 bind enrollment to the proposal and invitation. Native account preparation alone confers no membership. The final transaction commits the scoped grant and result. | Expiry, revocation, replay, repeated finish, verified reuse and scoped login. A lost mailbox handoff needs rotation. Reconcile orphaned native preparations before retry. No real courier authorized. |
| High · operational access from setup or suspension | Migration 31 lines 128 onward, 33 lines 102–115 and 34 lines 4–48 constrain discovery, staff and station authority, appointments, collections and leases. | Added fences after reviewing older entry points. Signed readiness denial and stale session checks. Every future queue, clinical and payment writer must independently enforce current active scope in its transaction. |
| High · private document leakage | Revision data stays private. Explicit evidence reads are audited. Keep mailbox, backups and logs outside source control with restricted filesystem access. | Local synthetic text and limited image intake only. Production requires secure content processing, retention decisions, deletion controls and independent access review. |

No claim of comprehensive penetration testing, crash injection at every external boundary or production readiness. B01–B10 remain binding.
