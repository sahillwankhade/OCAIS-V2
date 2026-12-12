# Hospital staff authentication

Doctors, receptionists and hospital administrators use the hospital portal. The login screen loads public hospital names and city labels. A staff ID is supplied through the hospital's private onboarding process. The endpoint verifies that the selected hospital and role match the trusted record, checks the PIN with Batch A scrypt, and uses the same generic error for an unavailable account and an invalid credential. MFA is mandatory for all three roles.

A returning user receives an opaque five-minute TOTP challenge. A new user must supply both the initial PIN and a single-use, account- and credential-version-bound invitation. The enrollment factor is encrypted until the submitted authenticator code has been validated and the session-binding transaction commits.

The temporary single-actor Hospital PIN and MFA resets are retired in Phase 5D.5. First enrollment is not recovery, and the compatibility command refuses an already-issued or canonical staff account. Independent recovery remains disabled pending a supported exact-subject native session invalidation contract; see the [staff recovery contract](./V2_STAFF_CREDENTIAL_RECOVERY_CONTRACT.md). Ordinary login, logout and independently authorized incident suspension remain separate.

New Hospital sessions have a 16-hour absolute lifetime and a 120-minute idle timeout; legacy sessions retain their original versioned clocks. Recent MFA for Hospital approval is five minutes. Role-specific dashboard entry is authenticated server-side.
