# OCAIS V2 authentication implementation

## Preflight

| Item | Verified value |
| --- | --- |
| Original checkout | C:/Users/Sahil/OCAIS-V2 |
| Batch A checkout | C:/Users/Sahil/.codex/worktrees/phase-5-authentication-security/OCAIS-V2 |
| Branch | codex/phase-5-authentication-security |
| Fetched origin/main and Phase 5 base | d53ba9e2071ee54d6afaaa277b948b6023fae9d9 |
| Local main before fetch | e92268bc7712ee628d2bdc1cff79081c3f1550c7 |
| Local verification | Node 26.13.0, pnpm 9.0.0, Supabase CLI 3.5.0, Docker Engine 29.10.1 |
| Hosted development | ocais-v2-dev, ap-south-1, active and healthy, 12 applied migrations |

The approved commit matched remote main. The original checkout and its pending Phase 4 edits were excluded. The Phase 5 checkout already contained an untracked prototype migration from the earlier interrupted attempt. Its original SHA-256 was 5F5767E9B792DE05FB8FB448C25370DB79A8FA17C94A489567D5BF80B37D1D7D. The original was copied to the Windows temporary directory before the migration was extended and applied to a synthetic local stack. The [Phase 4 baseline run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48246461474) reported success for all six jobs.

## Approved decisions

| Identity | Primary authentication | Assurance and scope |
| --- | --- | --- |
| Patient | Supabase phone SMS OTP | Verified native user and active patient record, optional native MFA, 8 hours normally and up to 30 days with explicit Remember Me |
| Doctor, receptionist, hospital administrator | 8–16 digit staff PIN | Mandatory TOTP, active hospital assignment, 8-hour absolute maximum |
| Super administrator | Strong password | Mandatory TOTP, separate platform account, 8-hour absolute maximum and 5-minute inactivity |
| Scan and display stations | Device-specific credentials in Batch C | Device type, doctor and hospital binding, revocable device session |

This supersedes the Phase 2 decisions that allowed optional MFA for some staff, proposed a super-admin PIN, derived station sessions from staff sessions, or put application roles in legacy SQL claim settings.

## Implementation

The server-only auth package includes credential hashing, typed identity parsing, authorization, TOTP encryption and verification, pending challenges, a rate-limit wrapper, session issuance and validation, revocation and structured audit records. Database changes use the unapplied Phase 5 migration. The twelve applied files retain their original contents. The five application UI entry points remain Phase 3 shells, with authentication routes scheduled for Batch B.

The preflight reviewed the Phase 2 auth, threat model, ADR and API specification, the five Phase 4 reports, actual RLS and restricted function grants, environment validation, package entry points and five portal app and health routes. The Phase 4 schema lacked provider session binding, activity and portal fields, persistent MFA replay state and separate platform credentials.

## Tools used

- ECC 2.2.3 supplied security-review, test-first, and verification-loop guidance. A new test file failed on the missing implementation before the primitive tests passed.
- Ponytail 5.3.3 guided reuse of the existing workspace package, native Node cryptography, Supabase Auth, the rate-limit RPC, audit schema and CI jobs.
- Supabase connector 1.0.0 bundle and CLI 3.5.0 supplied hosted read-only project and migration checks, local schema inspection, database reset and type generation.
- The GitHub connector supplied baseline job results. Git and GitHub CLI 2.106.1 provided local and remote checkpoint and PR operations. The connector did not report a standalone version.
- Superpowers was not found in the installed skill roots or available through plugin discovery. The test-first and verification workflow used ECC and direct test outputs.
- Impeccable 4.3.1 was inspected and reserved for Batch B UI work. No visual design work was needed.

## Remaining work

Batch B needs to connect the server primitives to login and logout routes, profile ownership checks during onboarding, refresh-token storage and rotation, OTP and MFA enrollment, and controlled operator bootstrap and recovery. The device lifecycle belongs to Batch C. The existing application authorization matrix and Realtime lifecycle require follow-on verification.
