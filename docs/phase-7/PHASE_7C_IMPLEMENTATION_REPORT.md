# Phase 7C implementation

Phase 7C connects the Hospital portal to authoritative staff and department records, approved grants and invitations, professional verification, effective schedules, capacity policy, physical attendance and leave. Readiness derives from scoped staff, evidence and coverage and is bound to the activation revision. Existing employment and clinical history remain available.

## Protected staff actions

The signed Platform Admin staff endpoint accepts a branch, verified staff anchor, operation and reason. Administrator removal also identifies an active Administrator grant in that branch. Shared suspension and credential reset apply to the anchor across memberships and are recorded against its home branch. Platform staff reviewers can retrieve the branch's recent cases and decide a specific case and version with a recorded reason.

- Administrator removal revokes the exact grant and records its revocation audit ID. Other scopes and clinical history are retained.
- Shared suspension fences credentials and native sessions, revokes the identity and memberships, and disables the account.
- Credential reset invalidates the old PIN, challenges and sessions and places the account on hold. It retains memberships, grants and TOTP. Replacement credential enrollment and hold release remain subject to the existing staff recovery contract.

The authority is exercised on the signed local application route. Hosted rollout, external delivery, provider acceptance and Phase 7D remain outside this checkpoint.

[Migration inventory](V2_PHASE_7_MIGRATION_PLAN.md) · [Staff recovery contract](../phase-5/V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md) · [Security review](PHASE_7C_SECURITY_REVIEW.md)
