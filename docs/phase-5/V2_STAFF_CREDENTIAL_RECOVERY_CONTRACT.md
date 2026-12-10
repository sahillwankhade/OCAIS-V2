# Staff and Hospital Administrator credential recovery

**Phase 5D.5 status: disabled.** This records the D04/D05-C authorization contract, not an available recovery API. [The security review](./PHASE_5D_5_SECURITY_REVIEW.md) explains the unresolved exact-subject native invalidation gate. Ordinary Hospital PIN plus TOTP, approved first enrollment, scoped authorization and existing one-way incident containment are not recovery.

## Scope and independence

| Proposed route | Required verified authority |
| --- | --- |
| Hospital-local | Only a clearly eligible single-hospital Doctor, Receptionist, or Doctor/Receptionist with the entire credential scope in that hospital. An authorized local verifier establishes identity and affiliation, then a different delegated Hospital Administrator with recent MFA approves the exact action. Both must still have authority in that hospital. |
| Platform only | Any Administrator authority, shared or multi-hospital affiliation, ambiguous subject mapping, or incomplete credential scope. A designated platform verifier reviews independent institutional evidence; a distinct designated platform approver approves the specific action. Hospitals attest only their own permitted facts and cannot see another employer's evidence. |
| Review or appeal | Independent reviewer not acting as the subject, verifier, original decision-maker, or another persona of an involved person. Review alone grants no access, changes no credential and cannot release a hold. |

Resolve one verified human, existing credential anchor and exact native Auth subject from authoritative mappings. Recheck current and relevant prior, suspended or revoked relationships, employment provenance, every role and membership, and current credential, scope and factor versions. Never infer eligibility from selected context, name, employee ID, phone or email. The subject cannot approve their own case. Alternate accounts, memberships and sessions do not create independence. Missing proof is a neutral denial or platform escalation; no production or default review authority is created by this batch.

## Fixed actions and status

| Action | Required restoration evidence | 5D.5 |
| --- | --- | --- |
| PIN only | The subject chooses the new 8–16 digit PIN under the existing validation and hashing policy; preserve verified TOTP and require fresh ordinary login. | Disabled |
| TOTP only | Keep the PIN; invalidate old factor, replay state and pending artifacts; confirm the new encrypted factor and require fresh ordinary login. | Disabled |
| PIN and TOTP | Require both a subject-chosen PIN and confirmed replacement TOTP before release, then fresh ordinary login. | Disabled |
| Credential-wide containment without restoration, as a recovery action | Governed durable hold and independently verified exact-subject native invalidation; no restoration, role change or new access. | No new recovery action. Existing approved one-way incident suspension remains available to its designated authority. |
| Independent recovery review or appeal | Exact case and evidence revision; separate review with no authority change or stale approval reuse. | No new staff case or appeal endpoints. Existing suspension and patient workflows are unchanged. |

No action changes a staff identity, creates a second PIN, adds or reactivates a role/membership, restores employment authority, touches patient contacts or transfers records. Users with lost credentials cannot use initial enrollment as a reset. The isolated compatibility provisioner can bind only a never-issued, unbound pending Hospital account, not a canonical, detached or already-bound credential. Earlier unclassified Hospital invitations and already-prepared enrollment challenges are retired; do not reissue them through the old provisioner. This is intentional fail-closed behavior for interrupted pre-amendment enrollment and must be addressed through a separately governed path if needed.

## Required execution sequence (not implemented)

1. Treat evidence references as private. Freeze exact action, subject, anchor, scope, versions and evidence revision; revalidate independent live authority at approval and at execution. Use a stable operation ID and status-only retry.
2. Acquire continuity, subject/anchor and case locks in a consistent order. Require a verified ready replacement for planned removal of the last eligible Administrator; count people, not grants or invitations. Keep the pre-existing emergency exception one-way with no appointment, promotion, shared account or reinstatement.
3. Commit a durable credential-wide hold before any recovery mutation or native revocation. Fence sessions, pending MFA and context switches, refresh leases and old artifacts across the anchor. A membership-only action must not revoke unrelated memberships. Recheck native revocation and application denial separately; a race, unavailable provider or ambiguous result cannot restore access.
4. Store only a high-entropy one-use artifact digest bound to exact subject, anchor, fixed action, approval, evidence revision, credential/factor versions, environment and expiry. Reissues supersede prior artifacts and do not renew the decision or counters. Exchange has no protected app session or business authority.
5. Reconcile provider state, current versions and required new credential confirmations before explicit closure. A hold survives process restart, expiry, reviewer revocation, evidence disputes, incomplete enrollment and conflicting cases. Require fresh normal login. An application fence alone is not native revocation.

| Server/database-controlled limit | D04-C |
| --- | --- |
| Review / approval | 72 hours / 15 minutes, capped by review expiry |
| Exchange / reissues | 10 minutes / maximum 3 reissues per approved case |
| Verification / appeal | 5 cumulative attempts before cooldown or independent review / appeal within 7 days |
| Recent MFA | Hospital 5 minutes / Super Admin 2 minutes |

No cooldown duration, evidence retention or operational reassignment policy is introduced. New Hospital sessions retain 16-hour absolute and 120-minute idle clocks; native refresh, context switching, passive activity, streams and recovery cannot extend them. Legacy sessions retain the clocks of their version. Patient and Super Admin session policy is unchanged.

See the [approval architecture](./V2_PHASE_5D_APPROVAL_ARCHITECTURE.md), [staff sign-in contract](./V2_HOSPITAL_STAFF_AUTHENTICATION.md), and [verification record](./PHASE_5D_5_COMPLETION_REPORT.md).
