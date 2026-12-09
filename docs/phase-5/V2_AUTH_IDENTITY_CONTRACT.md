# Database identity contract

## Decision

Use Supabase Auth as the sole JWT issuer. Pair the verified Auth subject and native session ID with an OCAIS session that records successful application authentication. The Data API validates the provider-signed bearer. PostgreSQL uses the authenticated role and projects the current OCAIS role and scope through the RLS helpers. The portal cookie supplies an independent random bearer for server-side lookups.

Compared approaches

| Approach | Decision |
| --- | --- |
| Native Auth and server-bound session | Selected. It uses the same verified bearer at Auth, the Data API and PostgreSQL without introducing an application JWT signing key. |
| Custom access-token hook | Available for static claims. Live revocation would still require a database check, and there is no need to copy tenants or roles into a signed claim for this model. |
| Supabase third-party OIDC | Available for separate OIDC issuers. It would add issuer deployment, discovery, rotation and additional integration to this batch. |
| Imported signing key and external JWTs | Supported by Supabase. Giving this application a project signing key would enlarge the security boundary and introduce token signing and rotation obligations. |

[Supabase JWTs](https://supabase.com/docs/guides/auth/jwts) · [Auth hooks](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook) · [Third-party Auth](https://supabase.com/docs/guides/auth/third-party/overview) · [Signing keys](https://supabase.com/docs/guides/auth/signing-keys)

## Binding

- The app sends the exact access token to the configured Auth instance for verification before it reads issuer, audience, subject, session ID or expiration. The configured issuer must match the verified token. The required PostgreSQL role and audience are authenticated.
- Patient sessions require a recent OTP on the native session, phone confirmation and a non-deleted patient record whose user_id matches the Auth user. Patient principals have a phone-only Auth identity in this batch.
- Hospital and platform operators use distinct reserved Auth identities. The server derives the expected reserved address from the portal and account ID, generates a one-time Auth link with the Admin API after validating PIN or password and TOTP, and consumes it inside the server. The native access token receives application permissions only after the replay step, challenge consumption and row binding commit together.
- PostgreSQL resolves the exact session_id and sub through auth.sessions and the app_sessions foreign key. It derives transport assurance and portal from the application session. Current staff, credential version, platform epoch, hospital and doctor relationships determine derived scope. User metadata, legacy SQL claim settings, application-supplied roles and headers carry no authority in this path.
- The application role doctor, receptionist, admin, superadmin, or patient determines the RLS policy outcome. Supabase continues to execute ordinary queries as authenticated. The service role is confined to Auth administration and restricted session, credential, rate-limit and audit storage calls.
- Unknown, unbound, expired, disabled, rotated or revoked identities produce no application identity. Existing public discovery policies still govern public data. The previous get_current_session helpers and account-level validate_staff_session function remain restricted for compatibility and have no caller in the new service.
- Supabase owns signing key storage and rotation. Establish the hosted project issuer, verification mode, asymmetric key lifecycle, maximum token TTL and revocation procedure before rollout. Access keys and signing material stay with the provider and trusted infrastructure. The hosted public JWKS published one ES256 key during preflight. The executable proof used the built-in local issuer. Hosted Auth configuration was read-only.

[Supabase Admin generateLink](https://supabase.com/docs/reference/javascript/auth-admin-generatelink) · [Supabase Auth sessions](https://supabase.com/docs/guides/auth/sessions)

## Proof and Realtime

The automated integration suite uses actual local Auth-issued tokens through the Data API. Its staff fixture permits a same-hospital update and rejects a cross-hospital update, an independent native session for the same principal, an invalid bearer, and a revoked session. Its patient fixture signs in through local synthetic SMS OTP and reads the bound profile. The CI fixture creates ephemeral SMS test settings on the runner.

A provider bearer is suitable for Realtime authentication. Postgres Changes still depend on the applicable database policies. Realtime channel authorization can remain cached until token refresh, channel reset or expiry. Channel reauthorization, disconnect signaling, exact expiry behavior and subscription authorization are deployment prerequisites for a later batch. The proof exercises HTTP Data API authorization.

[Supabase Realtime Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes)
