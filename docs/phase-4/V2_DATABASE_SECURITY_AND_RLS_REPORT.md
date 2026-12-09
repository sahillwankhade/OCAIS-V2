# V2 Database Security and RLS Report

## Corrective migration

Migration `20261208205612` pins the search path of `public.allow_auth_attempt` and `public.cleanup_expired_auth_attempts` and qualifies `public.auth_attempts` explicitly. It revokes `EXECUTE` on 14 server RPCs from `PUBLIC`, `anon`, and `authenticated`, preserving server execution for `service_role`. Existing RLS identity helpers remain callable where required. The private patient-policy helper retains its authenticated grant.

The targeted test suite checks effective grants, calls both rate-limit RPCs as restricted roles and expects PostgreSQL permission errors, and verifies rate limiting and expiry cleanup with `service_role`.

## Hosted security evidence

After all 12 hosted migrations, advisors report zero errors and zero warnings. The sole finding is informational: `public.auth_attempts` intentionally has RLS enabled without policies. Hosted role checks found zero table privileges for `anon` or `authenticated`. The restricted server RPCs retain execution for `service_role`.

Applied migration `20261209061051` resolved all 17 mutable search-path warnings. It qualifies application tables, types, helper functions and extension calls, and preserves function signatures, QR volatility and ACLs. Hosted catalog checks confirmed fixed search paths on all 20 application functions, RLS on all 20 application tables, and correct execution privileges for all 14 restricted server RPCs. [Supabase search-path advisor](https://supabase.com/docs/guides/database/database-linter?lint=0011_function_search_path_mutable)

The isolated database job passed all 49 tests, including checks for all 20 fixed function search paths, both client-role table denials, and service-role session lookup with an empty caller path. [Database job](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48241965397/job/148090958553)

## Mandatory Phase 5 gates before real patient data

- Verify patient-role authorization for reads and writes using owning and unrelated patient identities.
- Exercise policies that depend on patient and appointment access. Verify permitted and denied cases and absence of policy recursion.
- Verify real signed test identities end to end through the application's authentication and Data API paths. Confirm trusted role and hospital claims and cross-identity denial.
