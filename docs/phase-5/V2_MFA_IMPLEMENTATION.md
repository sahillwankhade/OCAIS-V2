# MFA and credentials

## Credential storage

Staff PINs use 8–16 ASCII digits. The setup policy rejects common ascending and descending sequences, keypad patterns and repeating patterns up to four digits. Super-admin passwords use 15–256 Unicode code points, normalize to NFC, and reject controls and lone surrogates. Password creation requires an injected blocklist check for known compromised, common and context-specific values. Route integration must supply the authoritative blocklist.

Current credentials use Node scrypt with N=131072, r=8, p=1, a random 16-byte salt and a 32-byte result. The serialized version and parameter tuple are strictly allowlisted before work is scheduled. The accepted v1 profile uses N=65536, r=8, p=2 and is marked for upgrade. Digests use constant-time equality. Verification handles malformed records without attempting an unbounded KDF. The service limits each process to two simultaneous derivations. A sequential five-sample Node 26.13.0 measurement on the Windows host returned 318–334 ms per derivation with a 326 ms median. Verify Node 22 worker sizing and process memory at the intended deployment tier.

[OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) · [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/)

## TOTP

The pinned OTPAuth library generates provisioning URIs and verifies six-digit RFC 6238 codes with a 30-second period, SHA-1 for authenticator compatibility, a random 160-bit seed and a one-step tolerance in each direction. A monotonic factor counter and exact challenge are updated within the session-issuing transaction. Concurrent or repeated use of the same step cannot issue a second app session.

Secret envelopes use AES-256-GCM, a random 96-bit nonce, and authenticated data containing the factor ID and key identifier. Supply encryption keys through a server-only managed keyring. Use the new key for new factors, retain the preceding key for reads while securely rewrapping existing factors, and retire it after migration and backup-policy review. A factor reset invalidates pending challenges and existing operator sessions. Provisioning URIs and decrypted values must stay within trusted server code and the authenticated enrollment exchange.

## Rate limits and audit

| Operation | Per-account threshold | Per-IP threshold | Window |
| --- | --- | --- | --- |
| PIN | 5 | 30 | 15 minutes |
| Platform password | 5 | 20 | 15 minutes |
| TOTP | 5 | 30 | 5 minutes |
| SMS OTP | 4 | 15 | 15 minutes |

The existing service-only allow_auth_attempt RPC enforces fixed server parameters. HMAC-scoped account and canonical IP identifiers protect stored bucket values. The rate-limit key is separate from the TOTP keyring. Operator entry points enforce the wrapper. OCAIS OTP endpoint wiring and trusted proxy address extraction remain Batch B work.

Audit events allowlist event, role and opaque identifiers. The database denies client roles insert, update or delete access to authentication-category audit records. The writer accepts no credentials, tokens, OTPs, IP addresses, free text, provisioning URIs or medical data. Route-level event coverage and retention settings belong to Batch B.
