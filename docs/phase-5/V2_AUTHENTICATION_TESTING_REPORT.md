# Batch A authentication verification

## Baseline

The approved main checkpoint is d53ba9e2071ee54d6afaaa277b948b6023fae9d9. The [Phase 4 baseline run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48246461474) succeeded in all six jobs. The original nine unit, 49 database and five browser smoke assertions remain in the suite. The existing SQL tenant checks now use the native Auth claim shape and complement the actual signed Data API proof. The function invariant still checks all application search paths while allowing the newly added RPCs to increase the function count.

## Verified locally

| Check | Result |
| --- | --- |
| Database suite | 57 passed, including 49 baseline |
| Unit suite | 19 passed, including 9 baseline |
| Portal builds and browser smoke | Five builds and five smoke tests passed |
| Generated types | Independent local regeneration matched |
| Lint and workspace type checking | Passed |
| Lockfile reproducibility and high-severity dependency audit | Passed, with no known vulnerabilities reported |

## Evidence

The isolated stack uses synthetic Supabase Auth accounts, public API authentication for policy checks, and a localhost-only fixed OTP fixture. SQL test setup uses the test database owner for fixtures and the restricted database role for assertions. Positive signs of the trust boundary are one own-hospital update and one own-patient record. Negative signs are zero cross-hospital rows, zero rows for another native session of the same user, HTTP 401 for an invalid bearer, zero protected rows after logout or operator epoch change, and failure to refresh a revoked provider session.

The unit suite covers credential policies, salted and malformed hashes, denied identities and tenant checks, TOTP time and replay, encrypted factors, portal cookies and deletion, the package browser export boundary, HMAC buckets and audit record redaction. Database regressions cover expired and idle sessions, disabled staff, credential rotation and client audit-write denial. The existing five Playwright smoke checks exercise portal rendering, health, compiled tokens and local fonts.

The runner installs the locked dependency tree, runs the original test groups and Batch A additions, regenerates and compares public database types, builds all five portals, runs the five smoke checks, audits high severity dependencies, and scans for secrets. The run for the exact draft PR head is the authority for merge readiness.
