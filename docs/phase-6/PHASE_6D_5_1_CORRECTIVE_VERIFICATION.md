# Phase 6D.5.1 corrective verification

## Scope and preservation

Resume verification confirmed the authorized worktree at
`C:\Users\Sahil\.codex\worktrees\phase-6-ui-ux\OCAIS-V2`, branch
`codex/phase-6-ui-ux`, and starting HEAD
`75166de01b525118e051a4365f555862699202d3`. The eight modified files
reported by the interrupted run were present and inspected before this
verification. Existing corrective code and tests were retained; no reset,
replacement implementation or additional migration was introduced.
The preserved source archive
`OCAIS-V2-backups/phase-6d5_1-75166de-source.tar` was re-read and still
contained 596 regular files with SHA-256
`55BB6BB4A33058FC9CEF7977E9B23941512029B439474C16F3ACDA0CF9996051`.

The corrective work is limited to:

- Making an indefinite break dominate every overlapping timed break when the
  shared waiting projection is calculated.
- Separating local doctor or hospital restriction state from effective booking
  availability in shared operation controls.
- Reporting hospital-wide eligibility as all, some or no applicable
  assignments, including the read-only stale/offline state.
- Preserving an explicit Patient overlap scenario whose waiting estimate is
  unknown.
- Updating only browser assertions whose old copy conflated local restriction
  with effective availability.

## Corrective evidence

The unit regression proves that an indefinite doctor break or hospital break
makes the estimate unknown when it overlaps a timed restriction, while two
timed restrictions retain an estimate. The Hospital browser regressions prove
hospital eligibility of `2 / 3`, `0 / 3` and `1 / 1`, individual `Calls paused`,
read-only stale state, manual-stop independence, timed/indefinite overlap,
offline disabling, capacity, cutoff, attendance and future leave. The Patient
browser scenario proves that overlapping breaks display `Unknown` without
weakening booking, return, disruption, departure or offline security behavior.

## Chrome DevTools walkthrough

Chrome DevTools MCP plugin `1.16.0` was used through its supported
`chrome-devtools` MCP CLI client under Node `22.24.0`. The walkthrough observed:

- [Hospital availability with some assignments eligible](screenshots/6d51/admin-hospital-eligibility.png):
  local hospital restriction remained `Open`, while effective availability was
  `2 / 3 eligible`.
- [Hospital availability with no assignments eligible](screenshots/6d51/admin-hospital-none.png):
  manual stop produced `0 / 3 eligible` while timed/attendance/capacity state
  remained independently represented.
- [Patient overlapping breaks](screenshots/6d51/patient-overlap-unknown.png):
  the previous wait range and clearance estimate were `Unknown`.
- [Hospital at double text](screenshots/6d51/admin-hospital-mobile-390-200.png)
  and [Patient at double text](screenshots/6d51/patient-overlap-mobile-320-200.png):
  reflow retained the truthful state with zero horizontal page overflow.

Both local origins reported zero console errors and every requested asset or
page response returned HTTP 200. Impeccable's changed-source detector returned
no findings.

## Regression baseline

All commands used Node `22.24.0` and pnpm `9.0.0`.

| Check | Result |
| --- | --- |
| Hospital Playwright | 62 passed |
| Patient Playwright | 24 passed |
| Authenticated browser | 15 passed |
| Shared UI Playwright + axe | 9 passed |
| Five-portal smoke | 5 passed |
| Unit/component Vitest | 85 passed across 9 files |
| Database/Auth/RLS Vitest | 89 passed across 6 files |
| **Distinct automated total** | **289 passed** |
| Existing migrations | 30 applied and version-matched locally |
| Workspace typecheck | 14 of 14 passed |
| Production builds | 5 of 5 forced builds passed |
| Generated database types | Matched committed output |
| Repository lint | Passed |
| High-severity dependency audit | No known vulnerabilities |
| Changed-source secret/console scan | No findings |
| Working diff whitespace check | Passed |

The complete inherited 286-case baseline is retained. Two new Hospital browser
cases and one new unit case add three net cases; the Patient overlap scenario is
an extension of its existing waiting-state case. An initial smoke launch found
four stale preview processes competing with finalized `.next` outputs. The
captured preview process trees were stopped, the affected portals were rebuilt,
all five `BUILD_ID` files were confirmed, and the complete smoke command then
passed. No source workaround was added.

The local database stack was unlinked and synthetic. The temporary CI-equivalent
SMS/TOTP fixture settings were restored from `supabase/config.jsonc` after the
Auth checks, and the tracked file has no diff.

## Preservation and limitations

BREAK-002 remains a reviewed presentation contract. OFFLINE-001 remains the
Phase 7/8/9 production release gate. The Phase 7M backup/restoration boundary
and the earlier 596-file verified backup remain intact.

No migration, hosted change, provider action, deployment or merge was made.
These local synthetic results do not prove durable authorization, concurrent
devices, server-time drift, provider settlement, real network loss, production
backup/restore or physical-device and assistive-technology acceptance. The
final exact commit and six CI gate results are recorded on draft PR #4.
