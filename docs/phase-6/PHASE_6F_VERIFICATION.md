# Phase 6F.3 · Integrated verification

Node 22.16.0 with pnpm 9.0.0. Run pnpm lint, pnpm typecheck, pnpm test:unit and pnpm test:stations. The station test config starts both isolated servers when absent. Stop existing local preview servers before testing source changes. Set OCAIS_CAPTURE=1 to refresh screenshots.

Local verification passed 18 station unit cases within 112 total unit tests and 18 station Chromium tests. All 14 workspace typechecks and lint passed. Chrome DevTools MCP verified A46, duplicate handling, manual HOLD and the cabin 3 change from next to called while 042 remained in consultation. After inspecting screenshots we corrected desktop width and added single-line token checks. The suite also checks keyboard focus, reduced-motion rendering and axe with controls expanded.

| QUALITY-001 scenarios | Evidence in tools/stations.test.ts and tools/stations.spec.ts |
| --- | --- |
| A, M, N | Station type, assignment and hospital isolation, rejected Host and API, expiry timer, revocation, public-field allowlist |
| B–F | Single evidence change, duplicate, expired, invalid, other branch/day/assignment, completed and cancelled, held and missed, camera denial, failed scan, reference fallback |
| G–J | Single and multi-assignment views, cabin and department filters, independent current, called and upcoming, doctor and hospital breaks, absence, booking stop and closure |
| K | Local speech stub, duplicate, separate verified recall, silent reload and reconnect, visual fallback |
| L | Synthetic stale and disconnect, browser network emulation, no pending scan replay, updated board snapshot |
| O | Mixed payment fixtures, unchanged order and retained direct admission with existing Hospital queue regression suite |

## Captures

- Scan [320](screenshots/6f/scan-320.png), [390](screenshots/6f/scan-390.png), [tablet in Hindi](screenshots/6f/scan-768.png).
- Display [1280 × 720](screenshots/6f/display-1280.png), [1920 × 1080](screenshots/6f/display-1920.png), [1080 × 1920 in Marathi](screenshots/6f/display-1080.png), [tablet](screenshots/6f/display-768.png), [390](screenshots/6f/display-390.png), [320](screenshots/6f/display-320.png).

All viewports run English, Hindi and Marathi checks. Simulated camera states and browser voice stubs do not establish physical camera, TV, speaker, installed voice or native-language acceptance.

## Regression

The 310 inherited checks include 94 unit, 89 database/Auth/RLS, 12 Super Admin, 62 Hospital, 24 Patient, 15 authenticated, nine shared UI and five smoke cases. With 36 additions the expected total is 346. The six existing gates on draft PR #4 include five production builds, isolated Supabase, all 30 migrations, generated-type comparison and authenticated station regression. No inherited tests, production APIs, migrations or local database settings changed. See the PR for exact-head results.
