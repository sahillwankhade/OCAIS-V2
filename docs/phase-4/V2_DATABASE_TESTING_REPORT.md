# V2 Database Testing Report

## Corrected Phase 4 checkpoint

All six CI jobs passed for search-path checkpoint `d1c7b1a75886582e8520b0f6bf20c84a9ec5d786`. Isolated Supabase applied all 12 migrations. The database job passed 49 tests, including 19 security tests, and regenerated types identical to the committed file. Nine unit tests and five browser smoke tests passed. [Search-path CI run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48241965397)

The database job starts its own Supabase stack, applies the full migration chain with local fixtures, runs both database integration files, and compares regenerated database types with the committed file. The ordinary CI workflow uses the isolated stack.

The new regression cases check effective `PUBLIC`, `anon`, `authenticated`, and `service_role` permissions for all server RPCs; PostgreSQL's denial of direct rate-limit calls by both client roles; and successful rate-limit enforcement and expiry cleanup as `service_role`. The hospital isolation cases use seeded staff identities with transaction-local claims under a restricted database role.

The follow-up suite checks a fixed search path for every application function, direct table denial for both client roles, and service-role session lookups under an empty caller search path. Hosted structural verification confirmed all 12 migrations, fixed search paths on 20 functions, RLS on 20 tables and correct execution grants on 14 restricted server RPCs. Hosted public types match after normalization of equivalent syntax. Formatting and generator metadata account for the exact-file differences. See the [security report](V2_DATABASE_SECURITY_AND_RLS_REPORT.md) for the Phase 5 gates.
