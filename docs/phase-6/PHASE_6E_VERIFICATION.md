# 6E.5 · Integrated verification

Node 22.16.0 and pnpm 9.0.0. Run pnpm lint, pnpm typecheck, pnpm test:unit and pnpm test:admin. Playwright launches the flagged loopback server. Stop a previously launched preview after source changes to avoid reuse. Set OCAIS_CAPTURE=1 for screenshots.

| Evidence | Coverage |
| --- | --- |
| tools/platform.spec.ts | A–D draft, correction, verified single person, missing checklist denial and separate activation |
| Same suite | E–F administrator protection, additional appointment, self denial, operator appointment and delegation |
| Same suite | G–H cash, designated collector, upgrade, remittance, exception and reconciliation |
| Same suite | I–L delivery, retry, expiry, audience review, escalation and branch-local connectivity progression |
| Same suite and tools/platform.test.ts | M–N host isolation, unauthorized actor, tenant mismatch, duplicate, stale, expired, rejected, replay, coverage and integer totals |
| Chromium | Keyboard menu and heading focus, 320px with 200% root type, Hindi and Marathi navigation, English desktop axe, reduced motion, invalid and empty period, scoped restricted review |

Chrome DevTools MCP opened the actual walkthrough, clicked Hospitals and confirmed the focused heading. Shared CSS initially obscured sidebar labels. Cascading shared styles below workspace rules corrected contrast. Forms are inline. No preview modal or remote loading service is required.

## Captures

[Overview](platform/0.png) · [Hospitals](platform/1.png) · [Staff](platform/2.png) · [Approvals](platform/3.png) · [Finance](platform/4.png) · [Analytics](platform/5.png) · [Notifications](platform/6.png) · [Support](platform/7.png) · [Maintenance](platform/8.png) · [Audit](platform/9.png) · [Account](platform/10.png)

## Regression boundary

Local baseline plus additions targets 310 checks. The inherited 289 comprise 62 Hospital, 24 Patient, 15 authenticated, nine shared UI, five portal smoke, 85 unit and 89 database/Auth/RLS tests. Nine new unit cases and twelve platform browser cases run in the existing unit and build jobs. See draft PR #4 for exact revision results across six gates including dependency review and secret scanning. The CI database job uses an ephemeral synthetic Supabase stack for 30 migrations, generated-type parity and Auth. Local Docker was unavailable. No local test configuration edits.

This is simulated browser evidence only. No native-language signoff or physical-device testing. Navigation, dashboard and selected control labels are translated. Detailed workflow prose and some form fields remain English. Recovery and restricted access stop at reviewed requests. No provider, enrolment or production outage tests are implied.
Local results before checkpoint · 94 unit and 12 platform browser cases passed, lint clean and 14 workspace typechecks successful.
