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
| Admin | POST begin | Platform ID, password and optional authorized invitation. |
| Hospital and admin | POST verify-mfa | Six-digit code and portal challenge cookie. |
| Hospital | POST reset-pin or reset-mfa | Recent administrator session, administrator PIN and target staff ID, plus a new PIN for PIN reset. |
| All three | GET /api/auth | Returns the verified application session view. Provider tokens are kept server-side. |
| All three | POST logout | Revokes the portal session and clears the matching cookie. |

Use the corresponding /login and /dashboard paths. Dashboard access uses the same server-side session store. Session refresh is initiated by a protected read near access-token expiry. A competing refresh receives a retryable response while the database lease is held. Lost rotation results force reauthentication. Schedule cleanup_portal_auth_state with a restricted server execution identity after deployment approval.

Configuration is listed in .env.example. The production reverse proxy must replace X-OCAIS-Client-IP, reject direct access to the origin and expose the application over HTTPS. Use distinct token, TOTP and bucket keys. For a coordinated rollover, configure the active key ID and paired fallback values; retain the old key while stored ciphertext still depends on it.
