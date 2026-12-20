# Phase 7L local CI parity report

Preflight only. No candidate commit, local rehearsal, owner approval for hosted execution or Phase 7L hosted run exists. Historical run 50524596273 applies to the starting commit only. GitHub denied the allowance query with HTTP 404 and indicated the authenticated CLI lacks user scope.

Workflow source is .github/workflows/ci.yml. All six jobs run independently on ubuntu-latest. JavaScript jobs use Node 22.x and pnpm 9.0.0. The database job installs Supabase CLI 3.5.0. The following table records the required rehearsal sequence. Local execution, durations, logs and exit codes are pending for every row.

| Job | Local equivalent in workflow order |
|---|---|
| Unit Tests | Frozen install, pnpm run test:unit |
| Lint & Typecheck | Frozen install, pnpm run lint, pnpm run typecheck |
| Build All Portals | Frozen install, pnpm run build, Playwright Chromium install with dependencies, then test:smoke, test:admin, test:stations, test:accessibility and test:ui |
| Database Integration Tests | Frozen install, configure synthetic SMS and TOTP fixtures, start isolated stack, reset database, list local migrations, run seven workflow-listed Vitest integration files, db:generate, database typecheck, diff generated types, install Chromium with dependencies, test:auth-browser, then phase7c, phase7d and phase7e authority test files. Always stop rehearsal stack and restore config. |
| Dependency Review | pnpm install --frozen-lockfile --ignore-scripts followed by pnpm audit --audit-level=high |
| Secret Scan | Full history checkout, TruffleHog v3.100.1 at the workflow-pinned revision, actual PR base and candidate head |

No pass, skip or failure count can be assigned before execution. The local Docker server reported 29.10.1. Runner OS equivalence and candidate runtime versions still need measurement.

Local Phase 7L development and local commits are authorized. Remaining included GitHub Actions allowance and billing-period end date are UNVERIFIED. Hosted CI authorization is NOT GRANTED. Additional expenditure authorization is ₹0.

## Preliminary execution (not final-candidate rehearsal)

Windows Node 22.24.0, pnpm 9.0.0 and Supabase CLI 3.5.0. WSL has only the Docker Desktop distribution. Clean frozen installation, 126 unit tests, lint, 14 uncached typechecks and five uncached builds passed from the f9586a5 checkout. Durations were 50.69, 8.68, 19.51, 27.19 and 82.45 seconds respectively. Earlier development runs produced 146 passing portal browser cases. The dependency audit passed. TruffleHog 3.100.1 scanned a local checkout through 016293a with network verification disabled and exited zero. These are preliminary results.

The first isolated database run had 89 passing and four failing cases because the onboarding SQL fixture specified the default port. The fix keeps explicit loopback and container guards and selects matching API credentials. The following signed run had 16 passing and one failing case at patient registration before the new booking assertion. It was launched without CI=true, choosing the locally reused registration identity rather than the dedicated CI identity. The fresh-stack repeat uses the CI identity. Generated public types matched after newline normalization (62,690 characters).

Evidence directory: D:/OCAIS-Backups/phase7l-rehearsal-cd91fe5. No final candidate has been certified.
The next fresh database run passed 92/93; the four isolation failures were fixed. An inherited authentication integration case reached the five-second Vitest default timeout (5.537 seconds) while the local build was concurrently underway. The hosted jobs use independent runners. A serial, fresh-stack repeat is required before acceptance.

## Serial rehearsal evidence and resumed authority completion

The fresh serial database repeat passed all 93 cases (141.79 seconds elapsed). Generated public database types matched. The full signed suite passed 17/17 together in 6.8 minutes. Its patched booking quote, profile payment history, receipt localization and signed support interactions executed successfully. The authority process was interrupted by the session interruption. After Docker restarted, the separate resumed authority execution on the persisted isolated fixture passed all 76 cases (124.31 seconds elapsed). Therefore all 458 inherited cases have a passing local execution across recorded runs. This is not yet a complete single-candidate rehearsal because the authority execution was resumed, the earlier portal/build checks preceded the last support change and additional signed assertions are now present.

Logs: integration-serial.log, signed-serial.log, authority-resume.log, candidate-test-*.log.

The 49 migrations compare byte-identically to the starting tree. Hosted execution remains unauthorized.

## Historical hosted usage estimate

Read-only inspection of accepted GitHub run 50524596273 gives job elapsed seconds of 32 (unit), 21 (dependency), 411 (build), 774 (database), 19 (secret scan), and 73 (lint/typecheck). Total runner elapsed time was 1,330 seconds, or 22.17 minutes. Per-job whole-minute rounding would be about 25 minutes. Expanded regression runtime can increase this estimate. Billing allowance and applicable plan-specific consumption remain unverified. No hosted run is authorized.

## Expanded signed closure attempts

Candidate 2c2999d passed 93/93 integration cases, generated-type parity and database typecheck. The signed suite completed 16/17, failing while the initial Hospital authority dashboard was still loading. The next run passed the setup API and 16/17 signed cases but exposed an already consumed future TOTP window during the new active-branch enrollment check. The test now waits for the exact unused native TOTP window and explicitly asserts the permitted verification step. No authentication control, assertion or global timeout was changed. Full repeat required.
The next run passed 93/93 integration cases and progressed through active-branch enrollment, profile ownership, session recovery and three-portal station projections before failing at the new final-visit arrival assertion: two historical visits legitimately displayed Arrival verified. The corrected assertion identifies the exact token 005 article. The suite result remains 16/17 until complete repeat.
Closure3 passed 93/93 integration tests and all expanded journey assertions through token 005 arrival, consultation completion, receipt and notification. Its report comparison incorrectly requested completed consultations as a Receptionist, whose contract exposes visitsWithOwnActivity only. The final assertion now uses the assigned Doctor and checks report role and numeric completed count. The run remained 16/17. Authority run closure2-authority.log passed 77/77 including the new refund and late-notification evidence. Dependency audit closure-audit.log passed.

Candidate 3aff0b6 clean rehearsal passed frozen install, 126 unit, lint, 14 typechecks, five builds, 146 portal browser tests, dependency audit, offline TruffleHog, 93 integration and generated-type parity. The signed suite passed 16/17 and the expanded complete paid patient workflow including report increment; it then exposed a fixture isolation mistake: the new postactivation enrollment reauthenticated the same browser page later used to assert revoked setup-session access. Corrected by using an independent browser context for new enrollment, leaving the original session and inherited assertion unchanged. The entire gate requires another repeat.

## Complete application candidate evidence

The clean detached candidate f98b231737dc1d3e3b08a2890fcdd60e5155666e passed all six locally reproduced job command sequences. Evidence directory D:/OCAIS-Backups/phase7l-rehearsal-cd91fe5/candidate-f98b231 contains the exact commit, test logs, generated definitions and summary of command exit codes and elapsed seconds. Unit 126, browser 146, database integration 93, signed 17 and authority 77, total 459 unique tests, all passed. No test was unexpectedly skipped. The original setup-session assertion passed using the independent active administrator browser context. The documentation-complete candidate requires its own clean rehearsal; its candidate-SHA directory records the final exact result.
