# Super administrator authentication

Platform administrators use the separate admin portal and a private account UUID, a strong password and mandatory TOTP. Their public-facing sign-in identifier is distinct from the reserved Auth principal. A missing, disabled or wrong-portal account fails closed.

An approved deployment operator provisions or recovers the account through the isolated-local bootstrap command. The operation requires an approved ticket UUID, service credentials and a masked credential supplied on standard input. Production operations require an approved independently verified recovery channel, documented custody of administrative credentials and a reviewed hosted procedure. Hospital administrators have no platform recovery endpoint. The direct local bootstrap command refuses non-local Supabase URLs.

Passwords use Batch A normalized scrypt and a required offline blocklist. The blocklist file is managed by the operator, is outside the repository and contains uppercase or lowercase SHA-1 password digests with optional occurrence counts. SHA-1 is used only for blocklist membership. Password storage uses scrypt. Weak or compromised values and blocklist failures deny setup.

Platform sessions are limited to eight hours and five minutes of inactivity. The existing two-minute recent-authentication guard applies to future sensitive platform operations. Recovery rotates the operator epoch, revokes native sessions and invalidates previous MFA before re-enrollment.
