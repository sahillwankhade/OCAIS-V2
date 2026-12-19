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
