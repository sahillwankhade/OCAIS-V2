# Phase 6B verification and risk register

## Provenance

Phase 5 draft #3 remained open at `ac30515812b4446e7c1518f71f0be7cbbdce6a02`. GitHub [run 49013669856](https://github.com/sahillwankhade/OCAIS-V2/actions/runs/49013669856) succeeded in all six jobs. The accepted count is 165 cases. A full-history Git bundle at `%LOCALAPPDATA%/OCAIS-V2/phase6-source-ac30515.bundle` passed git bundle verify and listed that exact branch tip. SHA-256 is `27C439DCFB7212283B046B331DC1E620CB777D91CD72CE1032BB852B1AA270FD`. The source backup covers committed history only.

## Local evidence

- Frozen install, lint and 14 workspace typechecks passed. 58 unit tests passed, including two new tests for token contrast and localization. All 30 migrations, prior suites, app code and authentication boundaries remain unchanged.
- Chrome DevTools MCP used an isolated context at [390×844](screenshots/390.png), [768×1024](screenshots/768.png) and [1440×900](screenshots/1440.png). Checked the viewport against document width. Fixed a vertically wrapping mobile caption during inspection. The mobile summary preserves all fields. The tablet retains a compact rail and the desktop uses a wide rail and horizontal projection.
- Run `pnpm exec playwright install chromium` if needed, then `pnpm test:ui`. Five Chromium cases passed with fresh browser contexts and a loopback-only sample. Each width covers English 100%, Hindi 125% and Marathi 150%, font loading, target heights, overflow, reduced motion, browser errors, failed requests and axe WCAG A/AA rule subsets. No violations reported by the selected rules. Additional 320px / 200% text reflow assertion checks document width.
- Tested invalid input retention, rapid clicks and repeated submit, read-only pending input, disabled choices, navigation during pending validation, reload, clear confirmation, keyboard dismissal and focus return, arrow tabs, offline token retention, filter, pagination and sort. Deliberately removing the form lock produced three calls instead of one and failed the test. Restoring it passed. This only demonstrates in-memory interaction handling.
- Contrast uses relative luminance of actual CSS values. Minimum across eight text tokens on three light surfaces is 5.56:1. Focus blue exceeds 5.9:1 on these surfaces. Display pair is 13.07:1. Info, success and warning were darkened from 6A. Reserve pale lines and warm accents for nonessential decoration.
- CI includes the new unit cases in Unit Tests and Playwright after portal smoke in Build All Portals. The PR trigger includes the Phase 5 base. Use the exact source SHA in GitHub Actions to verify all six jobs including database, auth browser, builds, smoke, audit and secrets. Those integration and release checks were not repeated locally.

## QUALITY-001 scenario register

These are future workflow acceptance conditions except for the component checks above. Extend per workflow before delivery. For each row exercise simultaneous actors, repeated clicks, retries after timeout, refresh, stale sessions and partial failure wherever applicable. Include negative controls and CI evidence. Use independent clients and real database transactions for races.

| Critical workflow | At least five failure probes | Required result |
| --- | --- | --- |
| Sign-in and recovery | OTP replay, expired challenge, fallback race, session revocation, recovery timeout | Reject invalid credentials, consume once, preserve throttling and recover safely. |
| Staff context and access | Role switch mid-request, wrong tenant, stale tab, permission removal, concurrent logout | Reauthorize server-side and clear stale data. |
| Booking and assisted arrival | Last-slot race, repeated confirmation, wrong dependent, refresh after commit, delayed reply | Persist a single authorized booking and return a recoverable outcome. |
| Check-in and station retry | Duplicate scan, manual race, expired code, station revoked, reconnect replay | One atomic arrival, privacy-safe result and equal queue placement. |
| Queue and consultation | Concurrent call, skip versus recall, pause during advance, stale display, completion retry | Serialize valid transitions, preserve order across channels and refresh the safe projection. |
| Schedule and disruption | Overlapping leave, absent doctor, cabin collision, stale reschedule, cancellation retry | Guard availability, avoid duplicate reallocation and reconcile affected visits. |
| Approval and administration | Self-approval, duplicate activation, incomplete evidence, revoked authority, audit write failure | Reject invalid approvals and commit state with audit evidence. |
| Future payments | Parallel orders, uncertain capture, duplicate webhook, mismatched amount, fulfilment crash | Verify provider order before reuse, deduplicate events durably, fulfil once and reconcile. |
| Notification delivery | Duplicate event, timeout, provider outage, denied Push, exhausted budget | Deduplicate, bound retries, keep essential fallback and escalate unresolved delivery. |
| PWA and session recovery | Shared device, offline refresh, stale worker, interrupted update, logout across tabs | Cache public assets only, isolate identities and require fresh authorization. |

## Open gates

Owner visual approval, native Hindi and Marathi review, screen readers, actual devices, constrained networks, kiosk distance/glare, broader visual regression, portal integration, provider tests, load and recovery drills remain outstanding. No production readiness claim. B01–B10 and all hosted gates remain open. No real data, providers, purchases, deployment or Phase 6C work.
