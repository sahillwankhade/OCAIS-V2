# Phase 6D.5 verification

## Provenance and preservation

The authorized worktree is `C:\Users\Sahil\.codex\worktrees\phase-6-ui-ux\OCAIS-V2` on `codex/phase-6-ui-ux`. Resume checks confirmed remote `3938abc84f663bded3a5402059dbf5231297edc7`, intermediate commits `097f0b4`, `2d745fd` and `a43a951`, and a modified but internally coherent working tree.

Before completion edits, the eight modified source files and binary working-tree patch were archived and restored for comparison. The backup had zero SHA-256 mismatches. See [implementation provenance](./PHASE_6D_5_INTEGRATED_HOSPITAL_IMPLEMENTATION.md#resume-record).

## Browser walkthrough A–J

| Scenario | Observed result                                                                                                                                                                                                                                                                                    |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A        | One identity retained its approved role set. Switching Doctor, Receptionist and Administrator changed tools without duplicating visits, memberships or employee IDs. Independent grants did not become a permission union.                                                                         |
| B        | Administrator changes propagated through effective capacity, duration fallback, walk-in reserve, call grace and cutoff. Assignment overrides remained scoped. Invalid overlaps and external schedule conflicts were rejected.                                                                      |
| C        | Protected walk-ins and daily capacity stayed within the assignment projection. Confirmed demand below a reduced limit remained preserved. Reservation expiry released only the unresolved place.                                                                                                   |
| D        | Regular and paid bookings entered the ordinary queue directly. Duplicate active visits, duplicate checkout fulfilment and token replacement were denied. Receipt and payment identity remained stable.                                                                                             |
| E        | Attendance and future leave remained separate. Self-review was denied. Approved or pending leave suppressed affected intake without cancelling visits; independent reject/recheck behavior remained visible.                                                                                       |
| F        | Doctor break, individual stop and configured call grace stayed independent. Timed expiry and manual indefinite ending changed only their own record. Outstanding calls retained pause-aware deadlines.                                                                                             |
| G        | Receptionist and Administrator started/ended selected-doctor and hospital-wide breaks. Hospital and doctor breaks overlapped safely; ending one left the other. Doctor Overview displayed the same hospital state.                                                                                 |
| H        | Intentional entry completed the current operational consultation and recorded missing arrival atomically. Repeated Hold/Unhold preserved the original token, hold deadline, payment and verified return order. Documentation remained independent.                                                 |
| I        | Administrator reports reconciled the shared visits. Reception received documentation status without clinical text. Payment and collection scopes did not leak into clinical or administrative roles.                                                                                               |
| J        | Patient samples covered capacity reached, doctor break, hospital-wide break, held/returned patients, unknown wait, stale/offline state, departure guidance and removal after verified arrival. English, Hindi, Marathi, keyboard, axe, responsive layouts and 320px with 200% text were exercised. |

The Chrome DevTools MCP walkthrough started an indefinite hospital break from Administrator Operations, observed the same restriction in Doctor Overview, ended it as Administrator, and confirmed original calls remained `042 / 043`. MCP screenshots and 320px reflow evidence are linked from the [implementation record](./PHASE_6D_5_INTEGRATED_HOSPITAL_IMPLEMENTATION.md#evidence).

## Local regression baseline

All commands used the repository-supported Node `22.24.0` and pnpm `9.0.0`.

| Check                              | Result                   |
| ---------------------------------- | ------------------------ |
| Hospital Playwright                | 60 passed                |
| Patient Playwright                 | 24 passed                |
| Authenticated browser              | 15 passed                |
| Shared UI Playwright + axe         | 9 passed                 |
| Five-portal smoke                  | 5 passed                 |
| Unit/component Vitest              | 84 passed across 9 files |
| Database/Auth/RLS Vitest           | 89 passed                |
| Existing migrations                | 30 applied locally       |
| Workspace typecheck                | 14 of 14 packages passed |
| Production builds                  | 5 of 5 passed            |
| Generated database types           | Matched committed output |
| Repository lint                    | Passed                   |
| Impeccable changed-source detector | Zero findings            |
| Working diff whitespace check      | Passed                   |

The new BREAK-002 browser cases cover Receptionist and Administrator delegation, doctor isolation, hospital timed and indefinite restriction, overlap, automatic expiry, manual ending, manual-stop survival, offline disabling, duplicate action removal, shared role status and cross-hospital reset. Unit tests cover projection independence, capacity/cutoff persistence and visit preservation.

The existing Hospital and Patient suites retain the accepted Doctor, Receptionist, Administrator, patient capacity, waiting, disruption, Hold/Unhold, recall, payment, receipt, configuration, accessibility and responsive coverage.

## CI and limitations

Exact-head CI is verified separately on the final pushed commit and recorded in draft PR #4.

Docker `29.10.1` and the explicitly local, unlinked synthetic Supabase stack were available. The 30 existing migrations were reapplied before the database suite. Test-only SMS/TOTP settings were enabled for the signed fixture, then restored; `supabase/config.jsonc` has no committed diff. The complete local database, RLS, transport, residual ACL and signed-Auth suite passed 89/89, and the authenticated browser suite passed 15/15.

These synthetic results do not prove durable authorization, concurrent devices, server time, provider settlement, real network loss, backups or production recovery. BREAK-002 is a reviewed presentation contract. OFFLINE-001 remains the Phase 7/8/9 production release gate. Physical devices, human assistive-technology users, native-language review and real hospital acceptance remain open.
