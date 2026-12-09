# MFA enrollment and recovery

| Flow | Proof and scope | Successful result |
| --- | --- | --- |
| Staff or platform first login | Correct primary credential and account-version-bound invitation | Encrypted TOTP factor, one accepted counter, consumed challenge and portal session in one database transaction |
| Returning operator | Primary credential and correct TOTP code | One new native Auth session bound to the exact operator portal session |
| Patient enrollment | Current patient session, recent native phone OTP and a valid authenticator code | Encrypted confirmed factor, exact native-session and factor-version binding, application MFA assurance |
| Patient factor removal | Recent native phone OTP, application MFA assurance and a fresh code for the active factor | Application factor removal and account-wide native session revocation |
| Staff PIN reset | Same-hospital administrator, recent session and administrator PIN | Version rotation and revocation, with the existing factor retained |
| Staff MFA reset | Same verification as PIN reset | Version rotation, revocation and single-use invitation |
| Platform recovery | Authorized operator procedure with independently verified recovery request and audit ticket | New primary credential, new epoch and a mandatory enrollment invitation |

Reserved Supabase identities use distinct server-assigned hospital or platform aliases. The local Auth database requires a server-managed reservation marker and rejects alias and phone changes or linked non-email identities for these accounts. App metadata is checked at commit so Auth can apply administrator-supplied metadata during its creation transaction. Unmarked principals are never adopted on retry. The invitation and manual authenticator seed are shown only in the authorized exchange and must be delivered without logging.

For manual clinical reconciliation, verify the person through the hospital's approved identity process before linking or amending any historical record. Retain the original clinical record and audit the reviewed association. Platform and patient support teams must refuse recovery if the appropriate identity evidence is unavailable.
