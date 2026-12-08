# Phase 3 foundation verification

December 8, 2026. Scope covers the V2 modular monolith and its five placeholder portals. Phase 4 requires separate approval.

| Check | Evidence |
| --- | --- |
| Repository baseline | Private GitHub repository. Local and remote HEAD both started at e92268b. GitHub run 47925430154 failed. |
| Workspace | pnpm 9 frozen install succeeded for 15 projects including the root. The workspace definition and lockfile are now included in the change. |
| Static checks | Root ESLint passed. Turbo reported 14 of 14 workspace type checks passed. |
| Foundation tests | Vitest reported 9 passing tests covering package entry points and shared tokens. |
| Dependencies | Registry audit reported zero known vulnerabilities after updating the test toolchain and PostCSS. |
| Hosted Supabase | Existing ocais-v2-dev project in ap-south-1 reported ACTIVE_HEALTHY. A read-only SELECT 1 returned 1. The public-key client settings request returned HTTP 200. The CLI linked to this project. |
| Environment | The previously empty, ignored local environment was populated with V2-only project keys and fresh independent signing keys. Validation passed. CI foundation builds require no hosted credentials. |
| GitHub branch policy | The GitHub API returned false for main branch protection. |
| Prior phases | V1 was outside the working tree. No business schema changes, deployment, or authentication implementation were performed. |

The installed ECC onboarding and Ponytail guidance informed the inventory and scope. Impeccable's Codex-compatible local context command identified the separate portal surfaces. Verification uses the approved Phase 2 token definitions and exercises the actual generated CSS and font files. This does not certify full V1 visual parity.

The setup reports alongside this document describe the earlier handover. This verification supersedes their assumptions about project creation, local credentials, and tests.

## Production builds and browser verification

Turbo completed all five Next.js production builds. Playwright ran against five separate local production servers in Edge. All five tests passed in 21.4 seconds. Each test checked the home page, matching portal label, health JSON, computed layout and token color, and actual browser loading of Geist Variable and Instrument Serif Italic. The local Docker Desktop engine did not become ready within its 60-second startup timeout. Hosted Supabase checks and the portal tests ran independently.

## GitHub CI

The workflow now installs from the tracked frozen lockfile and runs lint, type checking, unit tests, dependency checks, a pinned secret scanner, production builds, and Chromium smoke tests. Consult the pull request checks for the hosted run outcome.

GitHub's native dependency-review service reported that this private repository does not support the feature. The replacement job verifies a frozen install and fails on high or critical registry advisories across the dependency tree. The secret scan remains a separate required workflow job. The first hosted run passed lint/type checking, unit tests, and secret scanning. [Draft PR and current check results](https://github.com/sahillwankhade/OCAIS-V2/pull/1/checks)

Windows reported that WSL is not installed. Docker Desktop requires host setup before the local Linux engine can be verified. Across all five production builds, 125 public static files were checked for the configured private key and two signing secrets. The scan found zero matches.

## Hosted verification evidence

On a clean GitHub-hosted runner, the build job completed the frozen install, all five portal builds, Chromium installation, and the five-portal browser smoke suite. [Hosted build and smoke-test evidence](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48001399140)

After replacing the unavailable private-repository dependency-review service, GitHub passed the dependency audit, secret scan, unit tests, and lint/type checking on commit 021215c. [Hosted verification run](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/48001605556)
