# Phase 5 Batch B patient MFA compatibility decision

**Status: application-managed TOTP implemented and verified locally.** The native provider investigation below is historical; hosted Auth was not modified.

## Exact target and reproduction

- Isolated synthetic stack: `ocais-batch-a-identity-proof-01`, API `http://127.0.0.1:56321`, PostgreSQL port 56322. This target was checked against its temporary `supabase/config.jsonc` before the browser run.
- Running container: `supabase_auth_ocais-batch-a-identity-proof-01` (`public.ecr.aws/supabase/gotrue:v2.199.0`), image digest `sha256:85c8323c05854ba911a8b2968c513e7e1b4cf7ebf75a30124ae923e7127cf01f`. Local `/auth/v1/health` reports GoTrue `v2.199.0`. The CLI is `3.5.0`; the workspace's resolved `@supabase/supabase-js` is `2.120.0`. These are separate products and versions.
- A synthetic patient signed in by phone OTP and created a phone-only profile. A subsequent native TOTP enrollment request, `POST /auth/v1/factors` with `factor_type=totp` and issuer `OCAIS`, failed with HTTP 500. The Auth log confirmed `AccountName must be set` and status 500; the application returned its generic 401 denial. The fresh isolated Playwright run on 9 December 2026 failed 1/1 at the expected manual-key visibility assertion. Earlier full browser run passed 6 and failed this one, with zero skips. No token, seed or QR contents are recorded here.
- The failed call occurs after local patient registration, exact session binding and a forced provider refresh succeeded. The user has a verified phone and null email, as required by the approved identity contract. Repeating with a friendly name had the same failure and was removed.

## Root cause and upstream state

