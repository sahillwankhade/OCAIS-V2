# Hospital staff authentication

Doctors, receptionists and hospital administrators use the hospital portal. The login screen loads public hospital names and city labels. A staff ID is supplied through the hospital's private onboarding process. The endpoint verifies that the selected hospital and role match the trusted record, checks the PIN with Batch A scrypt, and uses the same generic error for an unavailable account and an invalid credential. MFA is mandatory for all three roles.

A returning user receives an opaque five-minute TOTP challenge. A new user must supply both the initial PIN and a single-use, account- and credential-version-bound invitation. The enrollment factor is encrypted until the submitted authenticator code has been validated and the session-binding transaction commits.

An eligible hospital administrator with a current session less than five minutes old must confirm their PIN before resetting another active staff account in the same hospital. Reset actions rotate the target credential version, revoke sessions, clear challenges and record an audit event. An MFA reset issues a fresh invitation for delivery through the hospital's approved channel.

Hospital sessions are limited to eight hours with a 15-minute inactivity limit. Role-specific dashboard entry is authenticated server-side.
