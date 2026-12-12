# OCAIS session management

## Lifecycle

| Identity | Absolute expiry | Inactivity | Recent authorization |
| --- | --- | --- | --- |
| Patient | 8 hours, or up to 30 days with explicit Remember Me | Provider policy, bounded by app expiry | 5 minutes for actions that call the recent-authentication guard |
| Hospital operator | 16 hours on new PIN + TOTP login; existing sessions retain the stored expiry bounded by 8 hours | 120 minutes for new sessions; 15 minutes for existing sessions | 5 minutes |
| Platform operator | 8 hours | 5 minutes | 2 minutes |
| Stations | Defined with enrollment in Batch C | Device-specific | Device-specific |

The server generates a 32-byte random base64url bearer per successful authentication and persists its SHA-256 hash. The successful session is stored separately from pending challenges. A compound lookup selects the exact token hash and portal, locks the row, and verifies current provider and app account data. Hospital reads are passive, and only the explicit same-origin activity command updates the server's idle timestamp. App identity validation and database RLS both check credential versions or operator epochs as applicable.

Each portal has its own production cookie name with the __Host- prefix, Secure, HttpOnly, SameSite=Strict, Path=/ and no Domain attribute. Local HTTP uses a different name and must be requested explicitly in a non-production runtime. Duplicate cookies are rejected. Clearing the cookie keeps the same scope and sets both zero max-age and an expired date. Ports do not isolate localhost cookies, so server-side portal audience validation still applies.

Pending challenges carry a random hash, account, account version, portal, purpose and five-minute expiry. Successful MFA consumes the verification challenge while recording the accepted time step and issuing the app binding in one transaction. Enrollment and recovery purposes are reserved in the model for Batch B. A challenge token cannot resolve as a session.

## Revocation

- Logout deletes the exact app binding and native session in one PostgreSQL transaction. The provider refresh-token foreign key cascades on native session deletion. Local integration verifies that the former refresh token cannot obtain a session and the old signed bearer cannot perform the protected operation.
- Credential, Auth principal, role, assignment and deactivation changes rotate the stored account version or epoch. Current RLS and server lookups immediately reject stale versions. Explicit account-wide invalidation removes native sessions and pending challenges. The same transaction can remove the TOTP factor during reset.
- Cleanup removes expired application sessions and idle staff or operator sessions, removes the associated native sessions, and prunes expired challenges. Scheduling the cleanup job is part of rollout.
- Existing in-flight requests have the normal transaction and request timing of PostgREST. A JWT remains a signed statement until expiry, while new protected database requests recheck the binding. For the [server-mediated live streams and their cutoff](./PHASE_5C_4_SECURITY_REVIEW.md), each new frame independently rechecks its scoped projection; this does not assert native Broadcast revocation.
- Supabase still controls patient refresh-token rotation. The app cookie establishes a shorter or equal independent lifetime and does not extend an expired Supabase session. Batch B must provide trusted server storage for provider refresh state, serialize refreshes, rotate state on use, and clear both cookie and provider state on logout. Protected routes must apply CSRF and Origin enforcement separately.

[Supabase Auth sessions](https://supabase.com/docs/guides/auth/sessions)