The [v2.199.0 Auth source](https://github.com/supabase/auth/blob/v2.199.0/internal/api/mfa.go) passes `user.GetEmail()` as the TOTP `AccountName` independently of the factor's friendly name. The TOTP library rejects an empty account name, and Auth returns an internal QR generation error. The same line is present on [current master](https://github.com/supabase/auth/blob/master/internal/api/mfa.go). [Issue #2872](https://github.com/supabase/auth/issues/2872) reproduces this exact phone-only failure. [PR #2873](https://github.com/supabase/auth/pull/2873) proposes a phone/user-ID fallback, but was open and unmerged on 9 December 2026. The [v2.199.0 release](https://github.com/supabase/auth/releases/tag/v2.199.0) does not contain it. The [official TOTP guide](https://supabase.com/docs/guides/auth/auth-mfa/totp) documents enrollment but gives an email-based URI example and no supported phone-only account-name configuration. Thus no released, documented native compatibility fix was verified. Hosted Auth was not tested, so its exact version and behavior remain unverified; matching upstream source makes the risk relevant, not proven hosted behavior.

A separate [upstream replay report, issue #2882](https://github.com/supabase/auth/issues/2882), describes reuse of a previously accepted TOTP code on a new challenge in the same time step. Its proposed [PR #2890](https://github.com/supabase/auth/pull/2890) was also open and unmerged. The requested provider-level replay guarantee therefore needs a version-specific proof even after enrollment becomes possible.

## Decision options

| Option | Contract fit | Required work and risk |
| --- | --- | --- |
| A. Released native fix | Best fit if Supabase ships and hosted supports a phone/user-ID account label and one-time TOTP consumption. Preserves Auth subject, native AAL2, session binding and current RLS design. | Pin and test the released Auth version locally, verify managed hosting runs the fix, test the full factor lifecycle and replay. No approved release was available at this checkpoint. |
| B. Application-managed patient TOTP | Keeps phone-only identity and Supabase as sole native JWT issuer, but requires a new application assurance model. **Native AAL2 cannot be claimed.** | Requires owner approval and substantial contract revisions. See design below. |
| C. Verified email only when enabling authenticator | Could make the current provider enrollment work, but changes the phone-only patient identity contract and excludes patients without email from optional authenticator use. | Requires owner approval, verified account linking, new recovery rules and explicit controls for an additional sign-in path. Never fabricate or auto-confirm an address. |

**Historical recommendation:** Hold the patient MFA architecture gate and prefer A when an official released and managed-compatible fix is available, including replay behavior. If the product cannot wait, request an explicit owner decision between B and C. No alternative had been implemented at that checkpoint.

## Option B design if authorized

Phone OTP remains the primary native Auth login. A recent, exact native session may initiate optional TOTP enrollment. Store each TOTP secret encrypted under a dedicated versioned key, with a key ID and an envelope bound to the patient/Auth subject; never return it after setup. Rotate keys by decrypting under the old ID and re-encrypting under the new ID under controlled access. Enrollment requires a challenge with a short expiry, a single-use database record and an authenticated code before activation. Removal requires recent phone OTP authentication plus current TOTP, or a separately verified human recovery process; both revoke every affected session and pending challenge.

At each later phone login, issue only a provisional application session until TOTP succeeds. Verify the code on the server with per-patient and per-address rate limits. Atomically consume the accepted time step in PostgreSQL using a conditional update so concurrent workers cannot accept a replay. Bind assurance to the exact Auth subject and `session_id`, application session hash, portal and expiry; rotate or revoke it on refresh, logout, recovery or credential change. RLS must check this live, verified application assurance for protected patient data and reject an otherwise valid native AAL1 bearer used directly against the Data API. A provider JWT remains the sole signed bearer, and no native `aal2` claim may be invented. Batch C Realtime must reauthorize or disconnect channels as assurance changes and must not cache AAL1 access beyond revocation.

This design requires revisions to `V2_AUTH_IDENTITY_CONTRACT.md`, `V2_SESSION_MANAGEMENT.md`, `V2_MFA_IMPLEMENTATION.md`, `V2_MFA_ENROLLMENT_AND_RECOVERY.md`, `V2_PATIENT_AUTHENTICATION.md`, the RLS migration and API/test contracts. It needs a full threat review of key custody, account takeover, recovery and cross-worker replay before implementation.

## Option C conditions if authorized

Require an actual patient-owned address, verified by Supabase Auth before native authenticator enrollment, without requiring email for ordinary phone registration. Link it only to the current phone OTP-authenticated subject after recent authentication and explicit confirmation of both identifiers; reject linking if another user owns it. Prevent email/password, magic-link or recovery routes from silently bypassing the phone-first and MFA policy. Define how an email or phone change, lost email access and factor recovery are handled. Patients without email retain phone sign-in but cannot enable this native factor. The approved phone-only identity checks and their tests would need a deliberate revision.

## Batch B final-gate continuation

The historical native failure above is not the current enrollment failure. The approved Batch B checkpoint already contained application-managed TOTP. The running synthetic database lacked its pending migration: the settings GET returned 200, enrollment returned 401, the local PostgREST RPC returned 404 / `PGRST202`, and PostgreSQL had no related RPC or patient challenge column. A rollback-only execution of the old draft then reproduced PostgreSQL `column "status" does not exist` in the enrollment RPC. Applying that draft unmodified would not have fixed enrollment.

The existing shared factor, challenge, native session, and portal-session design was repaired in place. The server writes AES-256-GCM ciphertext even for unconfirmed setup; the confirmation consumes the pending challenge, activates the factor and binds assurance to the exact Supabase native session and factor ID. A new native OTP bearer does not inherit that assurance. Application MFA is not native AAL2. Browser and signed Data API verification both passed on the pinned local stack; see the completion and security reports.

**Owner decision still required before rollout:** define who verifies a patient who has lost their phone or factor, what identity evidence is required, how a recovery is audited and challenged, and when all existing sessions are revoked. No self-service bypass or hosted recovery path was enabled. Native-speaker and assistive-technology review were not performed.
