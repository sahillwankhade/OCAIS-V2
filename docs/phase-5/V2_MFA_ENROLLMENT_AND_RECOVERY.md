# MFA enrollment and recovery

| Flow | Proof and scope | Successful result |
| --- | --- | --- |
| Hospital staff first login | Correct primary credential and account-version-bound invitation | Encrypted TOTP factor, one accepted counter, consumed challenge and portal session in one database transaction |
| Platform appointment enrollment | Independently approved exact case, subject-bound invitation and verified contact proof | Nominee-chosen password and confirmed encrypted TOTP; fresh normal login required |
| Returning operator | Primary credential and correct TOTP code | One new native Auth session bound to the exact operator portal session |
| Patient enrollment | Current patient session, recent native phone OTP and a valid authenticator code | Encrypted confirmed factor, exact native-session and factor-version binding, application MFA assurance |
| Patient factor removal | Recent native phone OTP, application MFA assurance and a fresh code for the active factor | Application factor removal and account-wide native session revocation |
| Staffed same-number patient recovery | Verified identity independently approved by distinct designated operators; for factor replacement, approved invitation and native OTP for the unchanged registered number | Session-only containment or held, one-use authenticator replacement. Confirm TOTP and sign in normally; no enrollment session |
| Staff PIN/TOTP replacement | Independent verified-person approval under [D05-C](./V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md) and proven native invalidation | Disabled; the previous single-actor reset is retired. Ordinary PIN plus TOTP is unchanged. |
| Platform recovery (local synthetic only) | Exact witnessed incident and current two-of-three custodian approval | Committed recovery fence and epoch/session invalidation; bounded replacement enrollment and fresh normal login |

Reserved Supabase identities use distinct server-assigned hospital or platform aliases. The local Auth database requires a server-managed reservation marker and rejects alias and phone changes or linked non-email identities for these accounts. App metadata is checked at commit so Auth can apply administrator-supplied metadata during its creation transaction. Unmarked principals are never adopted on retry. The invitation and manual authenticator seed are shown only in the authorized exchange and must be delivered without logging.

For manual clinical reconciliation, verify the person through the hospital's approved identity process before linking or amending any historical record. Retain the original clinical record and audit the reviewed association. Platform and patient support teams must refuse recovery if the appropriate identity evidence is unavailable.

## Owner-approved recovery policy

- Loss of a registered patient phone or authenticator requires secure, human-assisted identity verification. OTP delivery by WhatsApp or SMS must never bypass an enabled authenticator.
- Ownership of a historical patient record requires appropriate hospital-assisted verification.
- Eligible single-hospital Doctors/Receptionists require independent verified-person approval at that hospital. Administrator, shared and ambiguous staff cases require independent platform oversight. Platform operator recovery requires a controlled offline procedure.
- Every recovery requires appropriate identity verification, authorization, audit records, old-session invalidation, and secure credential or factor re-enrollment as applicable.

The owner approved these principles, **not** an endpoint, hosted runbook, evidence list, or authorization to onboard patients. The procedures below specify the workflow to finalize and verify in Phase 5D before Phase 5E rollout.

### Procedures to finalize and verify

| Case | Responsible roles | Verification and authorized action |
| --- | --- | --- |
| Patient lost phone or authenticator | Authorized recovery staff with the responsible hospital identity verifier; escalation to the designated recovery approver. | Open a case and verify control of the patient identity using an approved process independent of the lost channel. Do not disclose account existence or clinical data before verification. After approval, authorize only the necessary phone or factor change; verify the replacement channel where applicable and require secure factor re-enrollment before restoring protected access. |
| Historical patient record | Authorized hospital records or registration team and an authorized records reviewer. | Compare the verified identity with the hospital's source record. Escalate duplicates, mismatches, or contested ownership. Preserve the original record, and audit any approved link or correction. Do not link automatically because a phone number or name matches. |
| Staff credential or factor | Authorized verifier and distinct delegated Administrator for an eligible single-hospital identity; platform verifier and distinct platform approver otherwise. | Verify identity, employment, entire credential scope and current proof independently. Do not enable recovery without the binding, containment, native invalidation and re-enrollment requirements in the [staff contract](./V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md). |
| Hospital administrator | Authorized platform oversight, with the hospital's designated contact confirming the administrator's current role. | Verify the administrator and the hospital's endorsement independently. Do not permit self-approval or cross-hospital staff recovery to substitute for platform authorization. Require a scoped, audited reset and secure re-enrollment. |
| Platform operator | Designated offline custodians and an authorized platform approver. | Use an offline identity and authorization process independent of the affected account. Record approval, run only the controlled recovery procedure, invalidate old sessions and affected credentials, and require secure re-enrollment before restoring privileged access. No public self-service recovery. |

**Safeguards for every case:** Assign a case ID. Record verification outcome, authorization, actors, timestamps, affected account and scope, revocations, re-enrollment, and closure. Do not place credentials, authenticator seeds, OTPs, tokens, or unnecessary identity documents in audit records or messages. Deny or escalate incomplete or disputed cases. Use short-lived, single-use recovery artifacts delivered over an approved verified channel. Revoke affected native and app sessions and invalidate stale challenges before restoring access. Failed or ambiguous operations must not grant access; reconcile via the case record and verify that retries cannot restore stale authority. Notify the account holder through an independently verified channel when safe and available.

**Implementation boundary:** The [platform authentication contract](./V2_SUPER_ADMIN_AUTHENTICATION.md) covers the executable 5D.3 appointment and isolated continuity controls. Patient and hospital recovery procedures above remain separate work. Human assignments, production delivery and custody, audit retention and hosted acceptance are still outstanding. See the [owner decisions](./V2_PHASE_5D_OWNER_DECISIONS.md).

Phase 5D.4 adds [staffed patient recovery](./V2_PATIENT_AUTHENTICATION.md#staffed-recovery) for an unchanged registered number and the historical disposition-only workflow. It does not reset a provider-managed MFA factor or enable mobile-number replacement. Both changed-contact paths remain disabled during the owner-approved sequencing deferral. [5D.5](./PHASE_5D_5_COMPLETION_REPORT.md) retires the single-actor staff paths and does not enable independent staff recovery.
