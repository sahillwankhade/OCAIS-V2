# CI-OPT-001 — CI performance audit

This is a change to execution order and superseded-run handling, not a change to acceptance. The [CI workflow](../../.github/workflows/ci.yml) remains authoritative; older CI setup reports are historical. All six named jobs must succeed at the exact commit before acceptance.

## Before: measured GitHub Actions wall time

Job durations are start-to-end, not billed minutes; run duration is creation to completion.

| Exact baseline run | Lint & Typecheck | Unit Tests | Database Integration Tests | Build All Portals | Dependency Review | Secret Scan | Run wall time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [48365715849 — Batch B closure](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48365715849) | 63 s | 20 s | 431 s | 186 s | 16 s | 13 s | 10m 25s |
| [48404757359 — master requirements](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48404757359) | 51 s | 23 s | 452 s | 240 s | 21 s | 14 s | 11m 40s |

In run 48404757359, Supabase startup took **136 s**, migration reset **27 s**, database integration **33 s**, and authentication browser tests **186 s**. The independent production builds then took **137 s**, their Chromium setup **77 s**, and smoke tests **14 s**. Database job Chromium setup took **28 s**. Frozen installs in the database and production build jobs each took **2 s** in that run. Removing the serial join can overlap up to the build's observed job duration in these examples, assuming an available runner; this is a scheduling estimate, not measured after-performance.

## Implemented

- Run the build job concurrently with lint, unit and database verification; **no shared job output, artifact or database is consumed**. The [workspace scripts](../../package.json) call [Turbo](../../turbo.json) and package-local builds, and the [smoke config](../../tools/playwright.config.ts) starts the five production builds from the same build job. [Authentication browser tests](../../tools/run-auth-browser-tests.ts) require the local Supabase stack in their own job. Running the build earlier is not evidence for any other gate.
- Group only this workflow's PR runs by PR number and cancel obsolete runs in that group. Pushes to main get unique per-run/attempt groups, so they do not collide with PR CI or with each other. Other workflows and deployment operations are out of scope. See [GitHub Actions concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency).
- Retain all jobs and names, triggers, validation commands and checks. A mandatory job that fails, is skipped, is cancelled or is pending is not a pass. No permissions, protection or release settings changed.

## Evaluated but not changed

| Candidate | Decision and evidence |
| --- | --- |
| Documentation-only fast path | **Keep full CI.** PR #3's trusted PR-wide file list includes application, package, executable test, migration, lockfile and workflow changes even when its newest commit is Markdown. A future fast path would need a trusted full base-to-head comparison or separately verified exact-tree equivalence, explicitly scoped allowed documentation, conservative fallback on unfamiliar files/comparison errors and proof that all mandatory check contexts still appear. A path filter or a last-commit-only check is insufficient. |
| pnpm cache and installs | Keep the existing per-job `setup-node` pnpm store cache and frozen installs. Separate runners need their dependencies; cached package retrieval is not cached test output. The measured installs were not the critical path. |
| Turbo and Next.js caches | Keep declared local build outputs; do not introduce CI task-result reuse, remote cache, or persist built portal artifacts across runs. A future Next.js compiler-cache experiment should be isolated to compiler artifacts, benchmarked and must still build and smoke-test every portal. |
| Database initialization and image downloads | Keep isolated synthetic Supabase start, explicit reset/replay, migration listing, signed Auth and generated-type parity. Do not cache a running database, persisted volume, generated database types or test results. Image pull time was not isolated from process startup, so no separate download measurement or image-cache change is claimed. |
| Chromium setup | Keep the pinned Playwright package's Chromium installation and OS dependencies on each isolated runner. Setup duration varied by job; no browser cache or additional service is authorized by this change. |

## After: evidence required

Use the first completed exact-head run with all six jobs green to measure actual wall time, queue delay, and build/database overlap; compare against both baselines above. Confirm subsequent superseded commits cancel only older runs of the same PR when concurrency applies. Do not call CI-OPT-001 accepted while a mandatory check is unresolved. CI remains the runtime verification gate for this workflow revision.
