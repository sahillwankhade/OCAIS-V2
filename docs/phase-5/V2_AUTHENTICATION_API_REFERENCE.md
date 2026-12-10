# Authentication API reference

The three human portals expose an independent /api/auth boundary. JSON POSTs require an exact configured Origin and the X-OCAIS-Request header. There is no cross-origin grant. Streaming request bodies are limited to 4 KiB. The server owns rate limits, session scope and redirect destinations. Public directory responses contain hospital ID, name and city only. Sensitive JSON and protected pages use dynamic server rendering without shared response caching.

| Portal | Method and action | Required values and result |
| --- | --- | --- |
| Patient | POST request-otp | Mobile number. Generic acknowledgement for accepted format. |
| Patient | POST verify-otp | Mobile, six-digit code and optional Remember Me. Returns profile, MFA or dashboard state. |
| Patient | POST register | Name, age and gender under the pending cookie. Creates the owned profile and binds the verified native session. |
| Patient | POST verify-mfa | Six-digit code under the pending cookie. Satisfies application TOTP assurance for the bound patient session and factor, or denies the session. |
| Patient | GET ?factors=1 | Active patient session. Returns the user's verified factor identifiers. |
| Patient | POST enroll-factor, verify-factor, remove-factor | Recent patient session. Verification and removal require the selected factor and its code. |
| Hospital | GET ?directory=1 | Public directory fields from the restricted native client. |
| Hospital | POST begin | Hospital, role, staff ID, PIN and optional authorized invitation. |
| Admin | POST begin | Platform ID and password. Approved account enrollment is a separate exchange. |
| Hospital and admin | POST verify-mfa | Six-digit code and portal challenge cookie. |
| Hospital | POST reset-pin or reset-mfa (retired) | Generic denial. No PIN/factor change, session mutation or recovery invitation. No replacement staff recovery endpoint is exposed; see the [staff recovery contract](./V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md). |
| All three | GET /api/auth | Returns the verified application session view. Provider tokens are kept server-side. |
| All three | POST logout | Revokes the portal session and clears the matching cookie. |

Use the corresponding /login and /dashboard paths. Dashboard access uses the same server-side session store. Session refresh is initiated by a protected read near access-token expiry. A competing refresh receives a retryable response while the database lease is held. Lost rotation results force reauthentication. Schedule cleanup_portal_auth_state with a restricted server execution identity after deployment approval.

Configuration is listed in .env.example. The production reverse proxy must replace X-OCAIS-Client-IP, reject direct access to the origin and expose the application over HTTPS. Use distinct token, TOTP and bucket keys. For a coordinated rollover, configure the active key ID and paired fallback values; retain the old key while stored ciphertext still depends on it.

## Patient recovery

These are same-origin JSON actions under the existing portal boundary, not a public records lookup. See the [patient contract](./V2_PATIENT_AUTHENTICATION.md#staffed-recovery).

| Portal | Action | Required values and result |
| --- | --- | --- |
| Patient | `recovery-intake` | No account identifier. Returns an opaque `reference` (202), or a neutral throttling error. |
| Patient | `recovery-status`, `recovery-appeal` | `reference`. Neutral acknowledgment (202); an eligible appeal is recorded privately. Staff communicate dispositions through verified channels. |
| Patient | `recovery-otp` | `reference` and `invitation`. Neutral acknowledgment (202); only a current held case can request OTP at the unchanged verified contact. |
| Patient | `recovery-prepare` | `reference`, `invitation` and OTP `code`. Valid scoped proof returns one enrollment receipt and new authenticator setup without a session. |
| Patient | `recovery-confirm` | `reference`, `enrollment` receipt and new authenticator `code`. Returns the ordinary login state, not a session. |
| Admin or Hospital | `request-patient-recovery` | Recent delegated session; `reference`, exact `patient`, `operation`, `method`, `evidence` and `corroboration`. For Hospital, only `historical_disposition` with exact `hospital` and `appointment`. For Admin, only `contain` and `replace_factor`. Returns the internal `caseId`. |
| Admin or Hospital | `review-patient-recovery` | Distinct delegated reviewer; `caseId`, exact `revision` and `decision` (`approve`, `reject` or `dispute`). |
| Admin or Hospital | `execute-patient-recovery`, `revoke-patient-recovery` | Bound delegated requester and `caseId`; execution additionally uses a stable `execution` UUID for idempotent acknowledgment. A revoked decision cannot release an existing hold. |

The [trusted delivery adapter](../../packages/auth/src/patient-recovery.ts) is not a public API: it hands the invite only to the verified recipient's delivery handler. Do not include invitation, setup seed, case proof or provider tokens in URLs or logs. Contact-changing and record-linking operations are not supported.
